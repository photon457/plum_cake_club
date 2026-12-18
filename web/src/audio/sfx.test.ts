import { expect, it } from 'vitest';
import { NIGHT, RECORDED } from './sfx';

it('has a file for every recorded sound, and no spare ones', () => {
  const wanted = [NIGHT, ...Object.values(RECORDED).flatMap((r) => r.files)];
  const there = Object.keys(import.meta.glob('../../public/sounds/*.mp3')).map((path) => path.split('/').pop()!.replace('.mp3', ''));
  expect(there.sort()).toEqual(wanted.sort());
});
