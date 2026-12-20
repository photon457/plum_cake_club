// Every sound in Chrillion is made in code with the Web Audio API: a music box, bells and wind. No recordings.
// The tunes are old enough to belong to everyone: Deck the Halls, Jingle Bells and Silent Night.

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface Tune { pace: number; bar: number; notes: [number, number][]; chords: string }
const DECK: [number, number][] = [[79, 1.5], [77, 0.5], [76, 1], [74, 1], [72, 1], [74, 1], [76, 1], [72, 1], [74, 0.5], [76, 0.5], [77, 0.5], [74, 0.5], [76, 1.5], [74, 0.5], [72, 1], [71, 1], [72, 2]];
const HUSH: [number, number][] = [[79, 1.5], [81, 0.5], [79, 1], [76, 3]];
const CALM: [number, number][] = [[81, 2], [81, 1], [84, 1.5], [83, 0.5], [81, 1], ...HUSH];
/** The tune changes on the way up. `chords` has one letter for every `bar` beats. */
const TUNES: Record<'low' | 'sleigh' | 'space', Tune> = {
  low: {
    pace: 0.56, bar: 2, chords: 'CCCCGCGCCCCCGCGCGGCGCGDGCCCCFCGC',
    notes: [...DECK, ...DECK, [74, 1.5], [76, 0.5], [77, 1], [74, 1], [76, 1.5], [77, 0.5], [79, 1], [74, 1], [76, 0.5], [78, 0.5], [79, 1], [81, 0.5], [83, 0.5], [84, 1], [83, 1], [81, 1], [79, 2],
      ...DECK.slice(0, 8), [81, 0.5], [81, 0.5], [81, 0.5], [81, 0.5], [79, 1.5], [77, 0.5], [76, 1], [74, 1], [72, 2]],
  },
  sleigh: {
    pace: 0.42, bar: 4, chords: 'CCCCFCDGCCCCFCGC',
    notes: [[76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4], [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
      [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4], [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [79, 1], [79, 1], [77, 1], [74, 1], [72, 4]],
  },
  space: {
    pace: 0.62, bar: 3, chords: 'CCCCGGCCFFCCFFCCGGCCCGCC',
    notes: [...HUSH, ...HUSH, [86, 2], [86, 1], [83, 3], [84, 2], [84, 1], [79, 3], ...CALM, ...CALM, [86, 2], [86, 1], [89, 1.5], [86, 0.5], [83, 1], [84, 3], [88, 3], [84, 1.5], [79, 0.5], [76, 1], [79, 1.5], [77, 0.5], [74, 1], [72, 6]],
  },
};
const CHORD: Record<string, number[]> = { C: [48, 55, 64], F: [53, 57, 60], G: [43, 59, 62], D: [50, 57, 66] };
export const tunes = TUNES; // for the test

const KEY = 'chrillion-sound';

export function createSound() {
  let on = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
  let context: AudioContext | undefined, master: GainNode, music: GainNode, noise: AudioBuffer;
  let mood: keyof typeof TUNES = 'low';
  let next = 0, at = 0, beat = 0, tune = TUNES.low;

  /** Browsers allow sound only after a tap or a key, so this is called from those. */
  function wake() {
    if (!on) return;
    if (!context) {
      context = new AudioContext();
      master = context.createGain(); master.gain.value = 0.55; master.connect(context.destination);
      music = context.createGain(); music.gain.value = 0.5; music.connect(master);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      next = context.currentTime + 0.4;
      setInterval(play, 200);
    }
    if (context.state === 'suspended' && !document.hidden) void context.resume();
  }

  function note(freq: number, start: number, length: number, volume: number, type: OscillatorType = 'sine', to: AudioNode = master, slide = freq, soft = 0.004) {
    const osc = context!.createOscillator(), gain = context!.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, start);
    if (slide !== freq) osc.frequency.exponentialRampToValueAtTime(slide, start + length);
    gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + soft); gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(to); osc.start(start); osc.stop(start + length + 0.05);
  }
  /** A struck metal tongue: a music box, or a bell when long. */
  function chime(midi: number, start: number, length: number, volume: number, to: AudioNode = master) {
    const f = hz(midi);
    note(f, start, length, volume, 'sine', to); note(f * 2.76, start, length * 0.4, volume * 0.28, 'sine', to); note(f * 5.4, start, length * 0.16, volume * 0.14, 'sine', to);
  }
  function wind(start: number, length: number, volume: number, from: number, to: number, q = 1.4) {
    const source = context!.createBufferSource(), band = context!.createBiquadFilter(), gain = context!.createGain();
    source.buffer = noise; source.loop = true; band.type = 'bandpass'; band.Q.value = q;
    band.frequency.setValueAtTime(from, start); band.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + length * 0.4); gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(band).connect(gain).connect(master); source.start(start, Math.random() * 0.5); source.stop(start + length + 0.05);
  }
  const jingle = (start: number, times: number, volume: number, to: AudioNode = master) => {
    for (let i = 0; i < times; i++) for (const f of [5200, 6700, 8100]) note(f * (0.98 + Math.random() * 0.04), start + i * 0.14, 0.09, volume, 'triangle', to);
  };

  /** Queues the music a little ahead, so it never stumbles. */
  function play() {
    if (!context || context.state !== 'running') return;
    if (next < context.currentTime) next = context.currentTime + 0.1; // the tab was asleep
    while (next < context.currentTime + 0.7) {
      const [midi, beats] = tune.notes[at];
      chime(midi + 12, next, 1.5, 0.1, music);
      for (let b = Math.ceil(beat - 1e-6); b < beat + beats - 1e-6; b++) {
        const when = next + (b - beat) * tune.pace, chord = CHORD[tune.chords[Math.floor(b / tune.bar)]] ?? CHORD.C;
        if (b % tune.bar === 0) note(hz(chord[0]), when, tune.pace * tune.bar * 1.1, 0.1, 'triangle', music, undefined, 0.03);
        else note(hz(chord[1 + (b % 2)]), when, tune.pace * 1.6, 0.05, 'triangle', music, undefined, 0.02);
        if (tune === TUNES.sleigh) jingle(when, 1, 0.006, music);
      }
      next += beats * tune.pace; beat += beats;
      if (++at === tune.notes.length) { at = 0; beat = 0; next += tune.pace * 2; tune = TUNES[mood]; }
    }
  }
  const now = () => context!.currentTime + 0.01;
  const ready = () => Boolean(on && context?.state === 'running');

  document.addEventListener('visibilitychange', () => { if (context) void (document.hidden || !on ? context.suspend() : context.resume()); });

  return {
    wake,
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private window */ }
      if (on) wake(); else void context?.suspend();
      return on;
    },
    /** The tune follows the climb; it changes when the one playing ends. */
    height(metres: number) { mood = metres < 2000 ? 'low' : metres < 3800 ? 'sleigh' : 'space'; },
    /** Softer music while thinking. */
    quieten(quiet: boolean) { if (context) music.gain.setTargetAtTime(quiet ? 0.22 : 0.5, context.currentTime, 0.5); },
    question() { if (ready()) { const t = now(); chime(76, t, 0.7, 0.16); chime(83, t + 0.12, 1, 0.16); } },
    tick(last: number) { if (ready()) { const t = now(); note(last <= 2 ? 1450 : 1150, t, 0.06, 0.16, 'square'); note(260, t, 0.08, 0.2, 'triangle'); } },
    lantern(lit: boolean) { if (ready()) { const t = now(); wind(t, 0.35, 0.3, 2600, 700); if (lit) { note(330, t + 0.15, 0.5, 0.14, 'triangle', undefined, 660); chime(88, t + 0.4, 1, 0.14); } } },
    send() { if (ready()) wind(now(), 0.3, 0.18, 500, 2400); },
    wrong() { if (ready()) { const t = now(); note(196, t, 0.22, 0.26, 'triangle', undefined, 150); note(156, t + 0.16, 0.34, 0.26, 'triangle', undefined, 104); } },
    /** The rank's own call, and wind that lasts as long as the rise. */
    rank(id: string, gained: number) {
      if (!ready()) return;
      const t = now();
      if (gained) wind(t, 0.7 + gained / 90, 0.24, 300, 900 + gained * 22);
      if (id === 'coal') { note(90, t, 0.4, 0.55, 'sine', undefined, 45); note(130, t + 0.13, 0.3, 0.3, 'triangle', undefined, 60); }
      if (id === 'tinsel') [79, 84].forEach((m, i) => chime(m, t + i * 0.1, 0.6, 0.18));
      if (id === 'cane') [76, 79, 84].forEach((m, i) => chime(m, t + i * 0.1, 0.8, 0.19));
      if (id === 'bell') { [72, 79, 84, 88].forEach((m, i) => chime(m, t + i * 0.12, 1.4, 0.2)); chime(60, t + 0.5, 2.6, 0.26); }
      if (id === 'sleigh') { jingle(t, 12, 0.03); [72, 76, 79, 84, 88, 91].forEach((m, i) => chime(m, t + i * 0.11, 1.4, 0.2)); }
      if (id === 'chrillion') {
        [72, 76, 79, 84, 88, 91, 96, 100].forEach((m, i) => chime(m, t + i * 0.075, 1.7, 0.2));
        for (const m of [60, 67, 72, 76, 79]) for (const off of [-5, 5]) note(hz(m) * 2 ** (off / 1200), t + 0.6, 2.8, 0.055, 'sawtooth', undefined, undefined, 0.2);
        jingle(t + 0.6, 16, 0.025); [48, 60].forEach((m) => chime(m, t + 0.6, 3.4, 0.3));
      }
    },
    /** A friend has finished, arrived, or rung their bell. */
    pop() { if (ready()) note(520, now(), 0.12, 0.2, 'sine', undefined, 880); },
    ring(k: number) { if (ready()) { const t = now(); chime([84, 79, 86, 81, 88, 76, 91, 83][k % 8], t, 1.2, 0.22); jingle(t, 4, 0.02); } },
    /** Santa's harness bells, trotting, for as long as he is in the air. */
    sleigh(seconds: number) {
      if (!ready()) return;
      const t = now();
      wind(t, seconds, 0.12, 500, 1500);
      for (let s = 0; s < seconds; s += 0.42) jingle(t + s, 2, 0.022);
    },
    land() { if (ready()) { const t = now(); note(120, t, 0.35, 0.4, 'sine', undefined, 52); wind(t, 0.6, 0.26, 1800, 400); jingle(t + 0.05, 5, 0.03); } },
    /** "We wish you a merry Christmas", the first line. */
    merry() {
      if (!ready()) return;
      const start = now() + 0.35, beat = 0.3;
      let at = 0;
      for (const [midi, beats] of [[67, 1], [72, 1], [72, 0.5], [74, 0.5], [72, 0.5], [71, 0.5], [69, 1], [69, 1], [69, 1], [74, 1], [74, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [71, 1], [67, 2]]) {
        chime(midi + 12, start + at * beat, 1.3, 0.17);
        at += beats;
      }
      [[1, 48], [4, 53], [7, 50], [10, 55]].forEach(([b, midi]) => note(hz(midi), start + b * beat, beat * 3, 0.16, 'triangle', undefined, undefined, 0.03));
    },
    finish(height: number) {
      if (!ready()) return;
      const t = now(), run = [67, 72, 76, 79, 84, 88, 91, 96].slice(0, 4 + Math.round(Math.min(1, height / 7000) * 4));
      run.forEach((m, i) => chime(m, t + i * 0.13, 1.6, 0.22));
      const end = t + run.length * 0.13; for (const m of [60, 64, 67, 72]) chime(m, end, 3, 0.16); jingle(end, 10, 0.025);
    },
  };
}
