import { SSMClient } from '@aws-sdk/client-ssm';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { beforeEach, expect, test, vi } from 'vitest';
import { handler } from './answer';

const post = async (body: unknown) => {
  const { statusCode, body: text } = await handler({ body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { statusCode, ...JSON.parse(text) };
};

// A table, a key and an OpenRouter that live in memory.
const rows = new Map<string, any>();
let key = '';
vi.spyOn(SSMClient.prototype, 'send').mockImplementation(async () => {
  if (!key) throw Object.assign(new Error(), { name: 'ParameterNotFound' });
  return { Parameter: { Value: key } } as never;
});
vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockImplementation(async ({ constructor, input }: any) => {
  const { pk, sk } = input.Key ?? input.Item;
  const id = `${pk}|${sk}`;
  if (constructor.name === 'GetCommand') return { Item: rows.get(id) };
  if (constructor.name === 'PutCommand') return rows.set(id, input.Item);
  rows.set(id, { plays: (rows.get(id)?.plays ?? 0) + 1 });
  return { Attributes: rows.get(id) } as any;
});
const ai = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ choices: [{ message: { content: '{"valid": true, "name": "Clarice", "said": 0.3, "note": "She is sweet on Rudolph."}' } }] }));
beforeEach(() => { rows.clear(); ai.mockClear(); });

test('without a key the list still counts, and the key is picked up as soon as it is there', async () => {
  expect(await post({ question: 'reindeer', answer: 'rudolf' })).toEqual({ statusCode: 200, valid: true, name: 'Rudolph', points: 10 });
  expect((await post({ question: 'reindeer', answer: 'clarice' })).statusCode).toBe(503);
  key = 'test-key';
  expect(await post({ question: 'reindeer', answer: 'clarice' })).toEqual({ statusCode: 200, valid: true, name: 'Clarice', points: 100, note: 'She is sweet on Rudolph.' });
  await post({ question: 'reindeer', answer: 'Clarice' });
  expect(ai).toHaveBeenCalledTimes(1);
  expect(rows.get('COUNT#reindeer|A#clarice').plays).toBe(2);
  expect(rows.get('RULED#reindeer|clarice').ttl).toBeGreaterThan(Date.now() / 1000);
});

test('bad requests are refused before anything is read', async () => {
  for (const body of ['not json', null, {}, { question: 'nope', answer: 'x' }]) expect((await post(body)).statusCode).toBe(400);
  expect(rows.size).toBe(0);
});
