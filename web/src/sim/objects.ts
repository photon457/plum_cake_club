// Things that make a noise when you step on or through them.
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { distance } from './grid';

export type NoisyKind = 'tumblers' | 'chappals' | 'chairs' | 'scraper' | 'door';

export interface NoisyObject { kind: NoisyKind; pos: Vec2; touching: boolean }

export const NOISY: Record<NoisyKind, { loudness: number; sneak: number; message: string }> = {
  tumblers: { loudness: 0.8, sneak: 0.25, message: 'CLANG! The steel tumblers!' },
  chappals: { loudness: 0.4, sneak: 0, message: 'You tripped on the chappals.' },
  chairs: { loudness: 0.9, sneak: 0.3, message: 'The plastic chairs toppled!' },
  scraper: { loudness: 0.7, sneak: 0.2, message: 'Aiyo! The coconut scraper!' },
  door: { loudness: 0.5, sneak: 0.15, message: 'The door creaks…' },
};

const OBJECT_KINDS: NoisyKind[] = ['tumblers', 'chappals', 'chairs', 'scraper'];
const OBJECT_SPOTS: Vec2[] = [
  { x: 4.5, y: 6.5 }, { x: 8.5, y: 6.5 }, { x: 14.5, y: 6.5 }, { x: 21.5, y: 6.5 },
  { x: 5.5, y: 7.5 }, { x: 17.5, y: 7.5 }, { x: 19.5, y: 8.5 }, { x: 9.5, y: 9.5 },
  { x: 20.5, y: 9.5 }, { x: 3.5, y: 11.5 }, { x: 20.5, y: 11.5 }, { x: 10.5, y: 13.5 },
];
// The cousins' own door never creaks, so nobody is punished on the first step.
const DOORWAYS: Vec2[] = [
  { x: 12.5, y: 5.5 }, { x: 18.5, y: 5.5 }, { x: 5.5, y: 10.5 }, { x: 12.5, y: 10.5 }, { x: 18.5, y: 10.5 },
];

function take<T>(pool: T[], count: number, random: () => number): T[] {
  const left = [...pool];
  return Array.from({ length: count }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
}

export function placeObjects(random: () => number): NoisyObject[] {
  const things = take(OBJECT_SPOTS, CONFIG.objects.count, random).map((pos) => ({
    kind: OBJECT_KINDS[Math.floor(random() * OBJECT_KINDS.length)], pos, touching: false,
  }));
  const doors = take(DOORWAYS, CONFIG.objects.creakyDoors, random).map((pos) => ({ kind: 'door' as const, pos, touching: false }));
  return [...things, ...doors];
}

/** Returns the objects the player has just walked into (once per visit). */
export function bump(objects: NoisyObject[], player: Vec2): NoisyObject[] {
  return objects.filter((o) => {
    const touching = distance(o.pos, player) <= CONFIG.objects.reach;
    const fresh = touching && !o.touching;
    o.touching = touching;
    return fresh;
  });
}
