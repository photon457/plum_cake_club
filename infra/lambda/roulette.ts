// Resolution Roulette on AWS: the game in shared/roulette, with DynamoDB behind it and a WebSocket in front.
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { DEFAULT_MODEL, openRouterProphet } from '../../shared/roulette/host';
import { createRoulette, type Post, type Store } from '../../shared/roulette/server';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const seconds = () => Math.floor(Date.now() / 1000);
/** Tins must outlive everything else, so they have a table of their own that is never cleaned up. */
const tableOf = (key: string) => (key.startsWith('CAPSULE#') ? process.env.CAPSULES : process.env.ROOMS);

const store: Store = {
  async get<T>(key: string) {
    const { Item } = await db.send(new GetCommand({ TableName: tableOf(key), Key: { pk: key }, ConsistentRead: true }));
    // DynamoDB can take days to remove an expired item. Its version still counts, so `put` below allows for that.
    if (!Item || (Item.ttl && Item.ttl < seconds())) return null;
    return { value: JSON.parse(Item.json) as T, version: Item.version as number };
  },
  async put(key, value, version, keepMs) {
    try {
      await db.send(new PutCommand({
        TableName: tableOf(key),
        Item: { pk: key, json: JSON.stringify(value), version: version + 1, ...(keepMs && { ttl: seconds() + Math.ceil(keepMs / 1000) }) },
        ...(version
          ? { ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'version' }, ExpressionAttributeValues: { ':v': version } }
          : { ConditionExpression: 'attribute_not_exists(pk) OR #ttl < :now', ExpressionAttributeNames: { '#ttl': 'ttl' }, ExpressionAttributeValues: { ':now': seconds() } }),
      }));
      return true;
    } catch (error) {
      if ((error as Error).name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
  },
  async del(key) { await db.send(new DeleteCommand({ TableName: tableOf(key), Key: { pk: key } })); },
};

/** The OpenRouter key lives in Parameter Store. Without one, Appachan uses his own prophecies. */
async function readKey(): Promise<string> {
  try {
    const { Parameter } = await new SSMClient({}).send(new GetParameterCommand({ Name: process.env.KEY_PARAMETER, WithDecryption: true }));
    return Parameter?.Value?.trim() ?? '';
  } catch (error) {
    if ((error as Error).name !== 'ParameterNotFound') console.warn('Could not read the OpenRouter key', (error as Error).name);
    return '';
  }
}
let game: Promise<ReturnType<typeof createRoulette>> | undefined;
const start = async () => {
  const key = await readKey();
  return createRoulette({ store, prophet: key ? openRouterProphet(key, process.env.OPENROUTER_MODEL || DEFAULT_MODEL) : undefined });
};

let api: ApiGatewayManagementApiClient | undefined;
interface SocketEvent { requestContext: { routeKey: string; connectionId: string; domainName: string; stage: string }; body?: string }

export async function handler({ requestContext: { routeKey, connectionId, domainName, stage }, body }: SocketEvent) {
  if (routeKey === '$connect') return { statusCode: 200 };
  api ??= new ApiGatewayManagementApiClient({ endpoint: `https://${domainName}/${stage}` });
  const post: Post = async (ConnectionId, Data) => {
    try {
      await api!.send(new PostToConnectionCommand({ ConnectionId, Data }));
      return true;
    } catch (error) {
      if ((error as Error).name === 'GoneException') return false;
      console.warn('Could not deliver', (error as Error).name);
      return true; // a hiccup, not a departure
    }
  };
  const roulette = await (game ??= start());
  if (routeKey === '$disconnect') await roulette.leave(connectionId, post);
  else await roulette.receive(connectionId, body ?? '', post);
  return { statusCode: 200 };
}
