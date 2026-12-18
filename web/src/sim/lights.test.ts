import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { createGame, stepGame, type Input } from './game';
import { at } from './grid';
import { isLit, roomAt, sightOf } from './lights';
import { FUSE } from './spots';

const STILL: Input = { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 };
const DT = 1 / 30;
const run = (g: ReturnType<typeof createGame>, s: number, input = STILL) => { for (let t = 0; t < s; t += DT) stepGame(g, input, DT); };

describe('house lights', () => {
  it('finds the room a spot is in', () => {
    expect(roomAt(at(0, 4.5, 3.5))).toBeGreaterThanOrEqual(0);
    expect(roomAt({ x: 1, y: 1 })).toBe(-1);
  });

  it('lets adults see you further in a lit room than in the dark', () => {
    const g = createGame(1, 'normal');
    g.me.pos = at(0, 4.5, 3.5);
    g.me.lamp = false;
    const dark = sightOf(g, g.me);
    g.lights[roomAt(g.me.pos)] = true;
    expect(isLit(g, roomAt(g.me.pos))).toBe(true);
    expect(sightOf(g, g.me)).toBeGreaterThan(dark);
    g.me.lamp = true;
    g.lights[roomAt(g.me.pos)] = false;
    expect(sightOf(g, g.me)).toBeGreaterThan(CONFIG.light.darkSight);
  });

  it('puts the whole house in the dark when the fuse is pulled', () => {
    const g = createGame(1, 'normal');
    g.me.pos = at(0, 4.5, 3.5);
    g.lights[roomAt(g.me.pos)] = true;
    g.me.pos = { ...FUSE.pos };
    run(g, 0.2, { ...STILL, interact: true });
    expect(g.fuseOff).toBe(true);
    expect(g.lights.some((_, i) => isLit(g, i))).toBe(false);
  });

  it('turns the lamp off with the toggle', () => {
    const g = createGame(1, 'normal');
    expect(g.me.lamp).toBe(true);
    stepGame(g, { ...STILL, toggleLamp: true }, DT);
    expect(g.me.lamp).toBe(false);
  });
});
