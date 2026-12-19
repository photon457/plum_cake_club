import { beforeEach, expect, test, vi } from 'vitest';
import { ROUNDS } from '../../shared/questions';
import { Party, ROUND_LIMIT } from './party';

const good = (points: number) => ({ valid: true, name: 'Holly', points });
let party: Party;
let sent: string[];
const say = (id: string, verdict: unknown) => party.answer(id, party.state.game, party.state.round, verdict);
const points = () => Object.fromEntries(party.state.players.map((p) => [p.name, p.points]));
beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  party = new Party('h', 'Anu', (state) => sent.push(JSON.stringify(state)));
  party.arrive('b', 'Ben');
});

test('a full game: everyone gets the same questions, and the points add up', () => {
  party.start();
  const asked = new Set<string>();
  for (let i = 0; i < ROUNDS; i++) {
    expect(party.state).toMatchObject({ phase: 'ask', round: i });
    asked.add(party.state.question);
    say('h', good(10));
    expect(party.state.phase).toBe('ask');
    say('b', i ? good(100) : null);
    expect(party.state.phase).toBe('reveal');
    party.next();
  }
  expect(asked.size).toBe(ROUNDS);
  expect(party.state.phase).toBe('end');
  expect(points()).toEqual({ Anu: 70, Ben: 600 });
  party.start();
  expect(party.state).toMatchObject({ phase: 'ask', game: 2, round: 0 });
  expect(points()).toEqual({ Anu: 0, Ben: 0 });
});

test('nobody sees an answer before everyone is done', () => {
  party.start();
  say('b', good(70));
  expect(sent.join()).not.toContain('Holly');
  say('h', null);
  expect(sent.at(-1)).toContain('Holly');
});

test('late, repeated, forged and broken answers do not score', () => {
  party.start();
  party.answer('b', 1, 3, good(100));
  party.answer('stranger', 1, 0, good(100));
  expect(party.state.players.some((p) => p.done)).toBe(false);
  say('b', { ...good(9000) });
  say('b', good(100));
  say('h', good(25));
  expect(points()).toEqual({ Anu: 25, Ben: 0 });
});

test('a round ends without someone who is asleep or has left', () => {
  party.start();
  say('h', good(45));
  vi.advanceTimersByTime(ROUND_LIMIT);
  expect(party.state.phase).toBe('reveal');
  party.next();
  say('h', good(45));
  party.leave('b');
  expect(party.state.phase).toBe('reveal');
  expect(points()).toEqual({ Anu: 90 });
});

test('four at most, and a late arrival plays from the next question', () => {
  party.start();
  party.arrive('c', 'Cy'); party.arrive('d', 'Di'); party.arrive('e', 'Eve');
  expect(party.state.players.map((p) => p.name)).toEqual(['Anu', 'Ben', 'Cy', 'Di']);
  say('h', null); say('b', null);
  expect(party.state.phase).toBe('reveal');
  party.next();
  expect(party.state.players.every((p) => !p.done)).toBe(true);
});
