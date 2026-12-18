// Kuttan never leaves his mat. He hears everything, and his bark wakes the adults.
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { DOG_MAT } from './layout';
import { heardAt, type Noise } from './noise';

export { DOG_MAT };

export interface Dog { pos: Vec2; wake: number; barking: number; chewing: number } // seconds left of barking, and of chewing a bone

export const createDog = (): Dog => ({ pos: { ...DOG_MAT }, wake: 0, barking: 0, chewing: 0 });

/** Returns true on the tick he starts barking. */
export function updateDog(dog: Dog, noises: Noise[], dt: number): boolean {
  if (dog.chewing > 0) {
    dog.chewing = Math.max(0, dog.chewing - dt); // too busy with the bone to hear anything
    dog.wake = 0;
    return false;
  }
  if (dog.barking > 0) {
    dog.barking = Math.max(0, dog.barking - dt);
    if (dog.barking === 0) dog.wake = 0.3;
    return false;
  }
  const loudest = Math.max(0, ...noises.map((n) => heardAt(n, dog.pos))) * CONFIG.kuttan.hearing;
  dog.wake = loudest > 0
    ? Math.min(1, dog.wake + loudest * CONFIG.noise.wakeGain * dt)
    : Math.max(0, dog.wake - CONFIG.noise.drain * dt);
  if (dog.wake < 1) return false;
  dog.barking = CONFIG.kuttan.barkSeconds;
  return true;
}
