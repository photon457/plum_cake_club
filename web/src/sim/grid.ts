// The compound as a grid of 1 m cells, both floors side by side. Pure logic: no Babylon imports.
//   '#' wall   'f' furniture   '.' house floor   ',' yard   'v' verandah   's' stairs   'D' top of the stairs
//   'F' compound wall   'G' gate   'T' tree, well or plant   'P' pillar   'r' railing   'X' empty air
import type { Vec2 } from '../../../shared/protocol';
import { COMPOUND_W, FLOOR_H, FURNITURE, type FurnitureKind, HOUSE, MAP, OFFSET, SPAWN, STAIRS } from './layout';

export { at, BEDS, COMPOUND_H, COMPOUND_W, DOG_MAT, DOORS, FRONT_DOOR, FURNITURE, GATE, HOUSE, KUNJUMON_AREA, KUNJUMON_START, OFFSET, ROOMS, SPAWN, STAIRS, WIN_RADIUS } from './layout';

export const HOUSE_MAP = MAP;
export const WIDTH = HOUSE_MAP[0].length;
export const HEIGHT = HOUSE_MAP.length;
export const PLAYER_START = SPAWN;

export function cellAt(x: number, y: number): string {
  return HOUSE_MAP[Math.floor(y)]?.[Math.floor(x)] ?? '#';
}

/** Walls stop sound and sight. Railings and fences stop neither. */
export const isWall = (x: number, y: number) => cellAt(x, y) === '#';

// Furniture taller than a cousin. Eyes look over anything lower, such as tables, cots and trunks.
const TALL = new Set<FurnitureKind>(['almirah', 'cupboard', 'fridge', 'pooja', 'tree', 'clock', 'xmastree', 'pulkoodu']);
const tallCells = new Set(FURNITURE.filter((f) => TALL.has(f.kind)).flatMap((f) =>
  Array.from({ length: f.w * f.h }, (_, i) =>
    (HOUSE.y + f.y + Math.floor(i / f.w)) * WIDTH + HOUSE.x + f.x + (i % f.w) + f.level * OFFSET)));
export const blocksSight = (x: number, y: number) => isWall(x, y) || tallCells.has(Math.floor(y) * WIDTH + Math.floor(x));
const WALKABLE = '.,vsD';
export const isBlocked = (x: number, y: number) => !WALKABLE.includes(cellAt(x, y));
/** Under a roof, where the camera must stay below the ceiling. */
export const isCovered = (p: Vec2) => '.vsD'.includes(cellAt(p.x, p.y));

export const levelOf = (p: Vec2): 0 | 1 => (p.x >= OFFSET ? 1 : 0);
/** The same spot on the other floor's copy of the grid. */
export const shiftLevel = (p: Vec2, from: 0 | 1, to: 0 | 1): Vec2 => ({ x: p.x + (to - from) * OFFSET, y: p.y });

/** Height of the floor under a position, in metres. The stairs are a ramp. */
export function heightAt(p: Vec2): number {
  const level = levelOf(p);
  const c = cellAt(p.x, p.y);
  if (c === 's' || c === 'D') {
    const run = Math.min(1, Math.max(0, (p.x - level * OFFSET - STAIRS.x) / STAIRS.length));
    return run * FLOOR_H;
  }
  return level * FLOOR_H;
}

/** Where a grid position is in the 3D world: x across, y up, z toward the back of the compound. */
export function toWorld(p: Vec2, lift = 0) {
  return { x: p.x - levelOf(p) * OFFSET, y: heightAt(p) + lift, z: -p.y };
}

// Walking onto the top of the stairs carries you to the other floor. The two triggers are 0.2 m apart so
// nobody bounces back and forth.
const UP_AT = STAIRS.x + STAIRS.length - 0.4;
const DOWN_AT = UP_AT - 0.2;

export function climb(p: Vec2): Vec2 {
  const level = levelOf(p);
  const x = p.x - level * OFFSET;
  if (level === 0 && cellAt(p.x, p.y) === 's' && x >= UP_AT) return { x: p.x + OFFSET, y: p.y };
  if (level === 1 && cellAt(p.x, p.y) === 'D' && x <= DOWN_AT) return { x: p.x - OFFSET, y: p.y };
  return p;
}

/** Cells joined by the stairs, so a path can cross between floors. */
const LINKS = new Map<number, number>();
for (let dy = 0; dy < STAIRS.width; dy++) {
  const up = (STAIRS.y + dy) * WIDTH + STAIRS.x + STAIRS.length - 1 + OFFSET;
  const down = (STAIRS.y + dy) * WIDTH + STAIRS.x + STAIRS.length - 1;
  LINKS.set(down, up);
  LINKS.set(up, down);
}

