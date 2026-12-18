// The little cousin who is wide awake. If he sees the cake, share it or he yells.
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import type { Game } from './game';
import { KUNJUMON_AREA, KUNJUMON_START, distance, findPath, levelOf, moveCircle, wallsBetween } from './grid';

export interface Kunjumon {
  pos: Vec2;
  facing: number;
  path: Vec2[];
  wanting: number; // seconds he has been asking for cake
  fed: boolean;
}

export const createKunjumon = (): Kunjumon => ({ pos: { ...KUNJUMON_START }, facing: 0, path: [], wanting: 0, fed: false });

export function updateKunjumon(g: Game, dt: number) {
  const k = g.kunjumon;
  const d = distance(k.pos, g.player);
  const sees = !k.fed && g.hasCake && !g.hiding && levelOf(g.player) === 0 && d <= CONFIG.kunjumon.notice && wallsBetween(k.pos, g.player) === 0;
  if (sees && k.wanting === 0) {
    g.say('Kunjumon: "Cake! Give me or I\'ll shout!" (E to share)');
    g.cues.push({ name: 'giggle', pos: k.pos });
  }
  if (sees || (k.wanting > 0 && !k.fed)) k.wanting += dt;
  if (k.wanting > CONFIG.kunjumon.patience) {
    k.wanting = 0;
    g.clanks.push({ noise: { pos: { ...k.pos }, loudness: CONFIG.kunjumon.yell }, left: 1.2 });
    g.cues.push({ name: 'yell', pos: k.pos });
    g.say('Kunjumon yelled: "AMMACHI!"');
  }

  if (!k.path.length && !k.wanting && g.random() < dt * 0.25) {
    k.path = findPath(k.pos, { x: KUNJUMON_AREA.x1 + g.random() * (KUNJUMON_AREA.x2 - KUNJUMON_AREA.x1), y: KUNJUMON_AREA.y1 + g.random() * (KUNJUMON_AREA.y2 - KUNJUMON_AREA.y1) }, 0.25);
  }
  if (sees && d > 1.1 && !k.path.length) k.path = findPath(k.pos, g.player, 0.25);
  const next = k.path[0];
  if (!next) return;
  const left = distance(k.pos, next);
  if (left < 0.08) { k.path.shift(); return; }
  k.facing = Math.atan2(next.y - k.pos.y, next.x - k.pos.x);
  const step = Math.min(CONFIG.kunjumon.speed * dt, left);
  k.pos = moveCircle(k.pos, Math.cos(k.facing) * step, Math.sin(k.facing) * step, 0.25);
}
