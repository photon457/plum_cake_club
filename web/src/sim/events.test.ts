import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { cover } from './events';
import { type Input, createGame, stepGame } from './game';

const still: Input = { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 };

describe('the night', () => {
  it('has four adults on normal and two on easy', () => {
    expect(createGame(1).adults).toHaveLength(4);
    expect(createGame(1, 'easy').adults).toHaveLength(2);
  });

  it('runs a whole quiet night of events without anyone getting stuck or crashing', () => {
    for (let seed = 0; seed < 8; seed++) {
      const g = createGame(seed);
      for (let t = 0; t < CONFIG.round.seconds + 1 && !g.over; t += 1 / 20) {
        stepGame(g, still, 1 / 20);
        g.cues.length = 0;
      }
      expect(g.over).not.toBeNull();
    }
  });

  it('covers your noise while carols play', () => {
    const g = createGame(1);
    const normal = cover(g);
    g.events.push({ type: 'carol', left: 5 });
    expect(cover(g)).toBeLessThan(normal);
  });

  it('lets a thrown chappal make noise away from you', () => {
    const g = createGame(1);
    g.me.pos = { x: 21.5, y: 30.5 };
    g.me.facing = 0;
    stepGame(g, { ...still, throw: true }, 1 / 60);
    expect(g.me.chappals).toBe(1);
    expect(g.clanks[0].noise.pos.x).toBeGreaterThan(5);
  });
});
