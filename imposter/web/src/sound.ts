// Every sound is made here in code, so there are no files to load.
let ctx: AudioContext | undefined;
const KEY = 'imposter-muted';
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* private mode */ }

export const isMuted = () => muted;
export function setMuted(now: boolean) {
  muted = now;
  try { localStorage.setItem(KEY, now ? '1' : '0'); } catch { /* private mode */ }
}

/** One note: pitch in Hz (sliding to `to`), start and length in seconds. */
function note(out: AudioContext, hz: number, at: number, len: number, type: OscillatorType = 'sine', loud = 0.16, to = hz) {
  const osc = out.createOscillator(), gain = out.createGain(), t = out.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  osc.frequency.linearRampToValueAtTime(to, t + len);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(loud, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(gain).connect(out.destination);
  osc.start(t);
  osc.stop(t + len);
}
const bell = (out: AudioContext, hz: number, at: number) => { note(out, hz, at, 1); note(out, hz * 2.76, at, 0.4, 'sine', 0.05); };

const SOUNDS = {
  tap: (o: AudioContext) => note(o, 880, 0, 0.09, 'triangle', 0.1),
  // the same for everyone, so it never gives the imposter away
  curtain: (o: AudioContext) => note(o, 140, 0, 0.6, 'triangle', 0.14, 420),
  start: (o: AudioContext) => [659, 659, 659].forEach((hz, i) => bell(o, hz, i * 0.22)),
  win: (o: AudioContext) => [523, 659, 784, 1047, 784, 1047, 1319].forEach((hz, i) => bell(o, hz, i * 0.13)),
  lose: (o: AudioContext) => [311, 294, 277, 220].forEach((hz, i) => note(o, hz, i * 0.28, i === 3 ? 0.9 : 0.27, 'sawtooth', 0.06, hz * (i === 3 ? 0.9 : 1))),
};
export type Sound = keyof typeof SOUNDS;

export function play(name: Sound) {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    SOUNDS[name](ctx);
  } catch { /* no sound on this device: the game goes on */ }
}
