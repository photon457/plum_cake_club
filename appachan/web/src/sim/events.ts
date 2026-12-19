// The random things that happen on Christmas Eve. Seeded, so a seed replays the same night.
import type { GameEventType } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { alertTo } from './family';
import type { Game } from './game';
import type { Vec2 } from '../../../shared/protocol';
import { FRONT_DOOR, ROOMS, at } from './grid';
import { TIN_SPOTS } from './spots';

export interface ActiveEvent { type: GameEventType; left: number }

const DURATION: Partial<Record<GameEventType, number>> = { poltergeist: 9, carol: 20, powerCut: 22, bells: 12, rain: 30 };
const HALL: Vec2 = at(0, 9.5, 10.5);

export const isActive = (g: Game, type: GameEventType) => g.events.some((e) => e.type === type);
/** Lights and fans work unless the fuse is pulled or the power is cut. */
export const powerOn = (g: Game) => !g.fuseOff && !isActive(g, 'powerCut');

/** How well the player is heard right now: below 1 when something else is making noise. */
export function cover(g: Game): number {
  if (isActive(g, 'carol') || isActive(g, 'bells') || isActive(g, 'poltergeist')) return CONFIG.cover.loud;
  if (isActive(g, 'rain')) return CONFIG.cover.rain;
  return powerOn(g) ? CONFIG.cover.fan : CONFIG.cover.powerCut;
}

function start(g: Game, type: GameEventType) {
  const family = (id: string) => g.adults.find((a) => a.id === id);
  const left = DURATION[type];
  if (left) g.events.push({ type, left });
  switch (type) {
    case 'poltergeist': {
      const room = ROOMS[Math.floor(g.random() * ROOMS.length)];
      g.cues.push({ name: 'ghost', pos: room.pos });
      alertTo(family('appachan')!, room.pos);
      g.dog.wake = Math.max(g.dog.wake, 0.6);
      g.say(`Something is moving in the ${room.name.toLowerCase()}…`);
      break;
    }
    case 'carol':
      g.cues.push({ name: 'carol', pos: FRONT_DOOR });
      alertTo(family('ammachi')!, FRONT_DOOR);
      g.say('Carol singers at the gate! Move while they sing.');
      break;
    case 'powerCut':
      g.cues.push({ name: 'powerCut', pos: FRONT_DOOR });
      g.say('Current poyi! The fans stopped — every sound carries.');
      break;
    case 'rain':
      g.cues.push({ name: 'thunder', pos: FRONT_DOOR });
      g.say('Rain on the tiled roof! It hides your footsteps. Move now.');
      break;
    case 'bells':
      g.cues.push({ name: 'bells', pos: FRONT_DOOR });
      g.say('Midnight church bells. Run while they ring!');
      break;
    case 'gulfCall': {
      const uncle = family('uncle');
      if (!uncle) return;
      g.cues.push({ name: 'phone', pos: uncle.pos });
      alertTo(uncle, HALL);
      g.say("Uncle's Gulf call! He is walking to the hall.");
      break;
    }
    case 'cakeMoved': {
      const tin = g.tins.find((t) => t.hasCake && !t.opened);
      const free = TIN_SPOTS.filter((s) => s.upstairs && !g.tins.some((t) => t.spot.id === s.id));
      if (!tin || !free.length) return;
      tin.spot = free[Math.floor(g.random() * free.length)];
      alertTo(family('ammachi')!, tin.spot.pos);
      g.say('Ammachi got up for a midnight snack… and moved the cake.');
      break;
    }
  }
}

const POOL: GameEventType[] = ['poltergeist', 'carol', 'powerCut', 'bells', 'gulfCall', 'cakeMoved', 'rain'];

export function updateEvents(g: Game, dt: number) {
  g.events = g.events.filter((e) => (e.left -= dt) > 0);
  if (g.time >= g.nextEvent) {
    g.nextEvent = g.time + CONFIG.events.minGap + g.random() * (CONFIG.events.maxGap - CONFIG.events.minGap);
    start(g, POOL[Math.floor(g.random() * POOL.length)]);
  }
  // Pinky the cat knocks things over.
  if (g.time >= g.nextCat) {
    g.nextCat = g.time + CONFIG.events.catGap * (0.6 + g.random());
    const spot = g.objects[Math.floor(g.random() * g.objects.length)];
    if (!spot) return;
    g.cat = { pos: { ...spot.pos }, left: 4 };
    g.clanks.push({ noise: { pos: { ...spot.pos }, loudness: 0.6 }, left: CONFIG.clank.seconds });
    g.cues.push({ name: 'meow', pos: spot.pos });
    g.say('Pinky the cat knocked something over!');
  }
}
