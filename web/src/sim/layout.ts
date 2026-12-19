// The compound, the two-floor house and everything in it, as data.
// Positions inside the house are in "house cells" (x right, y down from the house's back-left corner).
// Both floors share one grid: the first floor sits OFFSET columns to the right of the ground floor, so
// the same movement, noise and pathfinding code works on both. A staircase links the two.
import type { Vec2 } from '../../../shared/protocol';

export const FLOOR_H = 3.2;     // height of the first floor above the ground
export const WALL_H = 3;        // wall height on each floor
export const COMPOUND_W = 44;
export const COMPOUND_H = 34;
export const OFFSET = 48;       // columns between the ground floor and the first floor in the grid
export const HOUSE = { x: 8, y: 4, w: 28, h: 18 };
/** The straight stair rises toward +x. Cells are in compound coordinates. */
export const STAIRS = { x: 28, y: 13, length: 6, width: 2 };
export const SPAWN: Vec2 = { x: 21.5, y: 30.5 };
export const GATE = { x: 20, y: 33, w: 4 };
export const WIN_RADIUS = 3.6;
/** What the roofs cover, eaves and all, in compound coordinates: the house and the verandah. Rain stays out of these. */
export const ROOFS = [
  { x1: HOUSE.x - 1, x2: HOUSE.x + HOUSE.w + 1, y1: HOUSE.y - 1, y2: HOUSE.y + HOUSE.h + 0.5 },
  { x1: 9, x2: 35, y1: 21, y2: 25.5 },
];
export const FRONT_DOOR: Vec2 = { x: 21.5, y: 22.5 };

/** A spot inside the house, as a grid position. */
export const at = (level: 0 | 1, lx: number, ly: number): Vec2 => ({ x: HOUSE.x + lx + level * OFFSET, y: HOUSE.y + ly });

export type FurnitureKind =
  | 'cot' | 'sofa' | 'table' | 'cupboard' | 'almirah' | 'rice' | 'stove' | 'fridge' | 'counter'
  | 'bench' | 'trunk' | 'tree' | 'pooja' | 'swing' | 'crib' | 'clock' | 'armchair'
  | 'thinna' | 'easychair' | 'uruli' | 'xmastree' | 'pulkoodu';

export interface Furniture { kind: FurnitureKind; x: number; y: number; w: number; h: number; level: 0 | 1 }
const f = (level: 0 | 1, kind: FurnitureKind, x: number, y: number, w = 1, h = 1): Furniture => ({ kind, x, y, w, h, level });

export const FURNITURE: Furniture[] = [
  // Ground floor: guest room, dining, kitchen
  f(0, 'cot', 1, 1, 2, 1), f(0, 'almirah', 6, 1, 1, 2),
  f(0, 'table', 14, 3, 4, 2), f(0, 'cupboard', 13, 1, 3, 1),
  f(0, 'rice', 22, 1), f(0, 'stove', 23, 1, 2, 1), f(0, 'fridge', 25, 1), f(0, 'counter', 22, 3, 1, 3), f(0, 'table', 24, 4, 2, 1),
  // Ground floor: hall, with the Christmas tree and crib
  f(0, 'tree', 1, 9), f(0, 'crib', 4, 8, 2, 1), f(0, 'table', 6, 10, 2, 2), f(0, 'clock', 11, 8),
  f(0, 'sofa', 14, 12, 3, 1), f(0, 'table', 14, 10, 2, 1), f(0, 'armchair', 17, 9),
  // Ground floor: store, lobby, work area
  f(0, 'almirah', 1, 14, 1, 2), f(0, 'trunk', 4, 16, 2, 1),
  f(0, 'bench', 9, 14, 2, 1), f(0, 'armchair', 17, 14),
  f(0, 'trunk', 22, 15), f(0, 'cupboard', 25, 14, 2, 1),
  // First floor: Appachan and Ammachi's bedroom
  f(1, 'cot', 2, 1, 2, 1), f(1, 'cot', 7, 1, 2, 1), f(1, 'table', 5, 1), f(1, 'cupboard', 1, 5, 1, 2), f(1, 'trunk', 9, 6, 2, 1),
  // First floor: spare room, nursery
  f(1, 'cot', 16, 1, 2, 1), f(1, 'trunk', 20, 6, 2, 1), f(1, 'cupboard', 21, 2, 1, 2),
  f(1, 'cot', 23, 1, 2, 1), f(1, 'trunk', 25, 5, 2, 1),
  // First floor: hall, uncle's room, balcony, pooja room
  f(1, 'cupboard', 1, 9, 1, 2), f(1, 'table', 4, 11, 3, 1), f(1, 'armchair', 8, 10), f(1, 'clock', 12, 9), f(1, 'bench', 14, 13, 2, 1),
  f(1, 'cot', 1, 15, 2, 1), f(1, 'cupboard', 6, 15, 1, 2),
  f(1, 'swing', 15, 16, 3, 1), f(1, 'armchair', 17, 15),
  f(1, 'pooja', 22, 15), f(1, 'cupboard', 24, 16, 3, 1),
  // Verandah: the raised seats (thinna) at each end, easy chairs, a pot of flowers
  f(0, 'thinna', 2, 18, 2, 2), f(0, 'thinna', 24, 18, 2, 2), f(0, 'easychair', 7, 18), f(0, 'easychair', 18, 18), f(0, 'uruli', 11, 18),
  // Yard: the Christmas tree and the pulkoodu (nativity crib), set out beside the path to the door
  f(0, 'xmastree', 21, 24, 3, 3), f(0, 'pulkoodu', 0, 24, 3, 2),
];

