// Every sound in Find the Grinch is made in code. The music is Deck the Halls on tiptoe: plucked, and in the minor.
const KEY = 'grinch-sound';
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const PHRASE: [number, number][] = [[79, 1.5], [77, 0.5], [75, 1], [74, 1], [72, 1], [74, 1], [75, 1], [72, 1], [74, 0.5], [75, 0.5], [77, 0.5], [74, 0.5], [75, 1.5], [74, 0.5], [72, 1], [71, 1], [72, 2]];
const BASS = [48, 43, 48, 43, 48, 43, 44, 43];

export function createSound() {
  let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
  let context: AudioContext | undefined, out: GainNode, music: GainNode, noise: AudioBuffer;
  let next = 0, at = 0, beat = 0;

  function wake() {
    if (!on) return;
    if (!context) {
      context = new AudioContext();
      out = context.createGain(); out.gain.value = 0.6; out.connect(context.destination);
      music = context.createGain(); music.gain.value = 0.4; music.connect(out);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      setInterval(play, 200);
    }
    if (context.state === 'suspended' && !document.hidden) void context.resume();
  }
  function note(freq: number, start: number, length: number, volume: number, type: OscillatorType = 'sine', slide = freq, to: AudioNode = out) {
    const osc = context!.createOscillator(), gain = context!.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, start);
    if (slide !== freq) osc.frequency.exponentialRampToValueAtTime(slide, start + length);
    gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + 0.006); gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(to); osc.start(start); osc.stop(start + length + 0.05);
  }
  const bell = (midi: number, start: number, length = 1.2, volume = 0.18) => { note(hz(midi), start, length, volume); note(hz(midi) * 2.76, start, length * 0.4, volume * 0.28); };
  function hush(start: number, length: number, volume: number, from: number, to: number) {
    const source = context!.createBufferSource(), band = context!.createBiquadFilter(), gain = context!.createGain();
    source.buffer = noise; source.loop = true; band.type = 'bandpass'; band.Q.value = 1.2;
    band.frequency.setValueAtTime(from, start); band.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + length * 0.3); gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(band).connect(gain).connect(out); source.start(start, Math.random() * 0.5); source.stop(start + length + 0.05);
  }
  function play() {
    if (!context || context.state !== 'running') return;
    if (next < context.currentTime) next = context.currentTime + 0.1;
    const pace = 0.4;
    while (next < context.currentTime + 0.7) {
      const [midi, beats] = PHRASE[at];
      note(hz(midi - 12), next, 0.2, 0.2, 'triangle', hz(midi - 12), music);
      for (let b = Math.ceil(beat - 1e-6); b < beat + beats - 1e-6; b++) note(hz(b % 2 ? 55 : BASS[(b / 2) % 8]), next + (b - beat) * pace, 0.16, b % 2 ? 0.08 : 0.24, 'triangle', undefined, music);
      next += beats * pace; beat += beats;
      if (++at === PHRASE.length) { at = 0; beat = 0; }
    }
  }
  document.addEventListener('visibilitychange', () => { if (context) void (document.hidden || !on ? context.suspend() : context.resume()); });

  const make = {
    tap: (t: number) => note(880, t, 0.08, 0.12, 'triangle'),
    /** The same for everyone, so it never gives the Grinch away. */
    lid: (t: number) => { hush(t, 0.3, 0.2, 500, 1800); note(240, t, 0.35, 0.1, 'triangle', 420); },
    start: (t: number) => [72, 75, 79, 84].forEach((m, i) => bell(m, t + i * 0.12)),
    time: (t: number) => [0, 0.5, 1].forEach((s) => { bell(84, t + s, 0.9, 0.24); bell(79, t + s + 0.22, 0.9, 0.22); }),
    tick: (t: number) => note(1200, t, 0.05, 0.12, 'square'),
    roll: (t: number) => { for (let i = 0; i < 26; i++) { const s = t + i * 0.055; hush(s, 0.07, 0.12 + i * 0.012, 260, 180); note(95, s, 0.06, 0.1 + i * 0.007, 'sine', 70); } },
    green: (t: number) => { note(160, t, 0.18, 0.3, 'square', 420); [72, 76, 79, 84, 88].forEach((m, i) => bell(m, t + 0.15 + i * 0.09, 1.5, 0.22)); },
    snow: (t: number) => { hush(t, 0.4, 0.3, 900, 250); [60, 59, 58, 53].forEach((m, i) => note(hz(m), t + 0.25 + i * 0.22, i === 3 ? 0.7 : 0.2, 0.2, 'triangle', hz(m) * 0.94)); },
    away: (t: number) => [72, 75, 74, 71, 72, 67, 63, 60].forEach((m, i) => note(hz(m), t + i * 0.13, 0.16, 0.24, 'triangle')),
    cheer: (t: number) => { [67, 72, 76, 79, 84, 79, 84].forEach((m, i) => bell(m, t + i * 0.12, 1.3, 0.2)); },
    pop: (t: number) => note(520, t, 0.12, 0.2, 'sine', 880),
  };
  return {
    wake,
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private window */ }
      if (on) wake(); else void context?.suspend();
      return on;
    },
    /** People are giving clues: the music all but stops. */
    quieten(quiet: boolean) { if (context) music.gain.setTargetAtTime(quiet ? 0.0001 : 0.4, context.currentTime, 0.4); },
    play(name: keyof typeof make, after = 0) { if (on && context?.state === 'running') make[name](context.currentTime + 0.01 + after); },
  };
}
export type SoundName = Parameters<ReturnType<typeof createSound>['play']>[0];
