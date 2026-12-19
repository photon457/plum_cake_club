// The opening story: a short in-engine film shown before the first night. Plain data, so it is easy to retune.
import type { Vec2 } from '../../../shared/protocol';
import { BEDS, DOG_MAT, at, toWorld } from '../sim/grid';

export interface V3 { x: number; y: number; z: number }
export interface Shot { eye: V3; target: V3 }
export interface Scene { seconds: number; from: Shot; to: Shot; caption: string; small?: string; sound?: string }

const w = (p: Vec2, lift = 0): V3 => toWorld(p, lift);
const shot = (eye: Vec2, eyeLift: number, target: Vec2, targetLift: number): Shot => ({ eye: w(eye, eyeLift), target: w(target, targetLift) });

export const INTRO: Scene[] = [
  {
    seconds: 5.5, sound: 'bell',
    from: { eye: { x: -14, y: 14, z: -52 }, target: { x: 20, y: 4, z: -14 } },
    to: { eye: { x: 8, y: 9, z: -46 }, target: { x: 22, y: 4, z: -14 } },
    caption: 'Every Christmas, Appachan bakes one plum cake.', small: 'Christmas Eve · 11:58 pm',
  },
  {
    seconds: 6,
    from: shot(at(1, 5.5, 3.8), 1.9, BEDS.appachan.lie, 0.9),
    to: shot(at(1, 4.6, 3.2), 1.5, BEDS.appachan.lie, 0.8),
    caption: 'Rule one: nobody touches it until after Midnight Mass.', small: 'Rule two: see rule one.',
  },
  {
    seconds: 4.5,
    from: shot(at(1, 4.2, 3.2), 1.3, at(1, 2.5, 1.5), 0.6),
    to: shot(at(1, 3.6, 2.6), 0.9, at(1, 2.5, 1.5), 0.6),
    caption: 'He is an old army havildar. The tin is locked, and the key lives under his pillow.', sound: 'snore',
  },
  {
    seconds: 6,
    from: { eye: w({ x: 27.5, y: 27.2 }, 1.5), target: w({ x: 21.5, y: 32.2 }, 1.0) },
    to: { eye: w({ x: 25.2, y: 28.4 }, 1.35), target: w({ x: 21.5, y: 32.2 }, 1.1) },
    caption: 'Last year I promised the carol kids a slice for every carol.', small: 'Appachan called it bribery.', // the film music sings the carol here
  },
  {
    seconds: 3,
    from: shot(at(1, 9.6, 3.8), 1.7, BEDS.ammachi.lie, 0.8),
    to: shot(at(1, 9.2, 3.4), 1.5, BEDS.ammachi.lie, 0.8),
    caption: 'Ammachi is soft. A good excuse works…', small: '…until she checks the tin.',
  },
  {
    seconds: 2.6,
    from: shot(at(0, 15.5, 9.6), 1.6, BEDS.uncle.lie, 0.6),
    to: shot(at(0, 15.5, 10.4), 1.3, BEDS.uncle.lie, 0.6),
    caption: 'Uncle is up at the first Gulf call.',
  },
  {
    seconds: 3.2,
    from: shot(at(0, 22.5, 10.2), 1.3, DOG_MAT, 0.4),
    to: shot(at(0, 22.5, 10.9), 0.9, DOG_MAT, 0.4),
    caption: 'Kuttan barks at everything. A chicken bone helps.', sound: 'bark',
  },
  {
    seconds: 6.5,
    from: { eye: w({ x: 21.5, y: 33.6 }, 1.9), target: w({ x: 21.5, y: 24 }, 1.4) },
    to: { eye: w({ x: 21.5, y: 32.3 }, 1.7), target: w({ x: 21.5, y: 22 }, 1.6) },
    caption: 'Your microphone is the noise meter. Shift to sneak, E to hide, F to throw a chappal.',
    small: 'Find the key. Open the tin. Bring the cake back to the gate before the rooster.',
  },
  {
    seconds: 3,
    from: { eye: w({ x: 21.5, y: 32.3 }, 1.7), target: w({ x: 21.5, y: 22 }, 1.6) },
    to: { eye: w({ x: 21.5, y: 31.4 }, 1.5), target: w({ x: 21.5, y: 22 }, 1.8) },
    caption: "Don't wake Appachan.",
  },
];

export const INTRO_SECONDS = INTRO.reduce((sum, s) => sum + s.seconds, 0);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: V3, b: V3, t: number): V3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });

/** Where the film is at `time`: the camera, the caption and how visible it is. Null once it is over. */
export function introAt(time: number) {
  let start = 0;
  for (const [index, scene] of INTRO.entries()) {
    if (time < start + scene.seconds) {
      const local = time - start;
      const t = ease(local / scene.seconds);
      const fade = Math.min(1, local / 0.5, (scene.seconds - local) / 0.5);
      return { index, scene, shot: { eye: mix(scene.from.eye, scene.to.eye, t), target: mix(scene.from.target, scene.to.target, t) }, fade: Math.max(0, fade), local };
    }
    start += scene.seconds;
  }
  return null;
}
