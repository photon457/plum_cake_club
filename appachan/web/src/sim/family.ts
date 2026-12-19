// Sleeping-adult state machine: SLEEP -> STIR -> SEARCH -> CHASE -> RETURN.
// Runs on the host only. Pure logic so it can be tested without a browser.
import type { FamilyId, FamilyState, Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { distance, findPath, inSight, levelOf, moveCircle, shiftLevel, wallsBetween } from './grid';
import { heardAt, type Noise } from './noise';

export type AdultId = Exclude<FamilyId, 'kuttan'>; // Kuttan is the dog

export interface Adult {
  id: AdultId;
  bed: Vec2;
  hearing: number;
  pos: Vec2;
  facing: number; // radians, 0 = +x
  state: FamilyState;
  wake: number;   // 0..1
  target: Vec2;
  path: Vec2[];
  lookTimer: number;
  unseenTimer: number;
  dwell?: { room: number; time: number }; // how long they have stood in this room, to reach the switch
}

export function createAdult(id: AdultId, bed: Vec2, hearing: number): Adult {
  return {
    id, bed, hearing, pos: { ...bed }, facing: Math.PI / 2, state: 'sleep',
    wake: 0, target: { ...bed }, path: [], lookTimer: 0, unseenTimer: 0,
  };
}

export const isAwake = (a: Adult) => a.state !== 'sleep' && a.state !== 'stir';

export const canSee = (a: Adult, p: Vec2, range = CONFIG.adult.sightRange) =>
  isAwake(a) && inSight(a.pos, a.facing, p, range, CONFIG.adult.sightHalfAngle);

export function goTo(a: Adult, target: Vec2) {
  a.target = { ...target };
  a.path = findPath(a.pos, target, CONFIG.adult.radius);
}

/** Gets an adult out of bed (or turns them around) to go and look somewhere. */
export function alertTo(a: Adult, target: Vec2) {
  a.wake = 1;
  if (a.state === 'chase') return;
  a.state = 'search';
  a.lookTimer = 0;
  goTo(a, target);
}

/** Gives up and walks back to bed. */
export function goHome(a: Adult) {
  a.state = 'return';
  goTo(a, a.bed);
}

/** Follows the current path. Returns true once there is nowhere left to walk. */
function walk(a: Adult, speed: number, dt: number): boolean {
  let budget = speed * dt;
  while (budget > 0 && a.path.length) {
    // A waypoint on the other floor means "go to the stairs": aim at the same spot on this floor.
    const here = levelOf(a.pos);
    const next = shiftLevel(a.path[0], levelOf(a.path[0]), here);
    const d = distance(a.pos, next);
    if (d < 0.05) { a.path.shift(); continue; }
    const step = Math.min(budget, d, 0.2);
    a.facing = Math.atan2(next.y - a.pos.y, next.x - a.pos.x);
    a.pos = moveCircle(a.pos, Math.cos(a.facing) * step, Math.sin(a.facing) * step, CONFIG.adult.radius);
    budget -= step;
  }
  return a.path.length === 0;
}

/** Advances one tick. `exposed` is every cousin not safely hidden. Returns the index of the one just caught, or -1. */
export function updateAdult(a: Adult, exposed: Vec2[], noises: Noise[], dt: number, ranges: number[] = []): number {
  const nearestSeen = () => exposed.filter((p, i) => canSee(a, p, ranges[i])).sort((p, q) => distance(a.pos, p) - distance(a.pos, q))[0];
  let loudest = 0;
  let source: Vec2 | null = null;
  for (const n of noises) {
    const heard = heardAt(n, a.pos) * a.hearing;
    if (heard > loudest) { loudest = heard; source = n.pos; }
  }

  a.wake = loudest > 0
    ? Math.min(1, a.wake + loudest * CONFIG.noise.wakeGain * dt)
    : Math.max(0, a.wake - CONFIG.noise.drain * dt);

  if (!isAwake(a)) {
    a.state = a.wake >= CONFIG.noise.stirAt ? 'stir' : 'sleep';
    if (a.wake >= 1 && source) {
      a.state = 'search';
      a.lookTimer = 0;
      goTo(a, source);
    }
    return -1;
  }

  const seen = nearestSeen();
  if (seen) {
    a.state = 'chase';
    a.unseenTimer = 0;
    if (distance(a.target, seen) > 0.4 || !a.path.length) goTo(a, seen);
  } else if (source && a.state !== 'chase') {
    a.state = 'search';
    a.lookTimer = 0;
    if (distance(a.target, source) > 0.8) goTo(a, source);
  }

  if (a.state === 'chase') {
    walk(a, CONFIG.adult.chaseSpeed, dt);
    if (!nearestSeen()) {
      a.unseenTimer += dt;
      if (a.unseenTimer >= CONFIG.adult.loseSightTime) { a.state = 'search'; a.lookTimer = 0; }
    }
  } else if (a.state === 'search') {
    if (walk(a, CONFIG.adult.searchSpeed, dt)) {
      a.lookTimer += dt;
      a.facing += dt * 1.6; // sweep the torch around
      if (a.lookTimer >= CONFIG.adult.lookTime) goHome(a);
    }
  } else if (walk(a, CONFIG.adult.searchSpeed, dt)) {
    a.state = 'sleep';
    a.wake = 0.2;
    return -1;
  }

  return exposed.findIndex((p) => levelOf(a.pos) === levelOf(p) && distance(a.pos, p) <= CONFIG.adult.catchDistance && wallsBetween(a.pos, p) === 0);
}
