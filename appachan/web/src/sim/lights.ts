// The house lights. A woken adult switches on the light of the room they are in and then each one they walk into,
// which shows the cousins up. Cutting the main fuse outside leaves the whole house dark.
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { powerOn } from './events';
import { isAwake } from './family';
import type { Cousin, Game } from './game';
import { HOUSE, OFFSET, ROOMS, distance, levelOf } from './grid';

export { powerOn };

/** Which room a spot is in: the nearest room centre on the same floor, or -1 outside the house. */
export function roomAt(p: Vec2): number {
  const level = levelOf(p);
  const x = p.x - level * OFFSET;
  if (x < HOUSE.x || x > HOUSE.x + HOUSE.w || p.y < HOUSE.y || p.y > HOUSE.y + HOUSE.h) return -1;
  let best = -1;
  let bestDistance = Infinity;
  ROOMS.forEach((room, i) => {
    if (room.level !== level) return;
    const d = distance(p, room.pos);
    if (d < bestDistance) { bestDistance = d; best = i; }
  });
  return best;
}

export const isLit = (g: Game, room: number) => room >= 0 && g.lights[room] && powerOn(g);

/** How far an adult can pick this cousin out: far in a lit room, near in the dark with the lamp off. */
export function sightOf(g: Game, c: Cousin): number {
  if (isLit(g, roomAt(c.pos))) return CONFIG.light.litSight;
  return c.lamp ? CONFIG.adult.sightRange : CONFIG.light.darkSight;
}

/** Adults switch lights on as they search and off as they walk back to bed. */
export function updateLights(g: Game, dt: number) {
  const powered = powerOn(g);
  for (const a of g.adults) {
    const room = isAwake(a) ? roomAt(a.pos) : -1;
    if (room < 0 || !powered) { a.dwell = undefined; continue; }
    if (a.dwell?.room !== room) { a.dwell = { room, time: 0 }; continue; }
    a.dwell.time += dt;
    if (a.dwell.time < CONFIG.light.delay) continue;
    const want = a.state !== 'return';
    if (g.lights[room] !== want) {
      g.lights[room] = want;
      g.cues.push({ name: 'switch', pos: a.pos });
    }
  }
}

/** Back in bed: the light of the room goes out. */
export function lightsOut(g: Game, p: Vec2) {
  const room = roomAt(p);
  if (room >= 0) g.lights[room] = false;
}
