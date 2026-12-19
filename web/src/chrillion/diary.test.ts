import { expect, test } from 'vitest';
import { addClimb, heightOf, readDiary, saveToday, todaysClimb } from './diary';

const memory = () => { const rows = new Map<string, string>(); return { getItem: (k: string) => rows.get(k) ?? null, setItem: (k: string, v: string) => { rows.set(k, v); } }; };
const got = (points: number) => ({ name: 'Yew', points, gained: points, lantern: false, same: 1 });

test('today’s climb is kept, and gone tomorrow', () => {
  const store = memory();
  saveToday({ climb: 19, results: [got(70), null], lantern: false }, store);
  expect(todaysClimb(readDiary(store), 19)).toMatchObject({ finished: false, lantern: false });
  expect(heightOf(todaysClimb(readDiary(store), 19)!.results)).toBe(700);
  expect(todaysClimb(readDiary(store), 20)).toBeNull();
});

test('records and days in a row', () => {
  const store = memory();
  expect(addClimb([got(100), got(45)], 19, store)).toMatchObject({ record: false, diary: { best: 1450, chrillions: 1, streak: 1 } });
  expect(addClimb([got(100), got(70)], 20, store)).toMatchObject({ record: true, diary: { streak: 2, climbs: 2 } });
  expect(addClimb([got(10)], 0, store).diary.streak).toBe(2);
  expect(addClimb([got(10)], 22, store).diary.streak).toBe(1);
});

test('a broken or missing diary is an empty one', () => {
  expect(readDiary({ getItem: () => '{oops' })).toMatchObject({ climbs: 0, today: null });
  expect(readDiary({ getItem: () => { throw new Error('blocked'); } })).toMatchObject({ best: 0 });
});
