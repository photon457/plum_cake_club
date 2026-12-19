// What this browser remembers: today's climb, so it can be finished after a reload but not redone, and your records.
import { METRES_PER_POINT, ROUNDS } from '../../../shared/chrillion/questions';
import type { Result } from '../../../shared/chrillion/protocol';
import { rankOf } from '../../../shared/chrillion/ranks';

export interface Today { climb: number; results: (Result | null)[]; lantern: boolean }
export interface Diary { today: Today | null; climbs: number; best: number; chrillions: number; streak: number; last: number }
const KEY = 'chrillion-diary';
const EMPTY: Diary = { today: null, climbs: 0, best: 0, chrillions: 0, streak: 0, last: 0 };

export const heightOf = (results: (Result | null)[]) => results.reduce((sum, r) => sum + (r?.gained ?? 0), 0) * METRES_PER_POINT;

export function readDiary(store: Pick<Storage, 'getItem'> = localStorage): Diary {
  try {
    const saved = { ...EMPTY, ...JSON.parse(store.getItem(KEY) ?? '{}') } as Diary;
    if (saved.today && !Array.isArray(saved.today.results)) saved.today = null;
    return saved;
  } catch { return { ...EMPTY }; }
}
function write(diary: Diary, store: Pick<Storage, 'setItem'>) { try { store.setItem(KEY, JSON.stringify(diary)); } catch { /* private window: play on without */ } }

/** Today's climb if it has been started, and whether it is finished. */
export const todaysClimb = (diary: Diary, climb: number) => (diary.today?.climb === climb ? { ...diary.today, finished: diary.today.results.length >= ROUNDS } : null);

export function saveToday(today: Today, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage) { write({ ...readDiary(store), today }, store); }

/** Adds a finished climb to the records. `climb` is the day's number, or 0 for a free climb or a party. */
export function addClimb(results: (Result | null)[], climb: number, store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): { record: boolean; diary: Diary } {
  const diary = readDiary(store);
  const height = heightOf(results);
  const record = height > diary.best;
  const next: Diary = {
    ...diary, climbs: diary.climbs + 1, best: Math.max(diary.best, height),
    chrillions: diary.chrillions + results.filter((r) => r && rankOf(r.points).id === 'chrillion').length,
    ...(climb && climb !== diary.last && { streak: climb === diary.last + 1 ? diary.streak + 1 : 1, last: climb }),
  };
  write(next, store);
  return { record: record && diary.climbs > 0, diary: next };
}
