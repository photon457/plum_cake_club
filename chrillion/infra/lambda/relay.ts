// The room relay of shared/chrillion/relay.ts on AWS: DynamoDB remembers who is in which room.
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { type Post, type Store, createRelay } from '../../../shared/chrillion/relay';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TableName = process.env.TABLE ?? '';
const seconds = () => Math.floor(Date.now() / 1000);
const ttl = () => seconds() + 3 * 3600; // API Gateway closes every connection within two hours

const dynamo: Store = {
  async open(room, id, key) {
    try {
      await db.send(new PutCommand({
        TableName, Item: { pk: `ROOM#${room}`, sk: 'HOST', id, ...(key && { key }), ttl: ttl() },
        ConditionExpression: 'attribute_not_exists(pk) OR #ttl < :now', ExpressionAttributeNames: { '#ttl': 'ttl' }, ExpressionAttributeValues: { ':now': seconds() },
      }));
    } catch (error) {
      if ((error as Error).name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
    await db.send(new PutCommand({ TableName, Item: { pk: `CONN#${id}`, sk: 'META', room, host: true, ttl: ttl() } }));
    return true;
  },
  async pause(_, id) {
    await db.send(new DeleteCommand({ TableName, Key: { pk: `CONN#${id}`, sk: 'META' } }));
  },
  async resume(room, host, id) {
    await Promise.all([
      db.send(new PutCommand({ TableName, Item: { pk: `ROOM#${room}`, sk: 'HOST', id, key: host.key, ttl: ttl() } })),
      db.send(new PutCommand({ TableName, Item: { pk: `CONN#${id}`, sk: 'META', room, host: true, ttl: ttl() } })),
      db.send(new DeleteCommand({ TableName, Key: { pk: `CONN#${host.id}`, sk: 'META' } })),
    ]);
  },
  async add(room, id) {
    await Promise.all([
      db.send(new PutCommand({ TableName, Item: { pk: `ROOM#${room}`, sk: `GUEST#${id}`, id, ttl: ttl() } })),
      db.send(new PutCommand({ TableName, Item: { pk: `CONN#${id}`, sk: 'META', room, host: false, ttl: ttl() } })),
    ]);
  },
  async roomOf(id) {
    const { Item } = await db.send(new GetCommand({ TableName, Key: { pk: `CONN#${id}`, sk: 'META' }, ConsistentRead: true }));
    return Item ? { room: Item.room, host: Item.host } : null;
  },
  async members(room) {
    const { Items = [] } = await db.send(new QueryCommand({
      TableName, KeyConditionExpression: 'pk = :room', ExpressionAttributeValues: { ':room': `ROOM#${room}` }, ConsistentRead: true,
    }));
    return Items.filter((i) => i.ttl > seconds()).map((i) => ({ id: i.id, host: i.sk === 'HOST', key: i.key }));
  },
  async remove(room, members) {
    const keys = members.flatMap((m) => [{ pk: `ROOM#${room}`, sk: m.host ? 'HOST' : `GUEST#${m.id}` }, { pk: `CONN#${m.id}`, sk: 'META' }]);
    if (keys.length) await db.send(new BatchWriteCommand({ RequestItems: { [TableName]: keys.map((Key) => ({ DeleteRequest: { Key } })) } }));
  },
};

const relay = createRelay(dynamo);
let api: ApiGatewayManagementApiClient | undefined;

interface SocketEvent { requestContext: { routeKey: string; connectionId: string; domainName: string; stage: string }; body?: string }

export async function handler({ requestContext: { routeKey, connectionId, domainName, stage }, body }: SocketEvent) {
  api ??= new ApiGatewayManagementApiClient({ endpoint: `https://${domainName}/${stage}` });
  const post: Post = async (ConnectionId, Data) => {
    try {
      await api!.send(new PostToConnectionCommand({ ConnectionId, Data }));
      return true;
    } catch (error) {
      if ((error as Error).name === 'GoneException') return false;
      console.warn('Could not deliver', error);
      return true; // a hiccup, not a departure
    }
  };
  if (routeKey === '$disconnect') await relay.leave(connectionId, post);
  else if (routeKey === '$default') await relay.receive(connectionId, body ?? '', post);
  return { statusCode: 200 };
}
