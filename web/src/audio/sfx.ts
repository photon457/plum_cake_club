// Every sound is made in code with the Web Audio API, so there are no sound files to license.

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
    // "Silent Night" (public domain) sung by two voices over a drum.
    carol: (v) => {
      const notes: [number, number][] = [[392, 0.9], [440, 0.3], [392, 0.6], [330, 1.8], [392, 0.9], [440, 0.3], [392, 0.6], [330, 1.8], [587, 1.2], [587, 0.6], [494, 1.8], [523, 1.2], [523, 0.6], [392, 1.8]];
      let at = 0;
      for (const [f, length] of notes) {
        tone(f, length, v * 0.3, { delay: at, type: 'triangle' });
        tone(f / 2, length, v * 0.2, { delay: at });
        at += length;
      }
      for (let beat = 0; beat < at; beat += 0.9) tone(90, 0.25, v * 0.6, { delay: beat, to: 45 });
    },
    alarm: (v) => [880, 660, 880, 660].forEach((f, i) => tone(f, 0.25, v * 0.5, { delay: i * 0.22, type: 'square' })),
    win: (v) => [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, v * 0.6, { delay: i * 0.14, type: 'triangle' })),
    lose: (v) => [330, 311, 294, 196].forEach((f, i) => tone(f, 0.5, v * 0.5, { delay: i * 0.3, type: 'sawtooth' })),
    snore: (v, pan) => { hiss(1.3, v * 0.5, 170, { filter: 'lowpass', q: 6, pan }); hiss(1.1, v * 0.15, 700, { delay: 1.6, pan }); },
    cricket: (v) => { for (let i = 0; i < 4; i++) tone(4300, 0.035, v * 0.06, { delay: i * 0.06, pan: 0.6 }); },
    // The village at night, far away: a temple bell, frogs in the paddy, an owl, and a carol from the church.
    bell: (v) => { tone(660, 1.8, v * 0.07, { pan: -0.4, to: 650 }); tone(1320, 1.1, v * 0.025, { pan: -0.4 }); },
    frog: (v) => { for (let i = 0; i < 3; i++) tone(210, 0.09, v * 0.05, { delay: i * 0.14, to: 320, type: 'square', pan: 0.5 }); },
    owl: (v) => { tone(430, 0.35, v * 0.06, { to: 380, pan: -0.7 }); tone(400, 0.5, v * 0.06, { delay: 0.5, to: 340, pan: -0.7 }); },
    distantCarol: (v) => {
      let at = 0;
      for (const [f, length] of [[392, 0.55], [440, 0.2], [392, 0.35], [330, 1.0], [392, 0.55], [440, 0.2], [392, 0.35], [330, 1.0], [587, 0.8], [587, 0.3], [494, 1.0]]) {
        tone(f, length, v * 0.045, { delay: at, type: 'triangle', pan: 0.7 });
        at += length;
      }
    },
    rooster: (v) => [600, 800, 700, 500].forEach((f, i) => tone(f, 0.4, v * 0.5, { delay: i * 0.32, to: f * 1.3, type: 'sawtooth' })),
  };
  const QUIET = new Set(['step', 'snore', 'cricket', 'bell', 'frog', 'owl', 'distantCarol', 'giggle', 'key']);

  // The hum of the ceiling fans; it stops in a power cut.
  const fan = context.createOscillator();
  const fanGain = context.createGain();
  fan.frequency.value = 58;
  fanGain.gain.value = 0.05;
  fan.connect(fanGain).connect(master);
  fan.start();

  return {
    play(name: string, volume = 1, pan = 0) {
      const sound = sounds[name];
      if (!sound || volume < 0.02) return;
      sound(volume, Math.max(-1, Math.min(1, pan)));
      if (!muted && !QUIET.has(name) && volume > 0.3) loudUntil = Math.max(loudUntil, performance.now() + 900);
    },
    /** Fetches recordings ahead of time so they play without a delay. */
    preload(urls: string[]) { for (const url of urls) load(url).catch((error) => console.warn('Voice line missing', error)); },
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
