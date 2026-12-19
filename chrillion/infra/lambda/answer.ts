// POST /answer on AWS: the judge of shared/chrillion/judge.ts, with DynamoDB as its notebook.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { DEFAULT_MODEL, type Notebook, createJudge, openRouterReferee } from '../../../shared/chrillion/judge';

const KEEP_SECONDS = 90 * 24 * 3600;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TableName = process.env.TABLE;

const plus = async (pk: string, sk: string): Promise<number> => {
  const { Attributes } = await db.send(new UpdateCommand({
    TableName, Key: { pk, sk }, UpdateExpression: 'ADD plays :one', ExpressionAttributeValues: { ':one': 1 }, ReturnValues: 'UPDATED_NEW',
  }));
  return Attributes?.plays ?? 1;
};
// RULED, not the JUDGED of the Bedrock days: those rulings have no share or note.
const dynamo: Notebook = {
  async recall(question, answer) {
    const { Item } = await db.send(new GetCommand({ TableName, Key: { pk: `RULED#${question}`, sk: answer } }));
    return Item?.ruling;
  },
  async remember(question, answer, ruling) {
    await db.send(new PutCommand({ TableName, Item: { pk: `RULED#${question}`, sk: answer, ruling, ttl: Math.floor(Date.now() / 1000) + KEEP_SECONDS } }));
  },
  async count(question, answer) {
    const [said, all] = await Promise.all([plus(`COUNT#${question}`, `A#${answer}`), plus(`COUNT#${question}`, 'ALL')]);
    return { said, all };
  },
};

/** The OpenRouter key lives in Parameter Store. Without one, only the built-in lists count. */
async function readKey(): Promise<string> {
  try {
    const { Parameter } = await new SSMClient({}).send(new GetParameterCommand({ Name: process.env.KEY_PARAMETER, WithDecryption: true }));
    return Parameter?.Value?.trim() ?? '';
  } catch (error) {
    if ((error as Error).name !== 'ParameterNotFound') console.warn('Could not read the OpenRouter key', (error as Error).name);
    return '';
  }
}
const start = async () => {
  const key = await readKey();
  if (!key) judge = undefined; // look again next time: the key may be on its way
  return createJudge(dynamo, key ? openRouterReferee(key, process.env.OPENROUTER_MODEL || DEFAULT_MODEL) : undefined);
};
let judge: ReturnType<typeof start> | undefined;

export async function handler(event: { body?: string; isBase64Encoded?: boolean }) {
  let request: unknown;
  try { request = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? ''); } catch { /* refused below */ }
  const { status, body } = await (await (judge ??= start()))(request);
  return { statusCode: status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}
