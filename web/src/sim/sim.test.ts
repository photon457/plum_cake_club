import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { createAdult, updateAdult } from './family';
import { APPACHAN_BED, HEIGHT, HOUSE_MAP, PLAYER_START, ROOMS, WIDTH, findPath, isBlocked, moveCircle, wallsBetween } from './grid';
import { heardAt, type Noise } from './noise';

const run = (seconds: number, step: (dt: number) => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60);
};

describe('house', () => {
  it('has equal-width rows', () => {
    expect(HOUSE_MAP.every((row) => row.length === WIDTH)).toBe(true);
  });
  it('can be walked from the start to every open cell', () => {
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        if (isBlocked(x + 0.5, y + 0.5)) continue;
        const path = findPath(PLAYER_START, { x: x + 0.5, y: y + 0.5 }, 0.3);
        if (Math.floor(PLAYER_START.x) !== x || Math.floor(PLAYER_START.y) !== y) expect(path.length).toBeGreaterThan(0);
      }
    }
    for (const room of ROOMS) expect(isBlocked(room.pos.x, room.pos.y)).toBe(false);
  });
  it('stops the player at walls', () => {
    let p = { x: 1.5, y: 1.5 };
    for (let i = 0; i < 100; i++) p = moveCircle(p, -0.05, 0, 0.3);
    expect(p.x).toBeGreaterThanOrEqual(1.3);
  });
});

describe('noise', () => {
  it('is weaker through walls', () => {
    expect(wallsBetween({ x: 5.5, y: 2.5 }, { x: 9.5, y: 2.5 })).toBe(1);
    const open = heardAt({ pos: { x: 2.5, y: 6.5 }, loudness: 1 }, { x: 6.5, y: 6.5 });
    const walled = heardAt({ pos: { x: 5.5, y: 2.5 }, loudness: 1 }, { x: 9.5, y: 2.5 });
    expect(walled).toBeCloseTo(open * CONFIG.noise.wallFactor);
  });
});

describe('Appachan', () => {
  const far = PLAYER_START;

  it('sleeps through silence', () => {
    const a = createAdult('appachan', APPACHAN_BED, CONFIG.appachan.hearing);
    run(10, (dt) => updateAdult(a, far, [], dt));
    expect(a.state).toBe('sleep');
  });

  it('wakes, walks to the noise, then goes back to bed', () => {
    const a = createAdult('appachan', APPACHAN_BED, CONFIG.appachan.hearing);
    const spot = { x: 18.5, y: 7.5 };
    const noise: Noise[] = [{ pos: spot, loudness: 1 }];
    run(6, (dt) => { if (a.state === 'sleep' || a.state === 'stir') updateAdult(a, far, noise, dt); });
    expect(a.state).toBe('search');
    let closest = Infinity;
    run(60, (dt) => {
      updateAdult(a, far, [], dt);
      closest = Math.min(closest, Math.hypot(a.pos.x - spot.x, a.pos.y - spot.y));
    });
    expect(closest).toBeLessThan(0.6);
    expect(a.state).toBe('sleep');
    expect(a.pos.y).toBeLessThan(3);
  });

  it('catches a player who stays next to the noise', () => {
    const a = createAdult('appachan', APPACHAN_BED, CONFIG.appachan.hearing);
    const player = { x: 18.5, y: 4.5 };
    let caught = false;
    run(20, (dt) => { caught ||= updateAdult(a, player, [{ pos: player, loudness: 1 }], dt); });
    expect(caught).toBe(true);
  });
});
