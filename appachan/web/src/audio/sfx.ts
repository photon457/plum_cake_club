// Effects are made in code with the Web Audio API. The night, the cats and the carols are free recordings,
// listed with their sources in public/sounds/CREDITS.md.

/**
 * Recordings that replace a made-up sound of the same name; one is picked at random each time.
 * A new carol is just another file here, e.g. your own family singing in Malayalam.
 */
export const RECORDED: Record<string, { files: string[]; gain: number; far?: boolean }> = {
  meow: { files: ['meow-0', 'meow-1', 'meow-2'], gain: 0.9 },
  carol: { files: ['carol-bengaluru', 'carol-nowell'], gain: 0.9 },
  bells: { files: ['bells'], gain: 0.8 },
  // Out in the village: quiet, and muffled by the walls when you are indoors.
  tomcat: { files: ['tomcat'], gain: 0.28, far: true },
  owl: { files: ['owl'], gain: 0.25, far: true },
  dogs: { files: ['dogs'], gain: 0.4, far: true },
  bell: { files: ['bell'], gain: 0.3, far: true },
  distantCarol: { files: ['carol-far'], gain: 0.4, far: true },
};
export const NIGHT = 'night';
const soundUrl = (file: string) => `${import.meta.env.BASE_URL}sounds/${file}.mp3`;

