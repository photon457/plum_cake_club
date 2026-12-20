import { expect, it } from 'vitest';
import { GAMES, codeFor, gameOf, readCode, roomPart, withGame } from '../../shared/codes';

it('opens the right game from the first two letters', () => {
  expect(readCode('APKTQX')).toEqual({ game: 'appachan', code: 'APKTQX' });
  expect(readCode(' rr-ktqx ')).toEqual({ game: 'roulette', code: 'RRKTQX' });
  expect(readCode('cfktqx')).toEqual({ game: 'friend', code: 'CFKTQX' });
  expect(readCode('ch ktqx')).toEqual({ game: 'chrillion', code: 'CHKTQX' });
  expect(gameOf('c')).toBeNull();
  expect(gameOf('ch')).toBe('chrillion');
});
it('turns away anything else', () => {
  for (const bad of ['', 'AP', 'KTQX', 'APKTQ', 'APKTQXZ', 'ZZKTQX', 'APKTQO', 'APKTQ1', '<b>APK']) expect(readCode(bad)).toBeNull();
});
it('takes the last four letters alone on a game’s own page, but never another game’s code', () => {
  expect(codeFor('appachan', 'ktqx')).toBe('APKTQX');
  expect(codeFor('chrillion', 'APKTQX')).toBeNull();
});
it('still reaches five-letter rooms on an older Roulette server', () => {
  expect(codeFor('roulette', 'KTQXZ')).toBe('RRKTQXZ');
  expect(readCode('RRKTQXZ')).toEqual({ game: 'roulette', code: 'RRKTQXZ' });
});
it('uses letters that cannot be misread, and gives the server back its own part', () => {
  for (const { prefix } of Object.values(GAMES)) expect(prefix).toMatch(/^[A-HJ-NP-Z]{2}$/);
  expect(roomPart(withGame('chrillion', 'KTQX'))).toBe('KTQX');
});
