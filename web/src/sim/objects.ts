// Things that make a noise when you step on or through them.
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { DOORS, distance } from './grid';
import { at } from './layout';

export type NoisyKind = 'tumblers' | 'chappals' | 'chairs' | 'scraper' | 'door';

export interface NoisyObject { kind: NoisyKind; pos: Vec2; touching: boolean; oiled?: boolean }

export const NOISY: Record<NoisyKind, { loudness: number; sneak: number; message: string }> = {
  tumblers: { loudness: 0.8, sneak: 0.25, message: 'CLANG! The steel tumblers!' },
  chappals: { loudness: 0.4, sneak: 0, message: 'You tripped on the chappals.' },
  chairs: { loudness: 0.9, sneak: 0.3, message: 'The plastic chairs toppled!' },
  scraper: { loudness: 0.7, sneak: 0.2, message: 'Aiyo! The coconut scraper!' },
  door: { loudness: 0.5, sneak: 0.15, message: 'The door creaks…' },
};

const OBJECT_KINDS: NoisyKind[] = ['tumblers', 'chappals', 'chairs', 'scraper'];
const OBJECT_SPOTS: Vec2[] = [
  at(0, 4, 9.5), at(0, 9.5, 9.5), at(0, 12.5, 12), at(0, 3.5, 5), at(0, 16.5, 5.5), at(0, 24.5, 2.5),
  at(0, 10.5, 15.5), at(0, 17, 15.5), at(0, 3.5, 15), at(0, 23.5, 11.5), at(0, 21.5, 15.5),
  at(1, 4, 10), at(1, 9.5, 12.5), at(1, 16.5, 11), at(1, 5, 5), at(1, 18.5, 5.5), at(1, 24.5, 3.5),
  at(1, 11, 15.5), at(1, 18.5, 15.5), at(1, 4, 16),
];

function take<T>(pool: T[], count: number, random: () => number): T[] {
  const left = [...pool];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
}

export function placeObjects(random: () => number): NoisyObject[] {
  const things = take(OBJECT_SPOTS, CONFIG.objects.count, random).map((pos) => ({
    kind: OBJECT_KINDS[Math.floor(random() * OBJECT_KINDS.length)], pos, touching: false,
  }));
  // The front door is left alone so the first step inside is not a punishment.
  const creaky = DOORS.filter((d) => d.y !== 21).map((d) => ({ x: d.x + 0.5 + d.level * 48, y: d.y + 0.5 }));
  const doors = take(creaky, CONFIG.objects.creakyDoors, random).map((pos) => ({ kind: 'door' as const, pos, touching: false }));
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
