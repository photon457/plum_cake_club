import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { beforeEach, expect, test, vi } from 'vitest';
import { QUESTIONS } from '../../shared/questions';
import { LIVE_FROM, handler, parseVerdict, score } from './answer';

const reindeer = QUESTIONS.find((q) => q.id === 'reindeer')!;
const post = async (body: unknown) => {
  const { statusCode, body: text } = await handler({ body: JSON.stringify(body) });
  return { statusCode, ...JSON.parse(text) };
};

// A table and a Claude that live in memory.
const rows = new Map<string, any>();
let reply = '';
const claude = vi.spyOn(BedrockRuntimeClient.prototype, 'send').mockImplementation(async () => ({ output: { message: { content: [{ text: reply }] } } }) as never);
vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockImplementation(async ({ constructor, input }: any) => {
  const { pk, sk } = input.Key ?? input.Item;
  const id = `${pk}|${sk}`;
  if (constructor.name === 'GetCommand') return { Item: rows.get(id) };
  if (constructor.name === 'PutCommand') return rows.set(id, input.Item);
  rows.set(id, { plays: (rows.get(id)?.plays ?? 0) + 1 });
  return { Attributes: rows.get(id) } as any;
});
beforeEach(() => { rows.clear(); claude.mockClear(); });

test('bad requests are refused before any AWS call', async () => {
  for (const body of [null, {}, { question: 'nope', answer: 'x' }, { question: 'reindeer', answer: '<>' }, { question: 'reindeer', answer: 'a'.repeat(41) }, { question: 'reindeer', answer: 5 }]) {
    expect((await post(body)).statusCode).toBe(400);
  }
  expect((await handler({ body: 'not json' })).statusCode).toBe(400);
  expect(rows.size).toBe(0);
  expect(claude).not.toHaveBeenCalled();
});

test('a listed answer is counted without asking Claude', async () => {
  expect(await post({ question: 'reindeer', answer: 'rudolf' })).toEqual({ statusCode: 200, valid: true, name: 'Rudolph', points: 10 });
  expect(claude).not.toHaveBeenCalled();
  expect(rows.get('COUNT#reindeer|A#rudolph').plays).toBe(1);
  expect(rows.get('COUNT#reindeer|ALL').plays).toBe(1);
});

test('Claude judges an unlisted answer once, right or wrong', async () => {
  reply = '```json\n{"valid": true, "name": "Clarice", "rarity": "rare"}\n```';
  for (let i = 0; i < 2; i++) expect(await post({ question: 'reindeer', answer: 'clarice' })).toMatchObject({ valid: true, name: 'Clarice', points: 70 });
  reply = '{"valid": false}';
  for (let i = 0; i < 2; i++) expect(await post({ question: 'reindeer', answer: 'toaster' })).toMatchObject({ valid: false, points: 0 });
  expect(claude).toHaveBeenCalledTimes(2);
  expect(rows.get('COUNT#reindeer|ALL').plays).toBe(2); // the wrong ones are not counted
});

test('a garbled verdict is an error, and is not remembered', async () => {
  for (reply of ['yes!', '{"valid": "true", "name": "X", "rarity": "rare"}', '{"valid": true, "name": "X", "rarity": "constructor"}']) {
    expect((await post({ question: 'reindeer', answer: 'clarice' })).statusCode).toBe(502);
  }
  expect(rows.size).toBe(0);
});

test('a misspelling Claude recognises joins the listed answer', () => {
  expect(parseVerdict(reindeer, '{"valid": true, "name": "Rudolph", "rarity": "unique"}')).toEqual({ name: 'Rudolph', points: 10 });
});

test('real shares replace our guess once enough people have played', () => {
  expect(score(10, 1, LIVE_FROM - 1)).toEqual({ points: 10 });
  expect(score(10, 1, LIVE_FROM)).toEqual({ points: 100, share: 0.01 });
  expect(score(100, 50, LIVE_FROM)).toEqual({ points: 10, share: 0.5 });
});
