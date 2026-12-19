import { beforeEach, expect, test, vi } from 'vitest';
import { ROUNDS } from '../../../shared/chrillion/questions';
import { Party, ROUND_LIMIT } from './party';

const good = (points: number, name = 'Holly') => ({ valid: true, name, points });
let party: Party;
let sent: string[];
const say = (id: string, verdict: unknown, lantern = false) => party.answer(id, party.state.game, party.state.round, verdict, lantern);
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
    say('b', i ? good(100, 'Yew') : null);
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
  say('b', good(9000));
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

test('eight at most, names stay apart, and a late arrival plays from the next question', () => {
  party.start();
  for (const [id, name] of [['c', 'ben'], ['d', 'Di'], ['e', 'Eve'], ['f', 'Fay'], ['g', 'Gita'], ['i', 'Ivy'], ['j', 'Jo']]) party.arrive(id, name);
  expect(party.state.players.map((p) => p.name)).toEqual(['Anu', 'Ben', 'ben 2', 'Di', 'Eve', 'Fay', 'Gita', 'Ivy']);
  say('h', null); say('b', null);
  expect(party.state.phase).toBe('reveal');
  party.next();
  expect(party.state.players.every((p) => !p.done)).toBe(true);
});

test('the same answer is shared out, and the lantern doubles once', () => {
  party.start();
  say('h', good(70), true); say('b', good(70, 'holly'));
  expect(party.state.players.map((p) => p.last)).toMatchObject([{ same: 2, gained: 70, lantern: true }, { same: 2, gained: 35, lantern: false }]);
  expect(party.state.players.map((p) => p.lantern)).toEqual([false, true]);
  party.next();
  say('h', good(70), true); say('b', null, true);
  expect(points()).toEqual({ Anu: 140, Ben: 35 });
  expect(party.state.players.map((p) => p.lantern)).toEqual([false, false]); // spent, though nothing counted
});

test('everyone who gives the same answer gets the same for it', () => {
  party.start();
  say('h', good(80)); say('b', good(70));
  expect(points()).toEqual({ Anu: 40, Ben: 40 });
});

test('a player who drops out gets their climb back, and nobody can take the host’s', () => {
  party.start();
  say('h', good(45)); say('b', good(70, 'Yew'));
  party.leave('b');
  party.arrive('b2', 'Ben');
  party.back('b2', 'b');
  expect(points()).toEqual({ Anu: 45, Ben: 70 });
  party.arrive('b3', 'Ben'); // the old connection has not been missed yet
  party.back('b3', 'b2');
  expect(party.state.players.map((p) => [p.id, p.name, p.points])).toEqual([['h', 'Anu', 45], ['b3', 'Ben', 70]]);
  party.next();
  party.leave('b3'); party.arrive('b4', 'Ben'); party.back('b4', 'b3');
  expect(party.state.players[1]).toMatchObject({ id: 'b4', done: false }); // still has time to answer
  party.back('b4', 'h');
  expect(points()).toEqual({ Anu: 45, Ben: 70 });
});
