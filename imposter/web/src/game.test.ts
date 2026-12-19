import { expect, test } from 'vitest';
import { POINTS } from './config';
import { accuse, addPlayer, caught, EMPTY, type Game, maxImposters, nameProblem, nextRound, nextTurn, removePlayer, startGame, toggleCredit, totals } from './game';
import { WORDS } from './words';

const table = (n: number, imposterCount = 1): Game => ({ ...EMPTY, imposterCount, players: Array.from({ length: n }, (_, i) => `P${i}`) });

test('at least 80 words, none twice', () => {
  expect(WORDS.length).toBeGreaterThanOrEqual(80);
  expect(new Set(WORDS.map((w) => w.toLowerCase())).size).toBe(WORDS.length);
});

test('names: no blanks, no repeats, 12 at most, and 3 to start', () => {
  expect(nameProblem(['Anu'], '  ')).toBeTruthy();
  expect(nameProblem(['Anu'], ' anu ')).toBeTruthy();
  expect(nameProblem(['Anu'], 'Binu')).toBe('');
  expect(addPlayer(table(12), 'Late').players).toHaveLength(12);
  expect(startGame(table(2)).phase).toBe('setup');
});

test('imposters stay in the minority when players leave', () => {
  expect([3, 4, 5, 12].map(maxImposters)).toEqual([1, 1, 2, 5]);
  expect(removePlayer(table(5, 2), 0).imposterCount).toBe(1);
});

test('each deal has the right number of different imposters, and anyone can be one', () => {
  const seen = new Set<number>();
  for (let i = 0; i < 300; i++) {
    const { imposters } = startGame(table(7, 3));
    expect(new Set(imposters).size).toBe(3);
    imposters.forEach((p) => seen.add(p));
  }
  expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

test('no word comes back until all have been used, and never twice running', () => {
  let g = startGame(table(3));
  const words = [g.word];
  for (let i = 1; i < WORDS.length; i++) words.push((g = nextRound(g)).word);
  expect(new Set(words).size).toBe(WORDS.length);
  expect(nextRound(g).word).not.toBe(g.word);
});

test('everyone looks once, then the talking starts', () => {
  let g = startGame(table(3));
  g = nextTurn(nextTurn(g));
  expect([g.phase, g.turn]).toEqual(['reveal', 2]);
  expect(nextTurn(g).phase).toBe('discuss');
});

test('points: right guessers and surviving imposters, added up over rounds', () => {
  let g: Game = { ...startGame(table(5, 2)), imposters: [0, 1] };
  g = accuse(accuse(accuse(g, 4), 0), 0);
  expect(caught(g)).toEqual([0]);
  g = toggleCredit(toggleCredit(toggleCredit(g, 2), 3), 3);
  expect(totals(g)).toEqual([0, POINTS.survived, POINTS.guessedRight, 0, 0]);
  const next = { ...nextRound(g), imposters: [1, 2] };
  expect(next.scores).toEqual([0, POINTS.survived, POINTS.guessedRight, 0, 0]);
  expect(totals(next)[1]).toBe(2 * POINTS.survived);
});
