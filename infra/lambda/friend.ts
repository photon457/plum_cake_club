// Christmas Friend on AWS: the rules in shared/friend, with DynamoDB behind them and the HTTP API in front.
import { createFriend } from '../../shared/friend/server';
import { dynamoStore } from './store';

const ask = createFriend({ store: dynamoStore(() => process.env.GROUPS) });

export async function handler({ body, isBase64Encoded }: { body?: string; isBase64Encoded?: boolean }) {
  const answer = await ask(isBase64Encoded ? Buffer.from(body ?? '', 'base64').toString() : body ?? '');
  return { statusCode: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(answer) };
}
