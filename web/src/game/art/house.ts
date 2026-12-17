// The Mallu house: walls, red oxide floor, furniture, festive dressing and the yard.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { rng } from '../../sim/game';
import { HEIGHT, HOUSE_MAP, WIDTH, isWall } from '../../sim/grid';
import { DOORWAYS, LINTEL_HEIGHT, WALL_HEIGHT } from '../follow';
import { type Kit, mergeByMaterial } from './kit';

export function buildHouse(kit: Kit) {
  const { box, cyl, ball, paint, painted, scene } = kit;
  const random = rng(25);
  const before = new Set(scene.meshes);

  const speckle = (color: string, count: number, radius: number) => (c: CanvasRenderingContext2D, size: number) => {
    c.fillStyle = color;
    for (let i = 0; i < count; i++) {
      c.globalAlpha = random() * 0.25;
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

  const oxide = painted('oxide', '#8e3527', speckle('#3c0f0a', 900, 9), 4, 3);
  const kitchenTile = painted('tile', '#c9b99a', tiles('#8d7f68', 4), 4, 3);
  const plaster = painted('plaster', '#e7d9b8', speckle('#8a7650', 700, 7));
  const wood = paint('#6e4424', 0, 0.15);
  const darkWood = paint('#43281a', 0, 0.15);
  const steel = paint('#8d9aa6', 0, 0.5);
  const white = paint('#ece7da');
  const red = paint('#b8262f');
  const gold = paint('#e8b04b', 0.35);

  const floor = (w: number, d: number, x: number, y: number, m = oxide, h = 0) => box(m, w, 0.02, d, x + w / 2, h - 0.01, -(y + d / 2));
  floor(WIDTH, HEIGHT, 0, 0);
  floor(7, 4, 8, 11, kitchenTile, 0.004);
  // A woven mat in the hall and a rug by the tree.
  floor(3, 2, 4, 6.5, painted('mat', '#b69a52', tiles('#7d6428', 16)), 0.01);
  floor(2.4, 1.8, 19, 7, paint('#2c5c6e'), 0.012);

  // Walls with a dark wooden cap; windows on the outside walls.
  const glass = paint('#35558a', 0.6);
  HOUSE_MAP.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell !== '#') return;
      const z = -(y + 0.5);
      box(plaster, 1, WALL_HEIGHT, 1, x + 0.5, WALL_HEIGHT / 2, z);
      box(paint('#9a6a45'), 1.02, 0.08, 1.02, x + 0.5, WALL_HEIGHT, z);
      box(paint('#7a2b20'), 1.01, 0.14, 1.01, x + 0.5, 0.07, z);
      const outer = x === 0 || y === 0 || x === WIDTH - 1 || y === HEIGHT - 1;
      if (!outer || (x + y) % 4 !== 2) return;
      const [dx, dz] = y === 0 ? [0, -0.51] : y === HEIGHT - 1 ? [0, 0.51] : x === 0 ? [0.51, 0] : [-0.51, 0];
      const flat = dx === 0;
      const px = x + 0.5 + dx;
      const pz = z + dz;
      box(glass, flat ? 0.6 : 0.03, 0.9, flat ? 0.03 : 0.6, px, 1.35, pz);
      for (const o of [-0.3, -0.1, 0.1, 0.3]) {
        box(darkWood, flat ? 0.04 : 0.06, 0.98, flat ? 0.06 : 0.04, px + (flat ? o : 0), 1.35, pz + (flat ? 0 : o));
      }
    });
  });

  // Lintels and wooden frames over the doorways.
  for (const door of DOORWAYS) {
    const cx = door.x + 0.5;
    const cz = -(door.y + 0.5);
    box(plaster, 1, WALL_HEIGHT - LINTEL_HEIGHT, 1, cx, (WALL_HEIGHT + LINTEL_HEIGHT) / 2, cz);
    box(darkWood, 1, 0.1, 1.06, cx, LINTEL_HEIGHT, cz);
    for (const dx of [-0.48, 0.48]) box(darkWood, 0.08, LINTEL_HEIGHT, 1.06, cx + dx, LINTEL_HEIGHT / 2, cz);
  }
  // Framed pictures on the hall walls.
  for (const [x, c] of [[2, '#3d5fa8'], [9.5, '#a8763d'], [15.5, '#4f7a4a'], [21, '#8c2f55']] as const) {
    box(gold, 0.8, 0.6, 0.04, x, 1.45, -6.02);
    box(paint(c, 0.2), 0.68, 0.48, 0.02, x, 1.45, -6.045);
  }

  // Cots: frame, mattress, pillow and blanket. (x, y) is the left cell of two.
  const cot = (x: number, y: number, cloth: string) => {
    const cx = x + 1;
    const cz = -(y + 0.5);
    for (const dx of [-0.9, 0.9]) for (const dz of [-0.38, 0.38]) box(darkWood, 0.1, 0.45, 0.1, cx + dx, 0.22, cz + dz);
    box(wood, 1.96, 0.1, 0.92, cx, 0.38, cz);
    box(white, 1.86, 0.08, 0.84, cx, 0.46, cz);
    box(white, 0.36, 0.1, 0.6, cx - 0.72, 0.53, cz);
    box(paint(cloth), 0.8, 0.04, 0.86, cx + 0.45, 0.515, cz);
    box(wood, 0.08, 0.5, 0.92, cx - 0.96, 0.55, cz);
  };
  cot(1, 3, '#3f7fa8');
  cot(12, 3, '#7a9a4a');
  cot(16, 3, '#a8527a');
  cot(20, 3, '#8b6a3a');

  // Hall table with a cloth and lamp, and the sofa.
  box(wood, 1.9, 0.08, 1.9, 12, 0.6, -8);
  box(red, 1.2, 0.02, 1.2, 12, 0.65, -8);
  for (const dx of [-0.8, 0.8]) for (const dz of [-0.8, 0.8]) box(darkWood, 0.12, 0.56, 0.12, 12 + dx, 0.28, -8 + dz);
  cyl(gold, 0.12, 0.3, 12, 0.8, -8);
  ball(paint('#ffcf6b', 1), 0.1, 12, 1.0, -8);
  const sofa = paint('#4f6b45');
  box(sofa, 1.95, 0.36, 0.85, 16, 0.2, -9.5);
  box(sofa, 1.95, 0.5, 0.2, 16, 0.55, -9.86);
  for (const dx of [-0.92, 0.92]) box(wood, 0.14, 0.55, 0.9, 16 + dx, 0.3, -9.5);

  // Store room: the tall steel almirah.
  box(steel, 0.85, 1.35, 1.9, 2.5, 0.68, -13);
  box(darkWood, 0.02, 1.2, 0.03, 2.94, 0.68, -13);
  for (const dz of [-0.12, 0.12]) box(gold, 0.05, 0.18, 0.05, 2.95, 0.75, -13 + dz);

  // Kitchen: rice bin, hearth with a pot, fridge, shelf of vessels, key hook.
  cyl(steel, 0.8, 0.7, 11.5, 0.35, -12.5);
  box(paint('#7a2b20'), 1, 0.6, 0.85, 12.5, 0.3, -12.5);
  cyl(paint('#3b302a'), 0.45, 0.3, 12.5, 0.75, -12.5, undefined, 0.55);
  ball(paint('#ff7a2b', 1), 0.14, 12.5, 0.25, -12.05);
  box(white, 0.8, 1.3, 0.75, 13.5, 0.65, -12.5);
  box(steel, 0.04, 0.4, 0.05, 13.2, 0.85, -12.09);
  box(darkWood, 2.4, 0.06, 0.2, 11.5, 0.85, -11.1);
  for (let i = 0; i < 6; i++) cyl(steel, 0.18, 0.18, 10.5 + i * 0.4, 0.97, -11.1);
  box(wood, 0.5, 0.4, 0.06, 14.5, 0.75, -11.04);
  for (const dx of [-0.12, 0.12]) box(gold, 0.04, 0.16, 0.04, 14.5 + dx, 0.66, -11.09);

  // Dining: sideboard with plates, and the table.
  box(darkWood, 1.95, 0.75, 0.8, 19, 0.38, -12.5);
  for (let i = 0; i < 4; i++) cyl(white, 0.26, 0.04, 18.3 + i * 0.45, 0.78, -12.5);
  box(wood, 1.95, 0.08, 0.9, 19, 0.58, -13.5);
  for (const dx of [-0.85, 0.85]) for (const dz of [-0.35, 0.35]) box(darkWood, 0.1, 0.54, 0.1, 19 + dx, 0.27, -13.5 + dz);
  cyl(paint('#f1d9a0'), 0.3, 0.12, 19, 0.68, -13.5);

  // Christmas tree with baubles and a star.
  cyl(darkWood, 0.18, 0.3, 22.5, 0.15, -9.5);
  for (const [d, h] of [[0.95, 0.55], [0.75, 0.95], [0.55, 1.3]]) cyl(paint('#1f6b3a'), d, 0.55, 22.5, h, -9.5, undefined, 0);
  for (let i = 0; i < 16; i++) {
    const h = 0.4 + random();
    const r = 0.5 * (1 - (h - 0.3) / 1.4);
    const a = random() * 6.28;
    ball(paint(['#ff5a5a', '#ffd24a', '#5ab4ff', '#ffffff'][i % 4], 0.9), 0.08, 22.5 + Math.cos(a) * r, h, -9.5 + Math.sin(a) * r);
  }
  ball(paint('#fff3a0', 1), 0.2, 22.5, 1.65, -9.5);

  // The crib (pulkoodu) and the curtain.
  const straw = paint('#c9a354');
  box(straw, 0.9, 0.05, 0.6, 21.4, 0.03, -6.6);
  for (const dx of [-0.4, 0.4]) box(darkWood, 0.06, 0.5, 0.06, 21.4 + dx, 0.25, -6.35);
  box(straw, 1.05, 0.1, 0.5, 21.4, 0.55, -6.45);
  for (const [dx, c] of [[-0.2, '#3d5fa8'], [0.2, '#a83d3d']] as const) {
    cyl(paint(c), 0.16, 0.24, 21.4 + dx, 0.17, -6.6, undefined, 0.06);
    ball(paint('#e0b08a'), 0.1, 21.4 + dx, 0.34, -6.6);
  }
  ball(paint('#ffe08a', 1), 0.07, 21.4, 0.12, -6.7);
  for (let i = 0; i < 5; i++) box(paint(i % 2 ? '#8c2f55' : '#7b2649'), 0.16, 1.9, 0.19, 1.1 + (i % 2) * 0.05, 0.95, -9.14 - i * 0.18);

  // Fairy lights along the hall wall.
  const bulbs = ['#ff5a5a', '#ffd24a', '#5ab4ff', '#6dff8a'].map((c) => paint(c, 1));
  for (let x = 1.25, i = 0; x < WIDTH - 1; x += 0.5, i++) {
    if (isWall(x, 5.5)) ball(bulbs[i % 4], 0.08, x, 2.05 - (i % 2) * 0.08, -6.03);
  }

  // The yard: ground, verandah with pillars, a paper star and coconut palms.
  floor(WIDTH + 30, HEIGHT + 24, -15, -12, paint('#15251c'), -0.05);
  floor(WIDTH, 2.6, 0, HEIGHT, paint('#6d2a20'), -0.02);
  const front = -(HEIGHT + 2.3);
  for (let x = 1; x < WIDTH; x += 4.4) {
    cyl(white, 0.3, WALL_HEIGHT, x, WALL_HEIGHT / 2, front);
    box(darkWood, 0.45, 0.1, 0.45, x, WALL_HEIGHT, front);
  }
  const star = paint('#ffb347', 1);
  ball(star, 0.3, 9.4, 1.8, front);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ray = cyl(star, 0.16, 0.4, 9.4 + Math.cos(a) * 0.3, 1.8 + Math.sin(a) * 0.3, front, undefined, 0);
    ray.rotation.z = a - Math.PI / 2;
  }
  const trunk = paint('#5a4630');
  const leaf = paint('#1d4d2e');
  for (const [x, y] of [[-3, 1], [-4, 9], [-2.5, 17], [27, 2], [28, 11], [26.5, 18], [6, -3.5], [17, -3]]) {
    const h = 2.6 + random();
    for (let i = 0; i < 6; i++) cyl(trunk, 0.34 - i * 0.02, h / 6, x + i * i * 0.01, (i + 0.5) * (h / 6), -y);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const frond = box(leaf, 1.7, 0.04, 0.35, x + 0.36 + Math.cos(a) * 0.75, h - 0.12, -y + Math.sin(a) * 0.75);
      frond.rotation.set(0, -a, -0.3);
    }
    ball(paint('#7a5a20'), 0.3, x + 0.4, h - 0.2, -y);
  }

  // The ceiling faces down only, so it is seen from inside and never blocks the camera.
  const ceiling = painted('ceiling', '#6a4a32', tiles('#3c2616', 3), 8, 5);
  const roof = MeshBuilder.CreatePlane('ceiling', { width: WIDTH, height: HEIGHT }, scene);
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(WIDTH / 2, WALL_HEIGHT + 0.02, -HEIGHT / 2);
  roof.material = ceiling;
  before.add(roof);

  const merged = mergeByMaterial(scene.meshes.filter((m) => !before.has(m)) as Mesh[]);
  for (const m of merged) {
    m.receiveShadows = true;
    m.freezeWorldMatrix();
  }
  return merged;
}
