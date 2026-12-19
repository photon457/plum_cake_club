import { expect, test } from 'vitest';
import { QUESTIONS, ROUNDS, climbNumber, daily, faults, match, normalise, pick } from '../../../shared/chrillion/questions';
import { gain, pointsForShare, rankOf, shareForPoints } from '../../../shared/chrillion/ranks';

const ask = (id: string, text: string) => match(QUESTIONS.find((q) => q.id === id)!, text);

test('every question is fit to play, and none is there twice', () => {
  for (const question of QUESTIONS) expect(faults(question), question.prompt).toEqual([]);
  expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  expect(new Set(QUESTIONS.map((q) => normalise(q.prompt))).size).toBe(QUESTIONS.length);
});

test('faults are found', () => {
  const broken = { id: 'No 1', prompt: 'What?', answers: { 10: ['Cat|cats', 'Dog'], 25: ['dogs'], 45: [], 70: ['!'], 100: ['Owl'] } };
  expect(faults(broken)).toEqual(expect.arrayContaining(['bad id', 'bad prompt', 'empty or listed twice: "dog"', 'no answers worth 45', 'empty or listed twice: ""']));
});

test('typing slips, plurals, accents and articles are forgiven', () => {
  expect(ask('reindeer', ' RUDOLHP ')?.name).toBeUndefined(); // two slips in a short word is too far
  expect(ask('reindeer', 'Rudoph')?.name).toBe('Rudolph');
  expect(ask('movie', 'nightmare before chrismas')?.name).toBe('The Nightmare Before Christmas');
  expect(ask('movie', 'Joyeux Noël')?.points).toBe(100);
  expect(ask('tree', 'baubles')?.name).toBe('Bauble');
  expect(ask('country', 'iceland')?.name).toBe('Iceland'); // one letter from Ireland
});

test('wrong and empty answers do not count', () => {
  for (const text of ['', '  ', '!!!', 'the', 'toaster']) expect(ask('reindeer', text)).toBeUndefined();
});

test('rarer answers are worth more, and points and shares agree', () => {
  expect([0.5, 0.3, 0.13, 0.06, 0.025, 0.004, 0.0001].map(pointsForShare)).toEqual([10, 10, 25, 45, 70, 100, 100]);
  for (let points = 10; points <= 100; points += 5) expect(pointsForShare(shareForPoints(points))).toBe(points);
  expect([0, 10, 24, 25, 45, 70, 89, 90, 100].map((p) => rankOf(p).id)).toEqual(['coal', 'tinsel', 'tinsel', 'cane', 'bell', 'sleigh', 'sleigh', 'chrillion', 'chrillion']);
});

test('friends share, and the lantern doubles', () => {
  expect([gain(100), gain(100, 2), gain(100, 1, true), gain(25, 2, true), gain(10, 3)]).toEqual([100, 50, 200, 30, 5]);
});

test('the daily climb is the same all day, counts up, and repeats nothing for a week', () => {
  expect(climbNumber(new Date(2026, 11, 1, 0, 5))).toBe(1);
  expect(climbNumber(new Date(2026, 11, 25, 23, 59))).toBe(25);
  expect(climbNumber(new Date(2027, 0, 1))).toBe(32);
  expect(daily(25)).toEqual(daily(25));
  const days = Math.floor(QUESTIONS.length / ROUNDS);
  const week = Array.from({ length: days }, (_, i) => daily(days * 3 + i)).flat().map((q) => q.id);
  expect(new Set(week).size).toBe(days * ROUNDS);
});

test('a seed always gives the same seven different questions', () => {
  expect(pick(20261225)).toEqual(pick(20261225));
  expect(new Set(pick(20261225)).size).toBe(ROUNDS);
  expect(pick(20261225)).not.toEqual(pick(20261226));
});
