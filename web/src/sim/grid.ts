// The floor plan as a grid of 1 m cells. Pure logic: no Babylon imports.
import type { Vec2 } from '../../../shared/protocol';

export const HOUSE_MAP = [
  '########################',
  '#......#.......#.......#',
  '#......#.......#.......#',
  '#ff....#....ff.#ff..ff.#',
  '#......#.......#.......#',
  '###.########.#####.#####',
  '#......................#',
  '#..........ff..........#',
  '#..........ff..........#',
  '#..............ff.....f#',
  '#####.######.#####.#####',
  '#......#.......#.......#',
  '#.f....#..fff..#..ff...#',
  '#.f....#.......#..ff...#',
  '#......#.......#.......#',
  '########################',
];

export const ROOMS: { name: string; pos: Vec2 }[] = [
  { name: "Cousins' room", pos: { x: 3.5, y: 1.5 } },
  { name: 'Guest room', pos: { x: 11.5, y: 1.5 } },
  { name: "Grandparents' room", pos: { x: 19.5, y: 1.5 } },
  { name: 'Hall', pos: { x: 6.5, y: 7.5 } },
  { name: 'Store room', pos: { x: 3.5, y: 14.3 } },
  { name: 'Kitchen', pos: { x: 11.5, y: 14.3 } },
  { name: 'Dining', pos: { x: 19.5, y: 14.3 } },
];

export const PLAYER_START: Vec2 = { x: 3.5, y: 2.5 };
export const APPACHAN_BED: Vec2 = { x: 19.5, y: 2.5 };
export const AMMACHI_BED: Vec2 = { x: 17.5, y: 2.5 };
export const UNCLE_BED: Vec2 = { x: 15.5, y: 8.5 };
export const AUNTY_BED: Vec2 = { x: 12.5, y: 2.5 };

export const WIDTH = HOUSE_MAP[0].length;
export const HEIGHT = HOUSE_MAP.length;

export type Cell = '#' | 'f' | '.';

export function cellAt(x: number, y: number): Cell {
  return (HOUSE_MAP[Math.floor(y)]?.[Math.floor(x)] ?? '#') as Cell;
}

export const isWall = (x: number, y: number) => cellAt(x, y) === '#';
export const isBlocked = (x: number, y: number) => cellAt(x, y) !== '.';

export function circleFits(p: Vec2, r: number): boolean {
  return !isBlocked(p.x - r, p.y - r) && !isBlocked(p.x + r, p.y - r)
    && !isBlocked(p.x - r, p.y + r) && !isBlocked(p.x + r, p.y + r);
}

/** Moves a circle, sliding along walls. Steps must be smaller than a cell. */
export function moveCircle(p: Vec2, dx: number, dy: number, r: number): Vec2 {
  let { x, y } = p;
  if (circleFits({ x: x + dx, y }, r)) x += dx;
  if (circleFits({ x, y: y + dy }, r)) y += dy;
  return { x, y };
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
  let best: Vec2 = p;
  let bestDistance = Infinity;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const c = { x: x + 0.5, y: y + 0.5 };
      const d = distance(p, c);
      if (!isBlocked(c.x, c.y) && d < bestDistance) { best = c; bestDistance = d; }
    }
  }
  return best;
}

/** Breadth-first path over cells, then shortcut where the walk is clear. */
export function findPath(from: Vec2, to: Vec2, r: number): Vec2[] {
  const goal = nearestOpen(to);
  const key = (p: Vec2) => Math.floor(p.y) * WIDTH + Math.floor(p.x);
  const start = key(from);
  const end = key(goal);
  const prev = new Map<number, number>([[start, start]]);
  const queue = [start];
  for (let i = 0; i < queue.length && !prev.has(end); i++) {
    const c = queue[i];
    for (const n of [c - 1, c + 1, c - WIDTH, c + WIDTH]) {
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
    if (next && clearWalk(anchor, next, r)) continue;
    path.push(cells[i]);
    anchor = cells[i];
  }
  return path;
}
