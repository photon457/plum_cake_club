// The family and pets, built from simple shapes, with walking and sleeping poses.
// Every character faces +x.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Kit } from './kit';

export type Who = 'cousin' | 'appachan' | 'ammachi' | 'uncle' | 'aunty' | 'kunjumon';

interface Look {
  height: number; girth: number; skin: string; top: string; bottom: string; hair: string;
  skirt?: boolean; bun?: boolean; bald?: boolean; glasses?: boolean; moustache?: string; cap?: string; checks?: string;
}

const LOOKS: Record<Who, Look> = {
  cousin: { height: 1.05, girth: 1, skin: '#c68a62', top: '#2fa89a', bottom: '#2b4a78', hair: '#17100c', cap: '#c9303a' },
  appachan: { height: 1.4, girth: 1.05, skin: '#b9805a', top: '#f4f1e8', bottom: '#eeeade', hair: '#e8e8e8', skirt: true, bald: true, glasses: true, moustache: '#e8e8e8' },
  ammachi: { height: 1.25, girth: 1.05, skin: '#c99069', top: '#f6f3ec', bottom: '#f2eee2', hair: '#c9c9cf', skirt: true, bun: true, glasses: true },
  uncle: { height: 1.45, girth: 1.3, skin: '#a9714c', top: '#d9a441', bottom: '#2f5d8a', hair: '#15100d', skirt: true, moustache: '#15100d', checks: '#c7d9ea' },
  aunty: { height: 1.3, girth: 1.05, skin: '#c28a66', top: '#a8467a', bottom: '#8d3765', hair: '#120d0b', skirt: true, bun: true },
  kunjumon: { height: 0.8, girth: 0.95, skin: '#cb946c', top: '#f0c02c', bottom: '#3f8a4a', hair: '#1a120d' },
};

const SCALE = 1.15; // real-room proportions for the close camera

