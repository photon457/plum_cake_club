// The opening story: a short in-engine film shown before the first night. Plain data, so it is easy to retune.
import type { Vec2 } from '../../../shared/protocol';
import { BEDS, DOG_MAT, at, toWorld } from '../sim/grid';

export interface V3 { x: number; y: number; z: number }
export interface Shot { eye: V3; target: V3 }
export interface Scene {
  seconds: number; from: Shot; to: Shot; caption: string; small?: string; sound?: string;
  mode?: 'intro' | 'outro' | 'diary';
  dawn?: [number, number];   // the sky at the start and end of the scene
  facing?: number;           // which way Appachan faces, in the diary scene
}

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
    caption: globalThis.matchMedia?.('(pointer: coarse)').matches
      ? 'Your microphone is the noise meter. Push the stick gently to sneak, and drag on the right to look around.'
      : 'Your microphone is the noise meter. Shift to sneak, E to hide, F to throw a chappal.',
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

const RING = { x: 21.5, y: 33.2 };
const APPACHAN = BEDS.appachan.floor;
const facingCamera = (eye: Vec2) => Math.atan2(eye.y - APPACHAN.y, eye.x - APPACHAN.x);

/** After the cake reaches the gate: the kids eat it, then Appachan writes his diary. The last scene lasts until the diary is read. */
export const OUTRO: Scene[] = [
  {
    seconds: 5.5, mode: 'outro', sound: 'win', dawn: [0.05, 0.12],
    from: { eye: w({ x: 21.5, y: 29.0 }, 1.7), target: w(RING, 0.9) },
    to: { eye: w({ x: 22.9, y: 30.2 }, 1.35), target: w(RING, 0.95) },
    caption: 'The carol kids cheered. Nobody had ever seen the plum cake leave its tin.', small: 'Happy Christmas!',
  },
  {
    seconds: 7, mode: 'outro', sound: 'carol', dawn: [0.12, 0.25],
    from: { eye: w({ x: 18.3, y: 36.2 }, 1.1), target: w(RING, 0.85) },
    to: { eye: w({ x: 24.9, y: 36.6 }, 1.5), target: w(RING, 0.95) },
    caption: 'Every crumb was shared.', small: 'Even the corner piece.',
  },
  {
    seconds: 5, mode: 'outro', sound: 'bell', dawn: [0.25, 0.55],
    from: { eye: w({ x: 21.5, y: 36.5 }, 2.2), target: w({ x: 21.5, y: 26 }, 1.6) },
    to: { eye: w({ x: 21.5, y: 31.5 }, 5.2), target: w({ x: 21.5, y: 22 }, 5.0) },
    caption: 'Upstairs, a lamp came on…',
  },
  {
    seconds: Infinity, mode: 'diary', sound: 'rooster', dawn: [0.7, 0.8], facing: facingCamera({ x: APPACHAN.x + 2.9, y: APPACHAN.y + 1.9 }),
    from: { eye: w({ x: APPACHAN.x + 2.9, y: APPACHAN.y + 1.9 }, 1.55), target: w({ x: APPACHAN.x, y: APPACHAN.y }, 1.3) },
    to: { eye: w({ x: APPACHAN.x + 2.0, y: APPACHAN.y + 1.5 }, 1.5), target: w({ x: APPACHAN.x, y: APPACHAN.y }, 1.35) },
    caption: "Appachan's Diary",
  },
];

/** The title screen: the cousin at the gate, off to the left of the options, or above them on a phone held upright. */
export function showcaseShot(pos: Vec2, upright = false): Shot & { mode: 'showcase' } {
  if (upright) return { eye: w({ x: pos.x, y: pos.y - 3.1 }, 1.1), target: w(pos, -0.85), mode: 'showcase' };
  const eye = w({ x: pos.x + 0.35, y: pos.y - 2.3 }, 1.25);
  const target = w(pos, 0.95);
  return { eye, target: { ...target, x: target.x - 0.95 }, mode: 'showcase' };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: V3, b: V3, t: number): V3 => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });

/** Where a film is at `time`: the camera, the caption and how visible it is. Null once it is over. */
export function introAt(time: number, scenes: Scene[] = INTRO) {
  let start = 0;
  for (const [index, scene] of scenes.entries()) {
    if (time < start + scene.seconds) {
      const local = time - start;
      const t = ease(Math.min(1, local / (Number.isFinite(scene.seconds) ? scene.seconds : 14)));
      const fade = Math.min(1, local / 0.5, (scene.seconds - local) / 0.5);
      const [d0, d1] = scene.dawn ?? [0, 0];
      return {
        index, scene, local, fade: Math.max(0, fade),
        shot: { eye: mix(scene.from.eye, scene.to.eye, t), target: mix(scene.from.target, scene.to.target, t), mode: scene.mode ?? 'intro', dawn: lerp(d0, d1, t), facing: scene.facing } as const,
      };
    }
    start += scene.seconds;
  }
  return null;
}
