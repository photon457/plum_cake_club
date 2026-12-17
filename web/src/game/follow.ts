// Third-person camera maths. Angles are in grid space: yaw 0 looks along +x, +pi/2 along +y.
import type { Vec2 } from '../../../shared/protocol';
import { isWall } from '../sim/grid';

export const WALL_HEIGHT = 2.4;
export const LINTEL_HEIGHT = 2;
export const DOORWAYS: Vec2[] = [3, 12, 18].map((x) => ({ x, y: 5 })).concat([5, 12, 18].map((x) => ({ x, y: 10 })));

export interface Look { yaw: number; pitch: number; distance: number }

export const PIVOT_HEIGHT = 1.4;
const SHOULDER = 0.35;
const PAD = 0.12; // keeps the lens off the plaster

function solid(x: number, y: number): boolean {
  return [-PAD, PAD].some((dx) => [-PAD, PAD].some((dy) => isWall(x + dx, y + dy)));
}

const inDoorway = (x: number, y: number) =>
  DOORWAYS.some((d) => d.x === Math.floor(x) && Math.abs(y - (d.y + 0.5)) < 0.5 + PAD);

/** Where the camera sits and what it looks at. It slides in closer rather than pass through a wall. */
export function followCamera(player: Vec2, look: Look) {
  const forward = { x: Math.cos(look.yaw), y: Math.sin(look.yaw) };
  const right = { x: -forward.y, y: forward.x };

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
      let height = Math.min(WALL_HEIGHT - 0.15, Math.max(0.25, PIVOT_HEIGHT + Math.sin(look.pitch) * d));
      // Stay low if the view back passes through a doorway, or the lintel would hide the player.
      for (let t = 0; t <= d; t += 0.1) {
        const p = back(t);
        if (inDoorway(p.x, p.y)) { height = Math.min(height, LINTEL_HEIGHT - 0.35); break; }
      }
      return { ...back(d), height };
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
    height: PIVOT_HEIGHT - Math.sin(look.pitch),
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
