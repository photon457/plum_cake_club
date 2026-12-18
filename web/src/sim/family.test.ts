import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { createDog, updateDog } from './dog';
import { alertTo, updateAdult } from './family';
import { type Game, type Input, createGame, stepGame } from './game';
import { HOUSE_MAP, isBlocked } from './grid';
import { placeObjects } from './objects';

const still: Input = { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 };
const run = (g: Game, seconds: number, input: Input = still) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepGame(g, input, 1 / 60);
};

describe('noisy objects', () => {
  it('are placed on open floor', () => {
    expect(HOUSE_MAP.length).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) {
      for (const o of placeObjects(Math.random)) expect(isBlocked(o.pos.x, o.pos.y), o.kind).toBe(false);
    }
  });

  it('clang once per visit, and less when sneaking', () => {
    const volume = (sneak: boolean) => {
      const g = createGame(1);
      g.objects = [{ kind: 'tumblers', pos: { ...g.player }, touching: false }];
      run(g, 0.05, { ...still, sneak });
      const loudness = g.loudness;
      run(g, 2, { ...still, sneak });
      expect(g.loudness).toBe(0);
      return loudness;
    };
    expect(volume(true)).toBeLessThan(volume(false));
  });
});

describe('Kuttan', () => {
  it('sleeps through silence and barks at noise', () => {
    const dog = createDog();
    expect(updateDog(dog, [], 1)).toBe(false);
    let barks = 0;
    for (let i = 0; i < 180; i++) barks += Number(updateDog(dog, [{ pos: dog.pos, loudness: 1 }], 1 / 60));
    expect(barks).toBe(1);
  });

  it('gets both adults up', () => {
    const g = createGame(1, 'easy');
    g.dog.wake = 0.99;
    g.player = { x: g.dog.pos.x - 1, y: g.dog.pos.y };
    run(g, 0.3, { ...still, voice: 0.8 });
    expect(g.adults.map((a) => a.state)).toEqual(['search', 'search']);
  });
});

describe('Ammachi', () => {
  it('raises the alarm when she finds the cake gone', () => {
    const g = createGame(3, 'easy');
    g.kunjumon.fed = true;
    g.hasCake = true;
    g.player = { x: 4.5, y: 14.5 };
    g.objects = [];
    const [appachan, ammachi] = g.adults;
    Object.assign(ammachi, { state: 'search', wake: 1, path: [], lookTimer: CONFIG.adult.lookTime });
    run(g, 1 / 60);
    expect(g.cakeChecked).toBe(true);
    for (let t = 0; t < 60 && !g.alarmed; t += 1 / 60) run(g, 1 / 60);
    expect(g.alarmed).toBe(true);
    expect(appachan.wake).toBe(1);
  });
});

describe('the stairs', () => {
  it('lets an upstairs sleeper walk down to a noise in the hall', () => {
    const g = createGame(1, 'easy');
    const hall = { x: 9.5 + 8, y: 14.5 };
    const appachan = g.adults[0];
    g.player = { x: 21.5, y: 30.5 };
    g.objects = [];
    alertTo(appachan, hall);
    let wentDown = false;
    for (let t = 0; t < 70; t += 1 / 30) {
      updateAdult(appachan, g.player, [], 1 / 30);
      wentDown ||= appachan.pos.x < 40;
    }
    expect(wentDown).toBe(true);
  });
});
