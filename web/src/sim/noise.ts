import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { distance, levelOf, shiftLevel, wallsBetween } from './grid';

export interface Noise { pos: Vec2; loudness: number } // loudness 0..1

/** How loud a noise sounds to a listener, after distance, walls and any floor in the way. */
export function heardAt(noise: Noise, listener: Vec2): number {
  const from = levelOf(noise.pos);
  const to = levelOf(listener);
  const same = from === to;
  // A sound from the other floor is heard as if it came from straight above or below.
  const source = same ? noise.pos : shiftLevel(noise.pos, from, to);
  const falloff = Math.max(0, 1 - distance(source, listener) / CONFIG.noise.range);
  const blocking = same ? CONFIG.noise.wallFactor ** wallsBetween(source, listener) : CONFIG.noise.floorFactor;
  const heard = noise.loudness * falloff * blocking;
  return heard < CONFIG.noise.floor ? 0 : heard;
}
