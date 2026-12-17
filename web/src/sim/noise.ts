import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { distance, wallsBetween } from './grid';

export interface Noise { pos: Vec2; loudness: number } // loudness 0..1

/** How loud a noise sounds to a listener, after distance and walls. */
export function heardAt(noise: Noise, listener: Vec2): number {
  const falloff = Math.max(0, 1 - distance(noise.pos, listener) / CONFIG.noise.range);
  const heard = noise.loudness * falloff * CONFIG.noise.wallFactor ** wallsBetween(noise.pos, listener);
  return heard < CONFIG.noise.floor ? 0 : heard;
}