export interface Door { x: number; y: number; level: 0 | 1; wall: 'h' | 'v' } // world cell; wall runs along x ('h') or y ('v')
export const DOORS: Door[] = [];

/** Obstacles in the yard: cells that cannot be walked through. */
export const PALMS: Vec2[] = [{ x: 3, y: 6 }, { x: 40, y: 6 }, { x: 4, y: 19 }, { x: 39, y: 22 }, { x: 12, y: 30 }, { x: 32, y: 30 }, { x: 5, y: 28 }];
export const BANANAS: Vec2[] = [{ x: 6, y: 14 }, { x: 7, y: 26 }, { x: 37, y: 27 }, { x: 40, y: 16 }];
export const PILLARS = [10, 13, 16, 19, 24, 27, 30, 33];
export const TULSI: Vec2 = { x: 14, y: 27 };
export const WELL: Vec2 = { x: 38, y: 10 };

export interface Room { name: string; level: 0 | 1; pos: Vec2 }
export const ROOMS: Room[] = [
  { name: 'Guest room', level: 0, pos: at(0, 4.5, 3.5) }, { name: 'Bathroom', level: 0, pos: at(0, 10, 3.5) },
  { name: 'Dining room', level: 0, pos: at(0, 16.5, 3.5) }, { name: 'Kitchen', level: 0, pos: at(0, 24, 3.5) },
  { name: 'Hall', level: 0, pos: at(0, 9.5, 10.5) }, { name: 'Stair hall', level: 0, pos: at(0, 22.5, 10.5) },
  { name: 'Store room', level: 0, pos: at(0, 3.5, 15) }, { name: 'Lobby', level: 0, pos: at(0, 13.5, 15) },
  { name: 'Work area', level: 0, pos: at(0, 23.5, 15) },
  { name: "Appachan and Ammachi's room", level: 1, pos: at(1, 5.5, 4) }, { name: 'Spare room', level: 1, pos: at(1, 18.5, 4) },
  { name: 'Nursery', level: 1, pos: at(1, 24.5, 4) }, { name: 'Upstairs hall', level: 1, pos: at(1, 10, 11.5) },
  { name: "Cousins' room", level: 1, pos: at(1, 4, 15.5) }, { name: 'Upstairs bathroom', level: 1, pos: at(1, 13, 4) }, { name: 'Balcony', level: 1, pos: at(1, 13, 15.5) },
  { name: 'Pooja room', level: 1, pos: at(1, 23.5, 15.5) },
];

export type Sleeper = 'appachan' | 'ammachi' | 'uncle' | 'aunty';
/** `floor` is where they stand when awake and go back to; `lie` is the middle of the bed they sleep on. */
export const BEDS: Record<Sleeper, { floor: Vec2; lie: Vec2; height: number }> = {
  appachan: { floor: at(1, 2.5, 2.5), lie: at(1, 3, 1.5), height: 0.5 },
  ammachi: { floor: at(1, 7.5, 2.5), lie: at(1, 8, 1.5), height: 0.5 },
  aunty: { floor: at(0, 1.5, 2.5), lie: at(0, 2, 1.5), height: 0.5 },
  uncle: { floor: at(0, 15.5, 11.5), lie: at(0, 15.5, 12.5), height: 0.38 },
};
export const DOG_MAT: Vec2 = at(0, 22.5, 12.5);

type Grid = string[][];
const blank = (c: string): Grid => Array.from({ length: COMPOUND_H }, () => Array<string>(COMPOUND_W).fill(c));

