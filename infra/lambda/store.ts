// One DynamoDB table (or several) as the Store that shared/roulette and shared/friend ask for.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { Store } from '../../shared/roulette/server';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const seconds = () => Math.floor(Date.now() / 1000);

export const dynamoStore = (tableOf: (key: string) => string | undefined): Store => ({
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
});