export function createSfx() {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0.5;
  master.connect(context.destination);

  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  let loudUntil = 0; // while our own speakers are loud, the mic should not count them
  let muted = false;

  const clips = new Map<string, Promise<AudioBuffer>>();
  const load = (url: string) => {
    let clip = clips.get(url);
    if (!clip) {
      clip = fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }).then((b) => context.decodeAudioData(b));
      clip.catch(() => clips.delete(url)); // try again next time
      if (!url.startsWith('data:')) clips.set(url, clip); // live replies are played once
    }
    return clip;
  };
  let talking: AudioBufferSourceNode | null = null;
  let asked = 0;

  function envelope(at: number, length: number, volume: number, pan: number) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + Math.min(0.02, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const side = context.createStereoPanner();
    side.pan.value = pan;
    gain.connect(side).connect(master);
    return gain;
  }

  function tone(freq: number, length: number, volume: number, { delay = 0, type = 'sine' as OscillatorType, to = freq, pan = 0 } = {}) {
    const at = context.currentTime + delay;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(envelope(at, length, volume, pan));
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  function hiss(length: number, volume: number, freq: number, { delay = 0, filter = 'bandpass' as BiquadFilterType, q = 1, pan = 0 } = {}) {
    const at = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = filter;
    band.frequency.value = freq;
    band.Q.value = q;
    source.connect(band).connect(envelope(at, length, volume, pan));
    source.start(at, Math.random() * 0.5);
    source.stop(at + length + 0.05);
  }

  // ----- Choir and film music -----
  // "Silent Night" (public domain, 1818) in G, in eighth-note units of a 6/8 bar. [melody Hz, third below Hz, units]
  const SONG: [number, number, number][] = [
    [392, 330, 3], [440, 370, 1], [392, 330, 2], [330, 262, 6],
    [392, 330, 3], [440, 370, 1], [392, 330, 2], [330, 262, 6],
    [587, 494, 4], [587, 494, 2], [494, 392, 6],
    [523, 440, 4], [523, 440, 2], [392, 330, 6],
    [440, 349, 4], [440, 349, 2], [523, 440, 3], [494, 392, 1], [440, 349, 2],
    [392, 330, 3], [440, 370, 1], [392, 330, 2], [330, 262, 6],
  ];

  /** One sung "aah": two slightly detuned saws with vibrato, shaped like a vowel. */
  function aah(freq: number, at: number, length: number, volume: number, pan: number, dest: AudioNode, dark = 1) {
    const env = context.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.09);
    env.gain.setValueAtTime(volume * 0.85, at + Math.max(0.1, length - 0.18));
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const lowpass = context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1500 * dark;
    const vowel = context.createBiquadFilter();
    vowel.type = 'peaking';
    vowel.frequency.value = 850;
    vowel.gain.value = 7;
    vowel.Q.value = 1.2;
    const side = context.createStereoPanner();
    side.pan.value = pan;
    lowpass.connect(vowel).connect(env).connect(side).connect(dest);
    const vibrato = context.createOscillator();
    vibrato.frequency.value = 5.2 + Math.random() * 0.8;
    const depth = context.createGain();
    depth.gain.value = freq * 0.007;
    vibrato.connect(depth);
    for (const cents of [-7, 6]) {
      const osc = context.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = cents;
      depth.connect(osc.frequency);
      osc.connect(lowpass);
      osc.start(at);
      osc.stop(at + length + 0.05);
    }
    vibrato.start(at);
    vibrato.stop(at + length + 0.05);
  }

  /** Sings bars of the carol (a bar is six units). Children on the tune, a second voice a third below. */
  function sing(start: number, unit: number, volume: number, pan: number, dest: AudioNode, fromBar = 0, bars = 24, dark = 1) {
    let at = start;
    let bar = 0;
    let units = 0;
    for (const [melody, harmony, length] of SONG) {
      if (bar >= fromBar && bar < fromBar + bars) {
        aah(melody * (1 + 0.0), at, length * unit * 0.96, volume, pan - 0.15, dest, dark);
        aah(melody * 2, at, length * unit * 0.96, volume * 0.28, pan + 0.1, dest, dark);
        aah(harmony, at + 0.02, length * unit * 0.96, volume * 0.55, pan + 0.2, dest, dark);
        at += length * unit;
      }
      units += length;
      if (units % 6 === 0) bar++;
    }
  }

  function pluck(freq: number, at: number, volume: number, dest: AudioNode) {
    const env = context.createGain();
    env.gain.setValueAtTime(volume, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
    const lowpass = context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1800, at);
    lowpass.frequency.exponentialRampToValueAtTime(380, at + 1.5);
    lowpass.connect(env).connect(dest);
    for (const [ratio, level] of [[1, 1], [2, 0.5], [3.01, 0.25]]) {
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq * ratio;
      const g = context.createGain();
      g.gain.value = level;
      osc.connect(g).connect(lowpass);
      osc.start(at);
      osc.stop(at + 2.3);
    }
  }

  function glockenspiel(freq: number, at: number, volume: number, pan: number, dest: AudioNode) {
    const side = context.createStereoPanner();
    side.pan.value = pan;
    side.connect(dest);
    for (const [ratio, level, length] of [[1, 1, 1.8], [2.76, 0.3, 0.7], [5.4, 0.12, 0.3]]) {
      const env = context.createGain();
      env.gain.setValueAtTime(volume * level, at);
      env.gain.exponentialRampToValueAtTime(0.0001, at + length);
      const osc = context.createOscillator();
      osc.frequency.value = freq * ratio;
      osc.connect(env).connect(side);
      osc.start(at);
      osc.stop(at + length + 0.05);
    }
  }

  let filmBus: GainNode | null = null;
  /** The opening film's music: a tanpura-like drone, small bells in the pentatonic, and children's voices joining for the carol. */
  function filmMusic(on: boolean, kind: 'intro' | 'outro' = 'intro') {
    if (filmBus) {
      const old = filmBus;
      old.gain.cancelScheduledValues(context.currentTime);
      old.gain.setValueAtTime(old.gain.value, context.currentTime);
      old.gain.linearRampToValueAtTime(0, context.currentTime + 1.2);
      setTimeout(() => old.disconnect(), 1500);
      filmBus = null;
    }
    if (!on) return;
    const bus = context.createGain();
    bus.gain.value = 1;
    bus.connect(master);
    filmBus = bus;
    const t0 = context.currentTime + 0.15;
    // Drone on G and D, swelling in.
    for (const freq of [98, 147]) {
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = context.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 5);
      osc.connect(g).connect(bus);
      osc.start(t0);
      osc.stop(t0 + 46);
    }
    // Tanpura: Pa Sa Sa low-Sa, over and over.
    const strings = [147, 196, 196, 98];
    for (let k = 0; k < 62; k++) pluck(strings[k % 4], t0 + 0.4 + k * 0.72, 0.06, bus);
    // Bells, sparse and never quite regular.
    const pentatonic = [784, 880, 988, 1175, 1319, 1568];
    for (let k = 0; k < 24; k++) glockenspiel(pentatonic[(k * 5 + (k >> 2)) % pentatonic.length], t0 + 1 + k * 1.75 + (k % 3) * 0.2, 0.035, ((k * 37) % 100) / 100 * 1.2 - 0.6, bus);
    // The children arrive for the carol scene and sing to the end.
    const choirAt = kind === 'outro' ? 0.4 : 14;
    sing(t0 + choirAt, kind === 'outro' ? 0.3 : 0.335, kind === 'outro' ? 0.075 : 0.06, 0, bus);
    // A soft low drum on each bar once they sing.
    for (let bar = 0; bar < 12; bar++) {
      const at = t0 + choirAt + bar * (kind === 'outro' ? 1.8 : 2.01);
      const o = context.createOscillator();
      const g = context.createGain();
      o.frequency.setValueAtTime(110, at);
      o.frequency.exponentialRampToValueAtTime(48, at + 0.2);
      g.gain.setValueAtTime(0.09, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      o.connect(g).connect(bus);
      o.start(at);
      o.stop(at + 0.35);
    }
  }

  type Sound = (volume: number, pan: number) => void;
  const metal = (base: number): Sound => (v, pan) => {
    for (let hit = 0; hit < 4; hit++) {
      for (const ratio of [1, 2.76, 5.4]) tone(base * ratio * (1 + Math.random() * 0.2), 0.4 / ratio + 0.1, v * 0.25, { delay: hit * 0.09, pan });
    }
  };
  const thumps: Sound = (v, pan) => {
    for (let i = 0; i < 5; i++) hiss(0.09, v, 350 + Math.random() * 500, { delay: i * 0.08 + Math.random() * 0.03, pan });
  };

  const sounds: Record<string, Sound> = {
    step: (v, pan) => hiss(0.07, v * 0.5, 240, { filter: 'lowpass', pan }),
    tumblers: metal(620),
    tin: metal(380),
    chairs: thumps,
    chappals: (v, pan) => { hiss(0.08, v, 900, { pan }); hiss(0.1, v, 500, { delay: 0.12, pan }); },
    slap: (v, pan) => hiss(0.12, v, 1400, { q: 0.7, pan }),
    scraper: (v, pan) => { metal(900)(v * 0.6, pan); tone(700, 0.35, v * 0.4, { type: 'sawtooth', to: 1100, pan }); },
    door: (v, pan) => tone(150, 0.7, v * 0.35, { type: 'sawtooth', to: 390, pan }),
    locked: (v, pan) => { tone(180, 0.08, v, { type: 'square', pan }); tone(150, 0.08, v, { type: 'square', delay: 0.12, pan }); },
    key: (v) => [1900, 2400, 2100].forEach((f, i) => tone(f, 0.12, v * 0.4, { delay: i * 0.06 })),
    cake: (v) => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, v * 0.5, { delay: i * 0.09, type: 'triangle' })),
    bark: (v, pan) => {
      for (const delay of [0, 0.28, 0.8, 1.08]) {
        tone(520, 0.16, v * 0.6, { type: 'sawtooth', to: 210, delay, pan });
        hiss(0.12, v * 0.5, 800, { delay, pan });
      }
    },
    meow: (v, pan) => { tone(650, 0.25, v * 0.4, { to: 980, type: 'triangle', pan }); tone(980, 0.4, v * 0.4, { to: 520, type: 'triangle', delay: 0.23, pan }); },
    giggle: (v, pan) => [0, 1, 2, 3].forEach((i) => tone(750 + (i % 2) * 180, 0.1, v * 0.4, { delay: i * 0.11, pan })),
    yell: (v, pan) => tone(700, 0.9, v * 0.7, { type: 'sawtooth', to: 950, pan }),
    ghost: (v) => { tone(220, 4, v * 0.3, { to: 440 }); tone(233, 4, v * 0.3, { to: 300 }); hiss(3, v * 0.2, 600, { q: 8 }); },
    powerCut: (v) => { tone(300, 1.2, v * 0.6, { to: 40, type: 'sawtooth' }); },
    bells: (v) => {
      for (let i = 0; i < 8; i++) for (const r of [1, 2.4, 3.9]) tone(330 * r, 2.2 / r + 0.3, v * 0.25, { delay: i * 1.3 });
    },
    phone: (v, pan) => {
      for (let i = 0; i < 10; i++) tone(i % 2 ? 950 : 750, 0.09, v * 0.3, { delay: i * 0.1 + (i > 4 ? 0.5 : 0), type: 'square', pan });
    },
    // Carol singers at the gate: the whole song, sung by a crowd of children.
    carol: (v) => sing(context.currentTime + 0.05, 0.28, v * 0.07, 0, master),
    alarm: (v) => [880, 660, 880, 660].forEach((f, i) => tone(f, 0.25, v * 0.5, { delay: i * 0.22, type: 'square' })),
    win: (v) => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, v * 0.6, { delay: i * 0.14, type: 'triangle' })),
    lose: (v) => [330, 311, 294, 196].forEach((f, i) => tone(f, 0.5, v * 0.5, { delay: i * 0.3, type: 'sawtooth' })),
    snore: (v, pan) => { hiss(1.3, v * 0.5, 170, { filter: 'lowpass', q: 6, pan }); hiss(1.1, v * 0.15, 700, { delay: 1.6, pan }); },
    // The village at night, far away. These stand in if the recordings cannot be loaded.
    bell: (v) => { tone(660, 1.8, v * 0.07, { pan: -0.4, to: 650 }); tone(1320, 1.1, v * 0.025, { pan: -0.4 }); },
    owl: (v) => { tone(430, 0.35, v * 0.06, { to: 380, pan: -0.7 }); tone(400, 0.5, v * 0.06, { delay: 0.5, to: 340, pan: -0.7 }); },
    // Far away: the first four bars from the church, muffled.
    distantCarol: (v) => sing(context.currentTime + 0.05, 0.4, v * 0.03, 0.7, master, 0, 4, 0.45),
    switch: (v, pan) => { tone(1800, 0.02, v * 0.35, { type: 'square', pan }); tone(900, 0.03, v * 0.3, { delay: 0.06, type: 'square', pan }); },
    fuse: (v) => { tone(140, 0.12, v * 0.7, { to: 60 }); hiss(0.4, v * 0.3, 90, { filter: 'lowpass', delay: 0.05 }); tone(120, 1.2, v * 0.08, { delay: 0.15, to: 40 }); },
    thunder: (v) => { hiss(2.2, v * 0.5, 120, { filter: 'lowpass', q: 4 }); hiss(1.2, v * 0.3, 300, { delay: 0.3, filter: 'lowpass' }); },
    heart: (v) => { tone(62, 0.13, v * 0.6, { to: 42 }); tone(56, 0.15, v * 0.45, { delay: 0.2, to: 38 }); },
    crunch: (v) => { hiss(0.07, v * 0.5, 2600, { q: 2 }); hiss(0.07, v * 0.4, 3400, { delay: 0.11, q: 2 }); },
    rooster: (v) => [600, 800, 700, 500].forEach((f, i) => tone(f, 0.4, v * 0.5, { delay: i * 0.32, to: f * 1.3, type: 'sawtooth' })),
  };
  const QUIET = new Set(['step', 'snore', 'heart', 'thunder', 'crunch', 'bell', 'owl', 'dogs', 'tomcat', 'distantCarol', 'giggle', 'key']);

  // The hum of the ceiling fans; it stops in a power cut.
  const fan = context.createOscillator();
  const fanGain = context.createGain();
  fan.frequency.value = 58;
  fanGain.gain.value = 0.05;
  fan.connect(fanGain).connect(master);
  fan.start();

  // Rain on the tiles: a soft, low hiss that fades in and out.
  const rainGain = context.createGain();
  rainGain.gain.value = 0;
  const rainSource = context.createBufferSource();
  rainSource.buffer = noise;
  rainSource.loop = true;
  const rainFilter = context.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 2200;
  rainSource.connect(rainFilter).connect(rainGain).connect(master);
  rainSource.start();

  // Everything outside comes through one filter, so stepping indoors muffles the whole night.
  const outdoors = context.createBiquadFilter();
  outdoors.type = 'lowpass';
  outdoors.frequency.value = 12000;
  const outdoorsGain = context.createGain();
  outdoors.connect(outdoorsGain).connect(master);

  // Frogs and crickets, all night. The file holds a little more than one lap, so the loop has no gap or click.
  load(soundUrl(NIGHT)).then((buffer) => {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 3.2;
    source.loopEnd = 43.2;
    gain.gain.value = 0.5;
    source.connect(gain).connect(outdoors);
    source.start();
  }).catch((error) => console.warn('Night sounds missing', error));

  async function playRecording({ files, gain: level, far }: (typeof RECORDED)[string], volume: number, pan: number, quiet: boolean) {
    const buffer = await load(soundUrl(files[Math.floor(Math.random() * files.length)]));
    const source = context.createBufferSource();
    const gain = context.createGain();
    const side = context.createStereoPanner();
    source.buffer = buffer;
    gain.gain.value = volume * level;
    side.pan.value = pan;
    source.connect(gain).connect(side).connect(far ? outdoors : master);
    source.start();
    if (!muted && !quiet && volume > 0.3) loudUntil = Math.max(loudUntil, performance.now() + Math.min(buffer.duration, 1.5) * 1000);
  }

  return {
    play(name: string, volume = 1, pan = 0) {
      if (volume < 0.02) return;
      const side = Math.max(-1, Math.min(1, pan));
      const synth = () => {
        sounds[name]?.(volume, side);
        if (!muted && !QUIET.has(name) && volume > 0.3) loudUntil = Math.max(loudUntil, performance.now() + 900);
      };
      if (RECORDED[name]) playRecording(RECORDED[name], volume, side, QUIET.has(name)).catch(synth);
      else synth();
    },
    /** Indoors, the night outside is quieter and duller. */
    indoors(inside: boolean) {
      outdoors.frequency.setTargetAtTime(inside ? 1800 : 12000, context.currentTime, 0.25);
      outdoorsGain.gain.setTargetAtTime(inside ? 0.6 : 1, context.currentTime, 0.25);
    },
    /** Fetches recordings ahead of time so they play without a delay. */
    preload(urls: string[]) { for (const url of [...urls, ...Object.values(RECORDED).flatMap((r) => r.files.map(soundUrl))]) load(url).catch((error) => console.warn('Recording missing', error)); },
    /** Plays a recorded line, cutting off the one before. Resolves when it ends; rejects if it cannot be played. */
    async voice(url: string, volume: number, pan = 0) {
      const mine = ++asked;
      const buffer = await load(url);
      if (mine !== asked) return; // a newer line was asked for while this one loaded
      talking?.stop();
      const source = context.createBufferSource();
      const gain = context.createGain();
      const side = context.createStereoPanner();
      source.buffer = buffer;
      gain.gain.value = volume * 1.6; // the master is at half, and speech must sit above the effects
      side.pan.value = Math.max(-1, Math.min(1, pan));
      source.connect(gain).connect(side).connect(master);
      talking = source;
      if (!muted) loudUntil = Math.max(loudUntil, performance.now() + buffer.duration * 1000 + 200);
      await new Promise<void>((resolve) => { source.onended = () => resolve(); source.start(); });
    },
    /** Says text with the browser's own voice, for lines that have no recording. */
    say(text: string, pitch: number, volume: number, onEnd?: () => void) {
      if (muted || !('speechSynthesis' in window) || volume < 0.1) return;
      const line = new SpeechSynthesisUtterance(text);
      line.lang = 'en-IN';
      line.pitch = pitch;
      line.volume = Math.min(1, volume);
      if (onEnd) line.onend = onEnd;
      speechSynthesis.cancel();
      speechSynthesis.speak(line);
      loudUntil = performance.now() + 1500;
    },
    film: filmMusic,
    rain(on: boolean) { rainGain.gain.setTargetAtTime(on ? 0.14 : 0, context.currentTime, 0.9); },
    fan(on: boolean) { fanGain.gain.value = on ? 0.05 : 0; },
    speaking: () => performance.now() < loudUntil,
    resume: () => context.resume(),
    toggleMute() {
      muted = !muted;
      master.gain.value = muted ? 0 : 0.5;
      if (muted) speechSynthesis.cancel();
      return muted;
    },
  };
}

export type Sfx = ReturnType<typeof createSfx>;