/** Builds both floors and joins them into the rows of the one grid the game uses. */
function build(): string[] {
  const ground = blank(',');
  const first = blank('X');

  const floor = (grid: Grid, level: 0 | 1) => {
    const set = (lx: number, ly: number, c: string) => { grid[HOUSE.y + ly][HOUSE.x + lx] = c; };
    const get = (lx: number, ly: number) => grid[HOUSE.y + ly][HOUSE.x + lx];
    const rect = (lx: number, ly: number, w: number, h: number, c: string) => {
      for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) set(x, y, c);
    };
    const wallH = (ly: number, x1: number, x2: number) => rect(x1, ly, x2 - x1 + 1, 1, '#');
    const wallV = (lx: number, y1: number, y2: number) => rect(lx, y1, 1, y2 - y1 + 1, '#');
    const doors = (cells: [number, number][]) => {
      const found = cells.map(([lx, ly]) => ({ lx, ly, wall: get(lx - 1, ly) === '#' && get(lx + 1, ly) === '#' ? ('h' as const) : ('v' as const) }));
      for (const d of found) {
        set(d.lx, d.ly, '.');
        DOORS.push({ x: HOUSE.x + d.lx, y: HOUSE.y + d.ly, level, wall: d.wall });
      }
    };
    rect(0, 0, HOUSE.w, HOUSE.h, '#');
    rect(1, 1, HOUSE.w - 2, HOUSE.h - 2, '.');
    return { set, rect, wallH, wallV, doors };
  };

  // Ground floor.
  const g = floor(ground, 0);
  g.wallV(8, 1, 6); g.wallV(12, 1, 6); g.wallV(21, 1, 6);
  g.wallH(7, 1, 26);
  g.wallV(19, 8, 12); g.wallV(26, 8, 12);
  g.wallH(13, 1, 26);
  g.wallV(7, 14, 16); g.wallV(20, 14, 16);
  g.rect(20, 9, 6, 2, 's');
  g.doors([[3, 7], [10, 7], [16, 7], [17, 7], [24, 7], [19, 10], [19, 11], [4, 13], [12, 13], [13, 13], [23, 13], [13, 17], [14, 17]]);

  // First floor.
  const u = floor(first, 1);
  u.wallV(11, 1, 7); u.wallV(15, 1, 7); u.wallV(22, 1, 7);
  u.wallH(8, 1, 26);
  u.wallH(14, 1, 26);
  u.wallV(8, 15, 16); u.wallV(20, 15, 16);
  u.rect(20, 9, 5, 2, 'r'); // the stairwell, with a railing
  u.rect(25, 9, 1, 2, 'D'); // top of the stairs
  u.rect(9, 17, 11, 1, 'r'); // the balcony railing
  u.doors([[5, 8], [13, 8], [18, 8], [26, 8], [4, 14], [12, 14], [13, 14], [23, 14]]);

  // Furniture is stamped onto the floor it stands on.
  for (const item of FURNITURE) {
    const grid = item.level ? first : ground;
    for (let y = item.y; y < item.y + item.h; y++) {
      for (let x = item.x; x < item.x + item.w; x++) {
        const cell = grid[HOUSE.y + y][HOUSE.x + x];
        if (cell !== '.' && cell !== 'v' && cell !== ',') throw new Error(`${item.kind} at ${x},${y} on floor ${item.level} overlaps '${cell}'`);
        grid[HOUSE.y + y][HOUSE.x + x] = 'f';
      }
    }
  }

  // The compound: stone wall all round with a gate at the front, a verandah and steps, and the yard.
  for (let x = 0; x < COMPOUND_W; x++) ground[0][x] = ground[COMPOUND_H - 1][x] = 'F';
  for (let y = 0; y < COMPOUND_H; y++) ground[y][0] = ground[y][COMPOUND_W - 1] = 'F';
  for (let x = GATE.x; x < GATE.x + GATE.w; x++) ground[GATE.y][x] = 'G';
  for (let y = 22; y <= 24; y++) for (let x = 10; x <= 33; x++) ground[y][x] = 'v';
  for (let x = 20; x <= 23; x++) ground[25][x] = 'v';
  for (const x of PILLARS) ground[24][x] = 'P';
  for (const p of [...PALMS, ...BANANAS]) ground[p.y][p.x] = 'T';
  ground[TULSI.y][TULSI.x] = 'T';
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) ground[WELL.y + dy][WELL.x + dx] = 'T';

  return ground.map((row, y) => `${row.join('')}${'#'.repeat(OFFSET - COMPOUND_W)}${first[y].join('')}`);
}

export const MAP = build();
