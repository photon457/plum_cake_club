// Sleeping-adult state machine: SLEEP -> STIR -> SEARCH -> CHASE -> RETURN.
// Runs on the host only. Pure logic so it can be tested without a browser.
import type { FamilyId, FamilyState, Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { distance, findPath, levelOf, moveCircle, shiftLevel, wallsBetween } from './grid';
import { heardAt, type Noise } from './noise';

export interface Adult {
  id: FamilyId;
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
}

export function createAdult(id: FamilyId, bed: Vec2, hearing: number): Adult {
  return {
    id, bed, hearing, pos: { ...bed }, facing: Math.PI / 2, state: 'sleep',
    wake: 0, target: { ...bed }, path: [], lookTimer: 0, unseenTimer: 0,
  };
}

export const isAwake = (a: Adult) => a.state !== 'sleep' && a.state !== 'stir';

export function canSee(a: Adult, p: Vec2): boolean {
  if (!isAwake(a)) return false;
  const d = distance(a.pos, p);
  if (levelOf(a.pos) !== levelOf(p) || d > CONFIG.adult.sightRange || wallsBetween(a.pos, p) > 0) return false;
  const angle = Math.atan2(p.y - a.pos.y, p.x - a.pos.x) - a.facing;
  return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) <= CONFIG.adult.sightHalfAngle;
}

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

/** Advances one tick. Returns true if the adult has caught the player. */
export function updateAdult(a: Adult, player: Vec2, noises: Noise[], dt: number, hidden = false): boolean {
  const sees = () => !hidden && canSee(a, player);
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
    return false;
  }

  if (sees()) {
    a.state = 'chase';
    a.unseenTimer = 0;
    if (distance(a.target, player) > 0.4 || !a.path.length) goTo(a, player);
  } else if (source && a.state !== 'chase') {
    a.state = 'search';
    a.lookTimer = 0;
    if (distance(a.target, source) > 0.8) goTo(a, source);
  }

  if (a.state === 'chase') {
    walk(a, CONFIG.adult.chaseSpeed, dt);
    if (!sees()) {
      a.unseenTimer += dt;
      if (a.unseenTimer >= CONFIG.adult.loseSightTime) { a.state = 'search'; a.lookTimer = 0; }
    }
  } else if (a.state === 'search') {
    if (walk(a, CONFIG.adult.searchSpeed, dt)) {
      a.lookTimer += dt;
      a.facing += dt * 1.6; // sweep the torch around
      if (a.lookTimer >= CONFIG.adult.lookTime) { a.state = 'return'; goTo(a, a.bed); }
    }
  } else if (walk(a, CONFIG.adult.searchSpeed, dt)) {
    a.state = 'sleep';
    a.wake = 0.2;
    return false;
  }

  return !hidden && levelOf(a.pos) === levelOf(player) && distance(a.pos, player) <= CONFIG.adult.catchDistance && wallsBetween(a.pos, player) === 0;
}