export function circleFits(p: Vec2, r: number): boolean {
  return !isBlocked(p.x - r, p.y - r) && !isBlocked(p.x + r, p.y - r)
    && !isBlocked(p.x - r, p.y + r) && !isBlocked(p.x + r, p.y + r);
}

/** Moves a circle, sliding along walls. Steps must be smaller than a cell. */
export function moveCircle(p: Vec2, dx: number, dy: number, r: number): Vec2 {
  let { x, y } = p;
  if (circleFits({ x: x + dx, y }, r)) x += dx;
  if (circleFits({ x, y: y + dy }, r)) y += dy;
  return climb({ x, y });
}

export const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Number of separate walls a straight line passes through. */
export function wallsBetween(a: Vec2, b: Vec2): number {
  const steps = Math.max(1, Math.ceil(distance(a, b) / 0.1));
  let walls = 0;
  let inside = false;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wall = isWall(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    if (wall && !inside) walls++;
    inside = wall;
  }
  return walls;
}

/** How far eyes at `from` can see in a direction before a wall or tall furniture, up to `range`. */
export function sightDistance(from: Vec2, angle: number, range: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let d = 0; d < range; d += 0.05) if (blocksSight(from.x + dx * d, from.y + dy * d)) return d;
  return range;
}

/** Whether eyes at `from`, looking along `facing`, see `p`: near enough, in front of them, and nothing in the way. */
export function inSight(from: Vec2, facing: number, p: Vec2, range: number, halfAngle: number): boolean {
  const d = distance(from, p);
  if (levelOf(from) !== levelOf(p) || d > range) return false;
  const angle = Math.atan2(p.y - from.y, p.x - from.x);
  const off = angle - facing;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= halfAngle && sightDistance(from, angle, d) >= d;
}

function clearWalk(a: Vec2, b: Vec2, r: number): boolean {
  const steps = Math.max(1, Math.ceil(distance(a, b) / 0.1));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!circleFits({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, r)) return false;
  }
  return true;
}

/** Nearest open cell centre, for targets that fall inside furniture or walls. */
export function nearestOpen(p: Vec2): Vec2 {
  if (!isBlocked(p.x, p.y)) return p;
  let best: Vec2 = p;
  let bestDistance = Infinity;
  const level = levelOf(p);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = level * OFFSET; x < level * OFFSET + COMPOUND_W; x++) {
      const c = { x: x + 0.5, y: y + 0.5 };
      const d = distance(p, c);
      if (!isBlocked(c.x, c.y) && d < bestDistance) { best = c; bestDistance = d; }
    }
  }
  return best;
}

/** Breadth-first path over cells, across the stairs if need be, then shortcut where the walk is clear. */
export function findPath(from: Vec2, to: Vec2, r: number): Vec2[] {
  const goal = nearestOpen(to);
  const key = (p: Vec2) => Math.floor(p.y) * WIDTH + Math.floor(p.x);
  const start = key(from);
  const end = key(goal);
  const prev = new Map<number, number>([[start, start]]);
  const queue = [start];
  for (let i = 0; i < queue.length && !prev.has(end); i++) {
    const c = queue[i];
    const neighbours = [c - 1, c + 1, c - WIDTH, c + WIDTH];
    const link = LINKS.get(c);
    if (link !== undefined) neighbours.push(link);
    for (const n of neighbours) {
      if (!prev.has(n) && !isBlocked((n % WIDTH) + 0.5, Math.floor(n / WIDTH) + 0.5)) {
        prev.set(n, c);
        queue.push(n);
      }
    }
  }
  if (!prev.has(end)) return [];
  const cells: Vec2[] = [];
  for (let c = end; c !== start; c = prev.get(c)!) {
    cells.unshift({ x: (c % WIDTH) + 0.5, y: Math.floor(c / WIDTH) + 0.5 });
  }
  // Include the start cell's centre so a character off-centre can realign first.
  cells.unshift({ x: Math.floor(from.x) + 0.5, y: Math.floor(from.y) + 0.5 });

  const path: Vec2[] = [];
  let anchor = from;
  for (let i = 0; i < cells.length; i++) {
    const next = cells[i + 1];
    if (next && levelOf(next) === levelOf(anchor) && clearWalk(anchor, next, r)) continue;
    path.push(cells[i]);
    anchor = cells[i];
  }
  return path;
}
