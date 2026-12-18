// The tharavadu: a two-floor Kerala house with a red-tile hip roof, a verandah with wooden pillars,
// shuttered windows, and the compound around it. Built from the layout data so the 3D house always
// matches the grid the game plays on. Grid (x, y) maps to world (x, 0, -y); the first floor is FLOOR_H up.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Mesh as BabylonMesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { rng } from '../../sim/game';
import { cellAt } from '../../sim/grid';
import {
  BANANAS, COMPOUND_H, COMPOUND_W, DOORS, FLOOR_H, FURNITURE, type Furniture, GATE, HOUSE, MAP, OFFSET, PALMS, PILLARS,
  STAIRS, TULSI, WALL_H, WELL,
} from '../../sim/layout';
import { TIN_SPOTS } from '../../sim/spots';
import { type Chunk, type Kit, mergeChunks } from './kit';

const DOOR_H = 2.1;
const ROOF_BASE = FLOOR_H + WALL_H - 0.1;

export function buildHouse(kit: Kit) {
  const { box, cyl, ball, paint, painted, scene } = kit;
  const random = rng(25);
  const before = new Set(scene.meshes);
  const flat = new Set<unknown>(); // materials that only receive shadows (floors, ground)

  const speckle = (color: string, count: number, radius: number, alpha = 0.25) => (c: CanvasRenderingContext2D, size: number) => {
    c.fillStyle = color;
    for (let i = 0; i < count; i++) {
      c.globalAlpha = random() * alpha;
      c.beginPath();
      c.arc(random() * size, random() * size, random() * radius, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  };
  const tiles = (line: string, n: number) => (c: CanvasRenderingContext2D, size: number) => {
    speckle('#000000', 400, 5)(c, size);
    c.fillStyle = line;
    for (let i = 0; i <= n; i++) {
      c.fillRect((i * size) / n - 1, 0, 3, size);
      c.fillRect(0, (i * size) / n - 1, size, 3);
    }
  };
  const planks = (c: CanvasRenderingContext2D, size: number) => {
    speckle('#1a0d06', 300, 6)(c, size);
    c.fillStyle = '#2a170c';
    for (let i = 0; i < 8; i++) c.fillRect(0, (i * size) / 8, size, 3);
    for (let i = 0; i < 8; i++) c.fillRect(((i * 97) % size), (i * size) / 8, 3, size / 8);
  };
  const roofTiles = (c: CanvasRenderingContext2D, size: number) => {
    const rows = 8;
    for (let r = 0; r < rows; r++) {
      for (let k = -1; k < 8; k++) {
        const x = (k + (r % 2) * 0.5) * (size / 8);
        c.fillStyle = ['#a8432a', '#9a3a24', '#b44d30', '#8e341f'][Math.floor(random() * 4)];
        c.fillRect(x + 1, (r * size) / rows + 1, size / 8 - 2, size / rows - 2);
        c.fillStyle = 'rgba(0,0,0,0.35)';
        c.fillRect(x, (r * size) / rows + size / rows - 4, size / 8, 4);
      }
    }
  };

  const oxide = painted('oxide', '#8e3527', speckle('#3c0f0a', 900, 9), 4, 3);
  const tile = painted('tile', '#c9b99a', tiles('#8d7f68', 4), 4, 3);
  const plaster = painted('plaster', '#e3d3ac', speckle('#8a7650', 700, 7));
  const plankFloor = painted('slabwood', '#5a3a22', planks, 6, 1);
  const grass = painted('grass', '#1c3a22', speckle('#0c1d10', 1400, 10, 0.5), 22, 16);
  const sand = painted('sand', '#8a7656', speckle('#4a3a22', 600, 8), 1, 4);
  const stone = painted('stone', '#7b776c', tiles('#4c4a43', 3), 1, 1);
  const roofMaterial = painted('roof', '#a8432a', roofTiles, 1, 1);
  roofMaterial.backFaceCulling = false;
  roofMaterial.twoSidedLighting = true;
  for (const m of [oxide, tile, grass, sand]) flat.add(m);
  const wood = paint('#6e4424', 0, 0.15);
  const darkWood = paint('#43281a', 0, 0.15);
  const steel = paint('#8d9aa6', 0, 0.5);
  const white = paint('#ece7da');
  const red = paint('#b8262f');
  const gold = paint('#e8b04b', 0.35);
  const brass = paint('#c89a3c', 0.15, 0.6);
  const skirting = paint('#6e2218');

  const wx = (lx: number) => HOUSE.x + lx;
  const wz = (ly: number) => -(HOUSE.y + ly);

  // ----- Ground, paths and floors -----
  const slab = (w: number, d: number, x: number, z: number, y: number, m = oxide) => box(m, w, 0.04, d, x, y - 0.02, z);
  slab(COMPOUND_W + 70, COMPOUND_H + 70, COMPOUND_W / 2, -COMPOUND_H / 2, -0.04, grass);
  slab(3.2, 9, GATE.x + GATE.w / 2, -29, -0.02, sand);
  slab(3.2, 6, GATE.x + GATE.w / 2, -24, -0.02, sand);
  slab(HOUSE.w - 2, HOUSE.h - 2, wx(HOUSE.w / 2), wz(HOUSE.h / 2), 0);
  slab(5, 6, wx(24), wz(3.5), 0.004, tile); // kitchen
  slab(3, 6, wx(10), wz(3.5), 0.004, tile); // bathroom
  slab(25, 3, 22 + 0.5, -23.5, 0.002, oxide); // verandah floor
  // A woven mat in the hall and a rug by the tree.
  slab(3, 2, wx(9.5), wz(10.5), 0.02, painted('mat', '#b69a52', tiles('#7d6428', 16)));
  slab(2.4, 1.8, wx(4), wz(10), 0.022, paint('#2c5c6e'));

  // ----- Walls: runs of cells, with a skirting and a wooden cap -----
  const level = (l: 0 | 1) => l * FLOOR_H;
  for (const l of [0, 1] as const) {
    const base = l * OFFSET;
    for (let y = HOUSE.y; y < HOUSE.y + HOUSE.h; y++) {
      let x = HOUSE.x;
      while (x < HOUSE.x + HOUSE.w) {
        if (MAP[y][base + x] !== '#') { x++; continue; }
        let run = 1;
        while (x + run < HOUSE.x + HOUSE.w && MAP[y][base + x + run] === '#') run++;
        const cx = x + run / 2;
        box(plaster, run, WALL_H, 1, cx, level(l) + WALL_H / 2, -(y + 0.5));
        box(skirting, run + 0.02, 0.14, 1.02, cx, level(l) + 0.07, -(y + 0.5));
        box(wood, run + 0.02, 0.1, 1.02, cx, level(l) + WALL_H - 0.05, -(y + 0.5));
        x += run;
      }
    }
  }

  // ----- Doorways: lintel and wooden frame -----
  for (const d of DOORS) {
    const cx = d.x + 0.5;
    const cz = -(d.y + 0.5);
    const y0 = level(d.level);
    const along = d.wall === 'h';
    box(plaster, 1, WALL_H - DOOR_H, 1, cx, y0 + (WALL_H + DOOR_H) / 2, cz);
    box(darkWood, along ? 1.02 : 1.08, 0.1, along ? 1.08 : 1.02, cx, y0 + DOOR_H, cz);
    for (const o of [-0.47, 0.47]) box(darkWood, along ? 0.08 : 1.08, DOOR_H, along ? 1.08 : 0.08, cx + (along ? o : 0), y0 + DOOR_H / 2, cz + (along ? 0 : o));
  }
  // The great double front door, thrown open, and the carved lintel above it.
  {
    const cz = wz(17.5);
    for (const side of [-1, 1]) {
      // Each leaf is swung back flat against the outside of the wall.
      box(darkWood, 0.95, 2.1, 0.07, wx(14) + side * 1.5, 1.05, cz - 0.55);
      for (const h of [0.5, 1.2, 1.8]) box(brass, 0.1, 0.1, 0.06, wx(14) + side * 1.5, h, cz - 0.6);
    }
    box(wood, 2.4, 0.18, 1.1, wx(14), DOOR_H + 0.1, cz);
    box(gold, 2.0, 0.05, 0.05, wx(14), DOOR_H + 0.22, cz - 0.55);
  }

  // ----- Windows with wooden shutters on the outer walls -----
  const paneDim = paint('#3b4a6e', 0.45);
  const paneWarm = paint('#ffb561', 0.9);
  const shutter = paint('#34503f');
  const windowAt = (l: 0 | 1, lx: number, ly: number, side: 'n' | 's' | 'w' | 'e', warm: boolean) => {
    const x = wx(lx) + 0.5;
    const z = wz(ly) - 0.5;
    const out = { n: [0, 0.51], s: [0, -0.51], w: [-0.51, 0], e: [0.51, 0] }[side];
    const px = x + out[0];
    const pz = z + out[1];
    const y = level(l) + 1.55;
    const flatSide = side === 'n' || side === 's';
    box(warm ? paneWarm : paneDim, flatSide ? 0.8 : 0.03, 1.1, flatSide ? 0.03 : 0.8, px, y, pz);
    box(darkWood, flatSide ? 0.98 : 0.07, 1.28, flatSide ? 0.07 : 0.98, px, y, pz);
    for (const o of [-0.2, 0.2]) box(darkWood, flatSide ? 0.03 : 0.05, 1.1, flatSide ? 0.05 : 0.03, px + (flatSide ? o : 0), y, pz + (flatSide ? 0 : o));
    for (const o of [-1, 1]) {
      const leaf = box(shutter, flatSide ? 0.5 : 0.04, 1.2, flatSide ? 0.04 : 0.5, px + (flatSide ? o * 0.7 : out[0] * 0.5), y, pz + (flatSide ? out[1] * 0.5 : o * 0.7));
      leaf.rotation.y = (flatSide ? o : -o) * (side === 'n' || side === 'e' ? -0.55 : 0.55);
    }
  };
  const windowPlan: [0 | 1, 'n' | 's' | 'w' | 'e', number[]][] = [
    [0, 'n', [4, 9, 18, 24]], [0, 's', [3, 6, 9, 18, 21, 24]], [0, 'w', [4, 10, 15]], [0, 'e', [4, 10, 15]],
    [1, 'n', [4, 8, 13, 18, 24]], [1, 's', [3, 5, 23, 25]], [1, 'w', [4, 10, 15]], [1, 'e', [4, 10, 15]],
  ];
  let counter = 0;
  for (const [l, side, spots] of windowPlan) {
    for (const s of spots) {
      const [lx, ly] = side === 'n' ? [s, 0] : side === 's' ? [s, HOUSE.h - 1] : side === 'w' ? [0, s] : [HOUSE.w - 1, s];
      if (MAP[HOUSE.y + ly][l * OFFSET + HOUSE.x + lx] !== '#') continue;
      windowAt(l, lx, ly, side, counter++ % 4 === 1);
    }
  }

  // ----- Furniture -----
  const furnish = (it: Furniture) => {
    const cx = wx(it.x + it.w / 2);
    const cz = wz(it.y + it.h / 2);
    const y0 = level(it.level);
    const w = it.w;
    const d = it.h;
    const n = (it.x * 7 + it.y * 3) % 4;
    switch (it.kind) {
      case 'cot': {
        const cloth = ['#3f7fa8', '#7a9a4a', '#a8527a', '#8b6a3a'][n];
        for (const dx of [-0.9, 0.9]) for (const dz of [-0.38, 0.38]) box(darkWood, 0.1, 0.45, 0.1, cx + dx, y0 + 0.22, cz + dz);
        box(wood, 1.96, 0.1, 0.92, cx, y0 + 0.38, cz);
        box(white, 1.86, 0.08, 0.84, cx, y0 + 0.46, cz);
        box(white, 0.36, 0.1, 0.6, cx - 0.72, y0 + 0.53, cz);
        box(paint(cloth), 0.8, 0.04, 0.86, cx + 0.45, y0 + 0.515, cz);
        box(wood, 0.08, 0.5, 0.92, cx - 0.96, y0 + 0.55, cz);
        break;
      }
      case 'sofa': {
        const sofa = paint('#4f6b45');
        box(sofa, w - 0.1, 0.36, 0.85, cx, y0 + 0.2, cz);
        box(sofa, w - 0.1, 0.5, 0.2, cx, y0 + 0.55, cz - 0.33);
        for (const s of [-1, 1]) box(wood, 0.14, 0.55, 0.9, cx + s * (w / 2 - 0.1), y0 + 0.3, cz);
        break;
      }
      case 'table': {
        const top = it.y === 3 && it.x === 14;
        box(wood, w - 0.1, 0.08, d - 0.1, cx, y0 + 0.62, cz);
        if (top) box(red, w - 1, 0.02, d - 0.6, cx, y0 + 0.67, cz);
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(darkWood, 0.1, 0.58, 0.1, cx + dx * (w / 2 - 0.15), y0 + 0.29, cz + dz * (d / 2 - 0.15));
        if (top) for (let i = 0; i < 3; i++) cyl(white, 0.26, 0.03, cx - 1 + i, y0 + 0.69, cz + (i % 2 ? 0.3 : -0.3));
        else cyl(gold, 0.12, 0.3, cx, y0 + 0.8, cz);
        break;
      }
      case 'cupboard': {
        box(darkWood, w - 0.06, 1.5, d - 0.08, cx, y0 + 0.75, cz);
        for (let i = 1; i < w; i++) box(wood, 0.03, 1.4, 0.02, wx(it.x + i), y0 + 0.75, cz + d / 2 - 0.03);
        for (let i = 0; i < w; i++) box(brass, 0.06, 0.06, 0.04, wx(it.x + i + 0.5), y0 + 0.8, cz + d / 2 - 0.03);
        break;
      }
      case 'almirah': {
        box(steel, w - 0.1, 2, d - 0.1, cx, y0 + 1, cz);
        box(darkWood, 0.02, 1.8, 0.03, cx, y0 + 1, cz + d / 2 - 0.04);
        for (const dz of [-0.12, 0.12]) box(gold, 0.05, 0.18, 0.05, cx + dz, y0 + 1, cz + d / 2 - 0.03);
        break;
      }
      case 'rice': cyl(steel, 0.8, 0.7, cx, y0 + 0.35, cz); break;
      case 'stove': {
        box(paint('#7a2b20'), w - 0.1, 0.6, 0.85, cx, y0 + 0.3, cz);
        cyl(paint('#3b302a'), 0.45, 0.3, cx - 0.4, y0 + 0.75, cz, undefined, 0.55);
        ball(paint('#ff7a2b', 1), 0.14, cx - 0.4, y0 + 0.25, cz + 0.43);
        for (let i = 0; i < 4; i++) cyl(steel, 0.18, 0.18, cx + 0.3 + (i % 2) * 0.3, y0 + 0.69, cz + (i < 2 ? -0.1 : 0.15));
        break;
      }
      case 'fridge': box(white, 0.8, 1.8, 0.75, cx, y0 + 0.9, cz); box(steel, 0.04, 0.5, 0.05, cx + 0.3, y0 + 1.2, cz + 0.4); break;
      case 'counter': box(wood, w - 0.1, 0.9, d - 0.1, cx, y0 + 0.45, cz); box(darkWood, w - 0.05, 0.05, d - 0.05, cx, y0 + 0.92, cz); break;
      case 'bench': {
        box(wood, w - 0.1, 0.07, 0.5, cx, y0 + 0.45, cz);
        for (const s of [-1, 1]) box(darkWood, 0.08, 0.45, 0.45, cx + s * (w / 2 - 0.2), y0 + 0.22, cz);
        box(wood, w - 0.1, 0.3, 0.05, cx, y0 + 0.75, cz - 0.22);
        break;
      }
      case 'trunk': {
        box(darkWood, w - 0.1, 0.55, d - 0.15, cx, y0 + 0.28, cz);
        for (const s of [-0.35, 0.35]) box(brass, 0.06, 0.58, d - 0.12, cx + s * (w - 1), y0 + 0.28, cz);
        break;
      }
      case 'tree': {
        const g = paint('#1f6b3a');
        cyl(darkWood, 0.2, 0.3, cx, y0 + 0.15, cz);
        for (const [dia, h] of [[1.2, 0.7], [0.95, 1.2], [0.7, 1.7]]) cyl(g, dia, 0.7, cx, y0 + h, cz, undefined, 0);
        for (let i = 0; i < 22; i++) {
          const h = 0.5 + random() * 1.5;
          const r = 0.55 * (1 - (h - 0.3) / 1.9);
          const a = random() * 6.28;
          ball(paint(['#ff5a5a', '#ffd24a', '#5ab4ff', '#ffffff'][i % 4], 0.9), 0.09, cx + Math.cos(a) * r, y0 + h, cz + Math.sin(a) * r);
        }
        ball(paint('#fff3a0', 1), 0.24, cx, y0 + 2.1, cz);
        break;
      }
      case 'pooja': {
        // A nilavilakku: the brass lamp that burns all night.
        cyl(brass, 0.4, 0.06, cx, y0 + 0.03, cz);
        cyl(brass, 0.1, 0.9, cx, y0 + 0.5, cz);
        for (let i = 0; i < 3; i++) { cyl(brass, 0.4 - i * 0.08, 0.05, cx, y0 + 0.9 + i * 0.08, cz); }
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ball(paint('#ffd36a', 1), 0.06, cx + Math.cos(a) * 0.2, y0 + 1.1, cz + Math.sin(a) * 0.2);
        }
        box(paint('#a02530'), 0.8, 0.02, 0.8, cx, y0 + 0.01, cz);
        break;
      }
      case 'swing': {
        // The oonjal: a wooden swing seat on chains from the balcony beam.
        box(wood, w - 0.3, 0.07, 0.6, cx, y0 + 0.5, cz);
        box(darkWood, w - 0.3, 0.5, 0.05, cx, y0 + 0.8, cz - 0.28);
        for (const s of [-1, 1]) cyl(steel, 0.03, 2.4, cx + s * (w / 2 - 0.2), y0 + 1.7, cz);
        break;
      }
      case 'clock': {
        box(darkWood, 0.5, 2.1, 0.4, cx, y0 + 1.05, cz);
        cyl(paint('#f1e6c8', 0.25), 0.34, 0.04, cx, y0 + 1.7, cz + 0.2).rotation.x = Math.PI / 2;
        cyl(brass, 0.12, 0.5, cx, y0 + 0.85, cz + 0.2);
        break;
      }
      case 'armchair': {
        box(wood, 0.7, 0.07, 0.7, cx, y0 + 0.45, cz);
        box(wood, 0.7, 0.55, 0.07, cx - 0.31, y0 + 0.75, cz).rotation.z = 0.12;
        for (const s of [-1, 1]) box(darkWood, 0.65, 0.05, 0.07, cx, y0 + 0.65, cz + s * 0.33);
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(darkWood, 0.06, 0.45, 0.06, cx + dx * 0.3, y0 + 0.22, cz + dz * 0.3);
        break;
      }
      case 'crib': {
        const straw = paint('#c9a354');
        box(straw, 1.5, 0.05, 0.8, cx, y0 + 0.03, cz);
        box(straw, 1.7, 0.1, 0.6, cx, y0 + 0.55, cz - 0.1);
        for (const [dx, c] of [[-0.3, '#3d5fa8'], [0.3, '#a83d3d']] as const) {
          cyl(paint(c), 0.18, 0.26, cx + dx, y0 + 0.19, cz, undefined, 0.07);
          ball(paint('#e0b08a'), 0.12, cx + dx, y0 + 0.4, cz);
        }
        ball(paint('#ffe08a', 1), 0.08, cx, y0 + 0.14, cz + 0.12);
        break;
      }
    }
  };
  for (const it of FURNITURE) furnish(it);
  // The shelf above Appachan's cot, where a tin of plum cake might sit.
  for (const spot of TIN_SPOTS.filter((s) => s.id === 'shelf-appachan')) {
    box(darkWood, 0.7, 0.05, 0.4, spot.pos.x - OFFSET, FLOOR_H + 1.52, -spot.pos.y);
    for (const dx of [-0.3, 0.3]) box(darkWood, 0.04, 0.2, 0.3, spot.pos.x - OFFSET + dx, FLOOR_H + 1.4, -spot.pos.y);
  }

  // ----- Pictures and fairy lights on the hall walls -----
  for (const [lx, c] of [[3, '#3d5fa8'], [9.5, '#a8763d'], [15.5, '#4f7a4a']] as const) {
    box(gold, 0.8, 0.6, 0.04, wx(lx), 1.6, wz(8.52));
    box(paint(c, 0.2), 0.68, 0.48, 0.02, wx(lx), 1.6, wz(8.54));
  }
  const bulbs = ['#ff5a5a', '#ffd24a', '#5ab4ff', '#6dff8a'].map((c) => paint(c, 1));
  for (let x = 1.25, i = 0; x < HOUSE.w - 1; x += 0.5, i++) {
    for (const [ly, side] of [[8.54, 1], [13.54, 1]] as const) {
      if (MAP[HOUSE.y + Math.floor(ly)][wx(Math.floor(x))] === '#') ball(bulbs[i % 4], 0.07, wx(x), 2.5 - (i % 2) * 0.08, wz(ly + (side - 1)));
    }
  }

  // ----- The stairs, the first-floor slab and its stairwell -----
  const steps = 24;
  const rise = FLOOR_H / steps;
  const run = STAIRS.length / steps;
  for (let i = 0; i < steps; i++) {
    const top = (i + 1) * rise;
    box(wood, run + 0.004, top, STAIRS.width, STAIRS.x + (i + 0.5) * run, top / 2, -(STAIRS.y + STAIRS.width / 2));
  }
  for (const side of [-0.05, STAIRS.width + 0.05]) {
    const rail = box(darkWood, Math.hypot(STAIRS.length, FLOOR_H), 0.06, 0.06, STAIRS.x + STAIRS.length / 2, FLOOR_H / 2 + 0.95, -(STAIRS.y + side));
    rail.rotation.z = Math.atan2(FLOOR_H, STAIRS.length);
    for (let i = 0; i <= 6; i++) box(darkWood, 0.05, 0.95, 0.05, STAIRS.x + (i * STAIRS.length) / 6, (i * FLOOR_H) / 6 + 0.47, -(STAIRS.y + side));
  }
  const slabY = FLOOR_H - 0.1;
  const hole = { x0: STAIRS.x, x1: STAIRS.x + STAIRS.length, y0: STAIRS.y, y1: STAIRS.y + STAIRS.width };
  const house = { x0: HOUSE.x, x1: HOUSE.x + HOUSE.w, y0: HOUSE.y, y1: HOUSE.y + HOUSE.h };
  const part = (x0: number, x1: number, y0: number, y1: number) =>
    box(plankFloor, x1 - x0, 0.2, y1 - y0, (x0 + x1) / 2, slabY, -(y0 + y1) / 2);
  part(house.x0, house.x1, house.y0, hole.y0);
  part(house.x0, house.x1, hole.y1, house.y1);
  part(house.x0, hole.x0, hole.y0, hole.y1);
  part(hole.x1, house.x1, hole.y0, hole.y1);
  // Plank ceiling under the roof.
  box(plankFloor, HOUSE.w, 0.12, HOUSE.h, wx(HOUSE.w / 2), FLOOR_H + WALL_H + 0.06, wz(HOUSE.h / 2));

  // Railings: round the stairwell and along the balcony.
  for (let y = 0; y < MAP.length; y++) {
    for (let x = OFFSET; x < OFFSET + COMPOUND_W; x++) {
      if (MAP[y][x] !== 'r') continue;
      const gx = x - OFFSET + 0.5;
      const gz = -(y + 0.5);
      const balcony = y === HOUSE.y + HOUSE.h - 1;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const nb = MAP[y + dy]?.[x + dx];
        if (balcony ? nb !== 'X' : nb !== '.' && nb !== 'D') continue;
        const along = dx === 0;
        const px = gx + dx * 0.46;
        const pz = gz - dy * 0.46;
        box(darkWood, along ? 1 : 0.07, 0.07, along ? 0.07 : 1, px, FLOOR_H + 0.95, pz);
        box(darkWood, along ? 1 : 0.05, 0.05, along ? 0.05 : 1, px, FLOOR_H + 0.35, pz);
        for (const o of [-0.4, -0.2, 0, 0.2, 0.4]) cyl(darkWood, 0.05, 0.95, px + (along ? o : 0), FLOOR_H + 0.47, pz + (along ? 0 : o));
        box(darkWood, 0.1, 1, 0.1, px + (along ? 0.5 : 0), FLOOR_H + 0.5, pz + (along ? 0 : 0.5));
      }
    }
  }

  // ----- The roofs -----
  const roofData = new VertexData();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const facet = (points: [number, number, number][]) => {
    const [p0, p1] = points;
    const t = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const tl = Math.hypot(...t);
    const tn = t.map((v) => v / tl);
    const q = points[points.length - 1];
    const ext = [q[0] - p0[0], q[1] - p0[1], q[2] - p0[2]];
    const along = tn[0] * ext[0] + tn[1] * ext[1] + tn[2] * ext[2];
    const up = ext.map((v, i) => v - tn[i] * along);
    const upl = Math.hypot(...up) || 1;
    const first = positions.length / 3;
    for (const p of points) {
      const e = [p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]];
      positions.push(...p);
      uvs.push((e[0] * tn[0] + e[1] * tn[1] + e[2] * tn[2]) / 2.2, (e[0] * up[0] + e[1] * up[1] + e[2] * up[2]) / upl / 2.2);
    }
    for (let i = 1; i < points.length - 1; i++) indices.push(first, first + i, first + i + 1);
  };
  const x0 = HOUSE.x - 0.9;
  const x1 = HOUSE.x + HOUSE.w + 0.9;
  const zN = -(HOUSE.y - 0.9);
  const zS = -(HOUSE.y + HOUSE.h + 0.9);
  const zM = (zN + zS) / 2;
  const inset = (zN - zS) / 2;
  const hr = ROOF_BASE + 3.7;
  facet([[x0, ROOF_BASE, zS], [x1, ROOF_BASE, zS], [x1 - inset, hr, zM], [x0 + inset, hr, zM]]);
  facet([[x1, ROOF_BASE, zN], [x0, ROOF_BASE, zN], [x0 + inset, hr, zM], [x1 - inset, hr, zM]]);
  facet([[x0, ROOF_BASE, zN], [x0, ROOF_BASE, zS], [x0 + inset, hr, zM]]);
  facet([[x1, ROOF_BASE, zS], [x1, ROOF_BASE, zN], [x1 - inset, hr, zM]]);
  // The lean-to roof over the verandah.
  const vx0 = 9.2;
  const vx1 = 34.8;
  facet([[vx0, 3.15, -21.9], [vx1, 3.15, -21.9], [vx1, 2.55, -25.5], [vx0, 2.55, -25.5]]);
  roofData.positions = positions;
  roofData.indices = indices;
  roofData.uvs = uvs;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  roofData.normals = normals;
  const roof = new BabylonMesh('roof', scene);
  roofData.applyToMesh(roof);
  roof.material = roofMaterial;
  // Ridge and eave boards.
  box(darkWood, inset * 0 + (x1 - inset) - (x0 + inset) + 0.6, 0.18, 0.5, wx(HOUSE.w / 2), hr + 0.05, zM);
  box(darkWood, x1 - x0, 0.18, 0.18, wx(HOUSE.w / 2), ROOF_BASE, zS);
  box(darkWood, x1 - x0, 0.18, 0.18, wx(HOUSE.w / 2), ROOF_BASE, zN);
  box(darkWood, vx1 - vx0, 0.12, 0.12, (vx0 + vx1) / 2, 2.55, -25.5);

  // ----- The verandah: carved wooden pillars, a hanging star and fairy lights -----
  for (const px of PILLARS) {
    const cx = px + 0.5;
    box(stone, 0.5, 0.35, 0.5, cx, 0.17, -24.5);
    cyl(wood, 0.28, 2.15, cx, 1.42, -24.5);
    cyl(darkWood, 0.34, 0.1, cx, 0.62, -24.5);
    box(darkWood, 0.5, 0.14, 0.5, cx, 2.5, -24.5);
    for (const s of [-1, 1]) box(darkWood, 0.4, 0.1, 0.06, cx + s * 0.32, 2.35, -24.5).rotation.z = s * 0.7;
  }
  box(darkWood, 25.6, 0.12, 0.2, 22, 2.5, -24.5);
  for (let x = 9.6, i = 0; x < 34.5; x += 0.45, i++) {
    ball(bulbs[i % 4], 0.07, x, 2.32 - Math.sin(((x % 3) / 3) * Math.PI) * 0.18, -24.6);
  }
  const star = paint('#ffb347', 1.1);
  ball(star, 0.34, 21.5, 2.0, -24.6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    cyl(star, 0.16, 0.5, 21.5 + Math.cos(a) * 0.33, 2.0 + Math.sin(a) * 0.33, -24.6, undefined, 0).rotation.z = a - Math.PI / 2;
  }
  cyl(darkWood, 0.02, 0.5, 21.5, 2.3, -24.6);
  // A second star on the balcony.
  ball(star, 0.3, wx(14), FLOOR_H + 2.1, -(HOUSE.y + HOUSE.h + 0.2));
  // Verandah bench and a pot of marigolds.
  box(wood, 2.2, 0.08, 0.5, 14, 0.45, -22.4);
  box(darkWood, 2.2, 0.5, 0.06, 14, 0.75, -22.15);
  for (const x of [13.2, 14.8]) box(darkWood, 0.08, 0.45, 0.45, x, 0.22, -22.4);

  // ----- The compound: wall, gate, tulsi, well, palms and bananas -----
  for (let y = 0; y < COMPOUND_H; y++) {
    let x = 0;
    while (x < COMPOUND_W) {
      if (cellAt(x, y) !== 'F') { x++; continue; }
      let r = 1;
      while (x + r < COMPOUND_W && cellAt(x + r, y) === 'F') r++;
      box(stone, r, 1.7, 1, x + r / 2, 0.85, -(y + 0.5));
      box(darkWood, r + 0.02, 0.12, 1.1, x + r / 2, 1.76, -(y + 0.5));
      x += r;
    }
  }
  const gateZ = -(GATE.y + 0.5);
  for (const gx of [GATE.x - 0.4, GATE.x + GATE.w + 0.4]) {
    box(stone, 0.9, 2.4, 0.9, gx, 1.2, gateZ);
    box(darkWood, 1.05, 0.14, 1.05, gx, 2.45, gateZ);
    ball(paint('#ffd36a', 1), 0.16, gx, 2.65, gateZ);
  }
  for (const s of [-1, 1]) {
    const leaf = box(darkWood, 0.1, 1.7, 1.9, GATE.x + GATE.w / 2 + s * (GATE.w / 2 - 0.05), 0.95, gateZ + 0.95);
    leaf.rotation.y = s * 0.0;
  }
  box(brass, GATE.w + 1.8, 0.1, 0.1, GATE.x + GATE.w / 2, 2.3, gateZ);

  // Tulsi thara: the raised pedestal with a holy basil plant.
  box(stone, 0.9, 0.6, 0.9, TULSI.x + 0.5, 0.3, -(TULSI.y + 0.5));
  box(stone, 1.05, 0.08, 1.05, TULSI.x + 0.5, 0.64, -(TULSI.y + 0.5));
  cyl(paint('#2f6b2a'), 0.5, 0.5, TULSI.x + 0.5, 0.95, -(TULSI.y + 0.5), undefined, 0.2);
  ball(paint('#ffd36a', 1), 0.07, TULSI.x + 0.5, 0.7, -(TULSI.y + 0.2));

  // The well (kinar) with a pulley frame.
  cyl(stone, 1.9, 0.7, WELL.x + 1, 0.35, -(WELL.y + 1));
  cyl(paint('#0a1420', 0.1), 1.4, 0.04, WELL.x + 1, 0.68, -(WELL.y + 1));
  for (const s of [-1, 1]) box(darkWood, 0.1, 1.9, 0.1, WELL.x + 1 + s * 0.85, 1.3, -(WELL.y + 1));
  box(darkWood, 2, 0.1, 0.1, WELL.x + 1, 2.2, -(WELL.y + 1));
  cyl(steel, 0.25, 0.1, WELL.x + 1, 2.1, -(WELL.y + 1)).rotation.x = Math.PI / 2;
  cyl(paint('#6a4a2a'), 0.3, 0.3, WELL.x + 1, 1.2, -(WELL.y + 1));

  const trunk = paint('#5a4630');
  const leaf = paint('#1d4d2e');
  const palm = (x: number, y: number) => {
    const h = 5 + random() * 1.5;
    for (let i = 0; i < 8; i++) cyl(trunk, 0.4 - i * 0.025, h / 8, x + 0.5 + i * i * 0.012, (i + 0.5) * (h / 8), -(y + 0.5));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const frond = box(leaf, 2.8, 0.05, 0.5, x + 0.5 + 0.8 + Math.cos(a) * 1.2, h - 0.2, -(y + 0.5) + Math.sin(a) * 1.2);
      frond.rotation.set(0, -a, -0.35);
    }
    for (let i = 0; i < 3; i++) ball(paint('#7a5a20'), 0.28, x + 0.5 + 0.9 + i * 0.12, h - 0.4, -(y + 0.5) + (i - 1) * 0.2);
  };
  for (const p of PALMS) palm(p.x, p.y);
  // Distant palms beyond the wall, only for atmosphere.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + random() * 0.3;
    palm(Math.round(22 + Math.cos(a) * (30 + random() * 6)), Math.round(17 + Math.sin(a) * (24 + random() * 5)));
  }
  const bananaLeaf = paint('#2f7a38');
  for (const b of BANANAS) {
    cyl(paint('#6a8a40'), 0.2, 1.8, b.x + 0.5, 0.9, -(b.y + 0.5), undefined, 0.15);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      box(bananaLeaf, 1.6, 0.03, 0.5, b.x + 0.5 + Math.cos(a) * 0.7, 1.75, -(b.y + 0.5) + Math.sin(a) * 0.7).rotation.set(0, -a, -0.6);
    }
  }

  // ----- Join it all into chunks -----
  const loose = scene.meshes.filter((m) => !before.has(m) && m.name !== 'roof') as Mesh[];
  const chunks: Chunk[] = mergeChunks([...loose, roof], FLOOR_H, flat);
  for (const chunk of chunks) {
    chunk.mesh.receiveShadows = true;
    chunk.mesh.freezeWorldMatrix();
  }
  return chunks;
}
