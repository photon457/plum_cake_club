import { expect, test } from 'vitest';
import { tunes } from './sound';

test('every tune has a chord for each of its bars', () => {
  for (const [name, { notes, chords, bar }] of Object.entries(tunes)) {
    expect(notes.reduce((sum, [, beats]) => sum + beats, 0) / bar, name).toBe(chords.length);
  }
});
