import { expect, test } from 'vitest';
import { QUESTIONS, ROUNDS, TIERS, faults, match, normalise, pick, pointsForShare } from '../../shared/questions';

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

test('rarer answers are worth more', () => {
  const points = [0.5, 0.15, 0.05, 0.02, 0.001].map(pointsForShare);
  expect(points).toEqual(TIERS);
});

test('a seed always gives the same seven different questions', () => {
  expect(pick(20261225)).toEqual(pick(20261225));
  expect(new Set(pick(20261225)).size).toBe(ROUNDS);
  expect(pick(20261225)).not.toEqual(pick(20261226));
});
