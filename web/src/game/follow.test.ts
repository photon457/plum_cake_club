import { describe, expect, it } from 'vitest';
import { HEIGHT, PLAYER_START, WIDTH, at, heightAt, isBlocked, isWall } from '../sim/grid';
import { followCamera, steer } from './follow';

describe('follow camera', () => {
  it('never ends up inside a wall, wherever you stand and look', () => {
    for (let y = 1.5; y < HEIGHT; y += 1.5) {
      for (let x = 1.5; x < WIDTH; x += 1.5) {
        if (isBlocked(x, y)) continue;
        for (let yaw = 0; yaw < 6.3; yaw += 0.8) {
          const { eye } = followCamera({ x, y }, { yaw, pitch: 0.3, distance: 3.2 });
          expect(isWall(eye.x, eye.y), `${x},${y},${yaw}`).toBe(false);
        }
      }
    }
  });

  it('sits behind the player and pulls in when a wall is at their back', () => {
    const open = followCamera(at(0, 12.5, 10.5), { yaw: 0, pitch: 0.2, distance: 3 });
    expect(open.eye.x).toBeLessThan(at(0, 12.5, 10.5).x - 2);
    expect(followCamera(at(0, 9.5, 3.5), { yaw: 0, pitch: 0.2, distance: 3 }).distance).toBeLessThan(1.6);
  });

  it('stays back after walking through a doorway', () => {
    expect(followCamera(at(0, 3.5, 8.5), { yaw: Math.PI / 2, pitch: 0.3, distance: 2.8 }).distance).toBeGreaterThan(2);
  });

  it('keeps the camera under the ceiling indoors and above the floor upstairs', () => {
    const down = at(0, 8.5, 10.5);
    const up = at(1, 8.5, 10.5);
    const low = followCamera(down, { yaw: 0, pitch: 0.9, distance: 4 }).eye.height;
    const high = followCamera(up, { yaw: 0, pitch: 0.9, distance: 4 }).eye.height;
    expect(low).toBeLessThan(3);
    expect(high).toBeGreaterThan(heightAt(up));
    expect(high).toBeLessThan(6.2);
  });

  it('starts the player in the open, looking toward the house', () => {
    expect(followCamera(PLAYER_START, { yaw: -Math.PI / 2, pitch: 0.3, distance: 2.8 }).distance).toBeGreaterThan(2);
  });

  it('moves relative to where you look', () => {
    expect(steer(0, 1, 0)).toEqual({ dx: 1, dy: 0 });
    const right = steer(Math.PI / 2, 0, 1);
    expect(right.dx).toBeCloseTo(-1);
    expect(right.dy).toBeCloseTo(0);
  });
});