export function buildPerson(kit: Kit, who: Who) {
  const look = LOOKS[who];
  const { box, cyl, ball, paint, node } = kit;
  const s = (look.height * SCALE) / 1.3;
  const g = look.girth;
  const skin = paint(look.skin);
  const top = paint(look.top);
  const bottom = paint(look.bottom);
  const hair = paint(look.hair);

  const root = node(who);
  const body = node(`${who}-body`, root);
  body.scaling.setAll(s);

  const limb = (y: number, z: number, length: number, d: number, upper: typeof skin, end: typeof skin) => {
    const pivot = node('pivot', body);
    pivot.position.set(0, y, z);
    cyl(upper, d, length, 0, -length / 2, 0, pivot);
    ball(end, d * 1.15, 0, -length, 0, pivot);
    return pivot;
  };
  const legs = [-1, 1].map((side) => limb(0.52, side * 0.09, 0.48, 0.13, look.skirt ? skin : bottom, skin));
  if (look.skirt) {
    cyl(bottom, 0.4 * g, 0.46, 0, 0.36, 0, body, 0.3 * g);
    if (look.checks) {
      for (const y of [0.22, 0.34, 0.46]) cyl(paint(look.checks), (0.41 - (y - 0.13) * 0.22) * g, 0.02, 0, y, 0, body);
    } else {
      cyl(paint('#c9a227'), 0.405 * g, 0.03, 0, 0.16, 0, body);
    }
  }
  cyl(top, 0.3 * g, 0.42, 0, 0.76, 0, body, 0.34 * g);
  ball(top, 0.33 * g, 0, 0.94, 0, body);
  const arms = [-1, 1].map((side) => limb(0.94, side * 0.21 * g, 0.4, 0.09, top, skin));

  const head = node('head', body);
  head.position.y = 1.2;
  ball(skin, 0.34, 0, 0, 0, head);
  for (const side of [-1, 1]) {
    ball(paint('#ffffff'), 0.065, 0.15, 0.03, side * 0.065, head);
    ball(paint('#1b120e'), 0.035, 0.178, 0.03, side * 0.065, head);
    ball(skin, 0.07, 0, 0, side * 0.17, head);
  }
  ball(skin, 0.055, 0.17, -0.03, 0, head);
  box(paint('#7a3b34'), 0.02, 0.015, 0.08, 0.155, -0.09, 0, head);
  if (look.moustache) box(paint(look.moustache), 0.04, 0.03, 0.14, 0.165, -0.065, 0, head);
  if (look.glasses) {
    for (const side of [-1, 1]) box(paint('#222222'), 0.015, 0.012, 0.09, 0.19, 0.075, side * 0.065, head);
    box(paint('#222222'), 0.015, 0.012, 0.04, 0.19, 0.035, 0, head);
  }
  if (look.bald) {
    for (const side of [-1, 1]) ball(hair, 0.11, -0.05, 0.02, side * 0.14, head);
    ball(hair, 0.14, -0.13, 0, 0, head);
  } else {
    ball(hair, 0.35, -0.04, 0.05, 0, head);
  }
  if (look.bun) ball(hair, 0.15, -0.2, 0.04, 0, head);
  if (look.cap) {
    // A Christmas cap for the cousins.
    cyl(paint(look.cap), 0.3, 0.26, -0.03, 0.24, 0, head, 0.04);
    cyl(paint('#ffffff'), 0.33, 0.05, -0.02, 0.12, 0, head);
    ball(paint('#ffffff'), 0.08, -0.03, 0.39, 0, head);
  }

  // The cousin carries a candle in the right hand.
  const hand = node('hand', arms[1]);
  hand.position.set(0, -0.44, 0);
  hand.rotation.z = -1.15;
  const candle = who === 'cousin';
  let flame: Mesh | null = null;
  if (candle) {
    cyl(paint('#f4ecd2'), 0.06, 0.2, 0, 0.1, 0, hand);
    flame = ball(paint('#ffb347', 1), 0.07, 0, 0.24, 0, hand);
    flame.scaling.y = 1.7;
  }
  let phase = 0;
  let last = { x: 0, z: 0 };
  return {
    root,
    flame,
    meshes: root.getChildMeshes() as Mesh[],
    /** Stands at (x, z) facing `yaw`; legs and arms swing with the distance walked. */
    stand(x: number, z: number, yaw: number, dt: number, crouch = false, lift = 0) {
      const moved = Math.hypot(x - last.x, z - last.z);
      last = { x, z };
      phase += moved * 7;
      const swing = moved > dt * 0.2 ? Math.sin(phase) * 0.55 : 0;
      legs[0].rotation.z = swing;
      legs[1].rotation.z = -swing;
      arms[0].rotation.z = -swing * 0.8;
      arms[1].rotation.z = candle ? 1.15 : swing * 0.8; // the candle arm is held out in front
      root.position.set(x, lift + Math.abs(swing) * 0.04, z);
      root.rotation.y = yaw;
      body.rotation.set(0, 0, crouch ? -0.3 : 0);
      body.position.set(0, 0, 0);
      body.scaling.set(s, crouch ? s * 0.8 : s, s);
    },
    /** Lies on its back on a bed; (x, z) is the middle of the bed. */
    sleep(x: number, z: number, height: number, time: number, stirring: boolean) {
      root.position.set(x + look.height * SCALE * 0.55, height, z);
      root.rotation.y = 0;
      body.rotation.set(stirring ? Math.sin(time * 9) * 0.12 : 0, 0, Math.PI / 2);
      body.position.set(0, 0.17, 0);
      body.scaling.set(s * (1 + Math.sin(time * 1.8) * 0.05), s, s); // breathing
      for (const l of [...legs, ...arms]) l.rotation.z = 0;
      last = { x, z };
    },
  };
}

export function buildAnimal(kit: Kit, kind: 'dog' | 'cat') {
  const { box, cyl, ball, paint, node } = kit;
  const fur = paint(kind === 'dog' ? '#b0793c' : '#3b3b44');
  const dark = paint(kind === 'dog' ? '#5a3a1c' : '#17171c');
  const root = node(kind);
  root.scaling.setAll(kind === 'dog' ? 1 : 0.7);
  const torso = ball(fur, 0.42, 0, 0.3, 0, root);
  torso.scaling.set(1.6, 0.85, 0.85);
  for (const x of [-0.22, 0.22]) for (const z of [-0.11, 0.11]) cyl(dark, 0.09, 0.22, x, 0.11, z, root);
  const head = node('head', root);
  head.position.set(0.38, 0.46, 0);
  ball(fur, 0.27, 0, 0, 0, head);
  box(dark, 0.14, 0.09, 0.11, 0.14, -0.04, 0, head);
  for (const z of [-1, 1]) {
    ball(paint('#ffffff', 0.4), 0.045, 0.11, 0.045, z * 0.07, head);
    const ear = cyl(dark, 0.1, 0.16, -0.02, 0.15, z * 0.09, head, 0);
    ear.rotation.x = z * (kind === 'dog' ? 0.7 : 0.2);
  }
  const tail = node('tail', root);
  tail.position.set(-0.32, 0.36, 0);
  cyl(fur, 0.08, 0.3, -0.08, 0.12, 0, tail).rotation.z = 0.6;
  return { root, head, tail };
}
