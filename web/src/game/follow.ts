// Third-person camera maths. Angles are in grid space: yaw 0 looks along +x, +pi/2 along +y.
import type { Vec2 } from '../../../shared/protocol';
import { DOORS, FLOOR_H, HOUSE, OFFSET, STAIRS, WALL_H } from '../sim/layout';
import { cellAt, heightAt, isCovered, isWall, levelOf } from '../sim/grid';

export const DOOR_H = 2.1;
export { WALL_H };

export interface Look { yaw: number; pitch: number; distance: number }

export const PIVOT_HEIGHT = 1.4;
const SHOULDER = 0.35;
const PAD = 0.12; // keeps the lens off the plaster

function solid(x: number, y: number): boolean {
  return [-PAD, PAD].some((dx) => [-PAD, PAD].some((dy) => isWall(x + dx, y + dy) || cellAt(x + dx, y + dy) === 'F'));
}

const inDoorway = (x: number, y: number) =>
  DOORS.some((d) => d.x + d.level * OFFSET === Math.floor(x) && Math.floor(y) === d.y);

/** The stairwell is open to the floor above; everywhere else a ceiling is overhead. */
const inStairwell = (p: Vec2) => {
  const x = p.x - levelOf(p) * OFFSET;
  return x >= STAIRS.x && x <= STAIRS.x + STAIRS.length && p.y >= STAIRS.y && p.y <= STAIRS.y + STAIRS.width;
};

/** The highest the camera may be at a spot: under a roof it stays below the ceiling. */
export function ceilingAt(p: Vec2, playerBase: number): number {
  const level = levelOf(p);
  const insideHouse = p.x - level * OFFSET > HOUSE.x && p.x - level * OFFSET < HOUSE.x + HOUSE.w && p.y > HOUSE.y && p.y < HOUSE.y + HOUSE.h;
  if (insideHouse) return level * FLOOR_H + WALL_H - 0.15 + (level === 0 && inStairwell(p) ? FLOOR_H : 0);
  if (isCovered(p)) return level * FLOOR_H + WALL_H - 0.65; // verandah roof
  return playerBase + 4.5;
}

/** Where the camera sits and what it looks at. It slides in closer rather than pass through a wall. */
export function followCamera(player: Vec2, look: Look) {
  const forward = { x: Math.cos(look.yaw), y: Math.sin(look.yaw) };
  const right = { x: -forward.y, y: forward.x };
  const base = heightAt(player);
  const floor = levelOf(player) * FLOOR_H;

  // Step out to the shoulder, stopping before anything solid.
  let shoulder = 0;
  while (shoulder < SHOULDER && !solid(player.x + right.x * (shoulder + 0.05), player.y + right.y * (shoulder + 0.05))) shoulder += 0.05;

  const reach = (side: number) => {
    const pivot = { x: player.x + right.x * side, y: player.y + right.y * side };
    const at = (d: number) => {
      const back = (t: number) => ({
        x: pivot.x - forward.x * Math.cos(look.pitch) * t,
        y: pivot.y - forward.y * Math.cos(look.pitch) * t,
      });
      const spot = back(d);
      let height = Math.max(base + 0.25, base + PIVOT_HEIGHT + Math.sin(look.pitch) * d);
      height = Math.min(height, Math.max(base + 0.4, ceilingAt(spot, base)));
      // Stay low if the view back passes through a doorway, or the lintel would hide the player.
      for (let t = 0; t <= d; t += 0.1) {
        const p = back(t);
        if (inDoorway(p.x, p.y)) { height = Math.min(height, floor + DOOR_H - 0.35); break; }
      }
      return { ...spot, height };
    };
    let distance = 0;
    while (distance < look.distance) {
      const next = at(distance + 0.05);
      if (solid(next.x, next.y)) break;
      distance += 0.05;
    }
    return { pivot, at, distance };
  };
  // Swing in behind the player when the shoulder view would snag, as in a doorway.
  let best = reach(shoulder);
  for (const side of [shoulder / 2, 0]) {
    const other = reach(side);
    if (other.distance > best.distance + 0.3) best = other;
  }
  const { pivot, at, distance } = best;
  const eye = at(distance);
  const target = {
    x: pivot.x + forward.x * Math.cos(look.pitch),
    y: pivot.y + forward.y * Math.cos(look.pitch),
    height: base + PIVOT_HEIGHT - Math.sin(look.pitch),
  };
  return { eye, target, distance };
}

/** Turns "forward / strafe right" from the keyboard into a direction on the grid. */
export function steer(yaw: number, forward: number, strafe: number) {
  return {
    dx: Math.cos(yaw) * forward - Math.sin(yaw) * strafe,
    dy: Math.sin(yaw) * forward + Math.cos(yaw) * strafe,
  };
}
