import { describe, expect, it } from 'vitest';
import { PLAYER_START, isBlocked, isWall } from '../sim/grid';
import { followCamera, steer } from './follow';

describe('follow camera', () => {
  it('never ends up inside a wall, wherever you stand and look', () => {
    for (let y = 1.5; y < 15; y += 1) {
      for (let x = 1.5; x < 23; x += 1) {
        if (isBlocked(x, y)) continue;
        for (let yaw = 0; yaw < 6.3; yaw += 0.4) {
          const { eye } = followCamera({ x, y }, { yaw, pitch: 0.3, distance: 3.2 });
          expect(isWall(eye.x, eye.y), `${x},${y},${yaw}`).toBe(false);
        }
      }
    }
  });

  it('sits behind the player and pulls in when a wall is at their back', () => {
    const open = followCamera({ x: 12, y: 6.5 }, { yaw: 0, pitch: 0.2, distance: 3 });
    expect(open.eye.x).toBeLessThan(10);
    expect(followCamera(PLAYER_START, { yaw: Math.PI / 2, pitch: 0.2, distance: 3 }).distance).toBeLessThan(1.6);
  });

  it('stays back after walking through a doorway', () => {
    expect(followCamera({ x: 3.5, y: 7 }, { yaw: Math.PI / 2, pitch: 0.3, distance: 2.8 }).distance).toBeGreaterThan(2);
  });

  it('moves relative to where you look', () => {
    expect(steer(0, 1, 0)).toEqual({ dx: 1, dy: 0 });
    const right = steer(Math.PI / 2, 0, 1);
    expect(right.dx).toBeCloseTo(-1);
    expect(right.dy).toBeCloseTo(0);
  });
});
