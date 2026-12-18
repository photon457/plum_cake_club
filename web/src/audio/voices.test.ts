import { expect, it } from 'vitest';
import { allLines, pickLine } from './voices';

it('has exactly one recording for every line', () => {
  const files = allLines().map((l) => l.url.replace('/voices/', ''));
  const recorded = Object.keys(import.meta.glob('../../public/voices/*.mp3')).map((path) => path.split('/').pop());
  expect(recorded.sort()).toEqual(files.sort());
});

it('never repeats a line straight away', () => {
  let before = '';
  for (let i = 0; i < 50; i++) {
    const { url } = pickLine('ammachi-chase');
    expect(url).not.toBe(before);
    before = url;
  }
});
