// One night: movement, noise, hiding, the cake hunt, the family, win and lose.
// Runs on the host only. Pure logic so it can be tested without a browser.
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { type Dog, createDog, updateDog } from './dog';
import { type ActiveEvent, cover, updateEvents } from './events';
import { type Adult, alertTo, canSee, createAdult, goTo, isAwake, updateAdult } from './family';
import { BEDS, PLAYER_START, WIN_RADIUS, distance, isBlocked, levelOf, moveCircle } from './grid';
import { type Kunjumon, createKunjumon, updateKunjumon } from './kunjumon';
import type { Noise } from './noise';
import { NOISY, type NoisyObject, bump, placeObjects } from './objects';
import { HIDE_SPOTS, KEY_SPOTS, PICKUPS, type Pickup, type Spot, TIN_SPOTS } from './spots';

export { HIDE_SPOTS, KEY_SPOTS, PICKUPS, TIN_SPOTS, type Pickup, type Spot };

const JUNK = ['a sewing kit', 'some murukku', 'a pile of old bills', 'old buttons', 'dried chillies'];

/** The goal: back at the gate with the cake. */
export const atGate = (p: Vec2) => levelOf(p) === 0 && distance(p, PLAYER_START) <= WIN_RADIUS;

export const FAMILY_NAMES = { appachan: 'Appachan', ammachi: 'Ammachi', uncle: 'Uncle', aunty: 'Aunty', kuttan: 'Kuttan' };

export type Difficulty = 'easy' | 'normal';

/** Something the screen and speakers should react to. */
export interface Cue { name: string; pos: Vec2; text?: string }

export interface Tin { spot: Spot; hasCake: boolean; junk: string; opened: boolean }

export interface Game {
  seed: number;
  random: () => number;
  time: number;
  player: Vec2;
  facing: number;
  adults: Adult[];
  dog: Dog;
  kunjumon: Kunjumon;
  cat: { pos: Vec2; left: number };
  objects: NoisyObject[];
  events: ActiveEvent[];
  nextEvent: number;
  nextCat: number;
  cues: Cue[];
  cakeChecked: boolean; // Ammachi has gone to look at the tin since waking
  alarmed: boolean;     // she has found it missing
  loudness: number;
  noiseMade: number;    // total, for the star rating
  tins: Tin[];
  key: Spot;
  hasKey: boolean;
  hasCake: boolean;
  chappals: number;
  oil: number;          // oil cans in hand
  bone: number;
  snacks: number;       // eaten, for bonus points
  pickups: Pickup[];
  hiding: Spot | null;
  seenHiding: boolean;  // they watched you get in, so the spot will not save you
  breath: number;       // seconds of silence held while someone is close
  holding: boolean;
  snoring: number;      // seconds of a convincing fake snore while hidden
  clanks: { noise: Noise; left: number }[];
  message: string;
  messageLeft: number;
  over: { win: boolean; reason: string; stars: number } | null;
  say(message: string): void;
  log: string[];                              // what happened, for the diary
  questioning: { reason: string } | null;     // caught and being asked to explain
  excused: boolean;                           // one excuse per night
}

export interface Input { dx: number; dy: number; sneak: boolean; interact: boolean; voice: number; throw?: boolean; aim?: number }

/** Small seeded random number generator (mulberry32), so a seed replays the same house. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed: number, difficulty: Difficulty = 'normal'): Game {
  const random = rng(seed);
  const pull = <T>(pool: T[]) => pool.splice(Math.floor(random() * pool.length), 1)[0];
  // The cake is always upstairs; the other tins are decoys anywhere in the house.
  const upstairs = TIN_SPOTS.filter((s) => s.upstairs);
  const cakeSpot = pull(upstairs);
  const others = TIN_SPOTS.filter((s) => s !== cakeSpot);
  const spots = [cakeSpot, ...Array.from({ length: CONFIG.interact.tins - 1 }, () => pull(others))];
  let junk = 0;

  const adults = [
    createAdult('appachan', BEDS.appachan.floor, CONFIG.appachan.hearing),
    createAdult('ammachi', BEDS.ammachi.floor, CONFIG.ammachi.hearing),
  ];
  if (difficulty === 'normal') {
    adults.push(createAdult('uncle', BEDS.uncle.floor, CONFIG.uncle.hearing), createAdult('aunty', BEDS.aunty.floor, CONFIG.aunty.hearing));
  }
  return {
    seed,
    random,
    time: 0,
    player: { ...PLAYER_START },
    facing: -Math.PI / 2,
    adults,
    dog: createDog(),
    kunjumon: createKunjumon(),
    cat: { pos: { x: 0, y: 0 }, left: 0 },
    tins: spots.map((spot, i) => ({ spot, hasCake: i === 0, junk: i === 0 ? '' : JUNK[junk++ % JUNK.length], opened: false })),
    key: KEY_SPOTS[Math.floor(random() * KEY_SPOTS.length)],
    objects: placeObjects(random),
    events: [],
    nextEvent: CONFIG.events.first,
    nextCat: CONFIG.events.catGap,
    cues: [],
    cakeChecked: false,
    alarmed: false,
    loudness: 0,
    noiseMade: 0,
    hasKey: false,
    hasCake: false,
    chappals: 2,
    oil: 0,
    bone: 0,
    snacks: 0,
    pickups: PICKUPS.map((p) => ({ ...p, taken: false })),
    hiding: null,
    seenHiding: false,
    breath: 0,
    holding: false,
    snoring: 0,
    clanks: [],
    message: "Appachan's plum cake is somewhere upstairs. Creep in and bring it back to the gate.",
    messageLeft: 7,
    over: null,
    log: [],
    questioning: null,
    excused: false,
    say(message) {
      if (this.log.length < 200 && message !== this.message) this.log.push(message);
      this.message = message;
      this.messageLeft = 4;
    },
  };
}

export interface Choice { label: string; run(): void }

function clank(g: Game, loudness: number, name: string, pos: Vec2 = g.player) {
  g.clanks.push({ noise: { pos: { ...pos }, loudness }, left: CONFIG.clank.seconds });
  g.cues.push({ name, pos: { ...pos } });
}

/** What pressing E would do right now: the nearest thing within reach. */
export function choiceAt(g: Game): Choice | null {
  if (g.hiding) return { label: 'come out', run: () => { g.hiding = null; g.seenHiding = false; } };

  const options: (Choice & { d: number })[] = [];
  const add = (pos: Vec2, label: string, run: () => void) => {
    const d = distance(g.player, pos);
    if (d <= CONFIG.interact.reach) options.push({ d, label, run });
  };

  for (const p of g.pickups) {
    if (p.taken) continue;
    add(p.pos, `take ${p.name}`, () => {
      p.taken = true;
      if (p.kind === 'oil') { g.oil++; g.say('Oil for the creaky doors. Press E beside one.'); }
      else if (p.kind === 'bone') { g.bone++; g.say('A chicken bone. Kuttan will love it.'); }
      else {
        g.snacks++;
        clank(g, CONFIG.clank.snack, 'crunch');
        g.say('Crunch! Delicious… and a little loud.');
      }
    });
  }
  if (g.oil > 0) {
    for (const o of g.objects) {
      if (o.kind === 'door' && !o.oiled) {
        add(o.pos, 'oil the creaky door', () => { o.oiled = true; g.oil--; g.say('Silent as a shadow now.'); });
      }
    }
  }
  if (g.bone > 0 && g.dog.chewing === 0) {
    add(g.dog.pos, 'give Kuttan the bone', () => {
      g.bone--;
      g.dog.chewing = CONFIG.kuttan.chewSeconds;
      g.dog.barking = 0;
      g.say('Kuttan is happily chewing. He will not bark for a while.');
    });
  }
  if (g.kunjumon.wanting > 0) {
    add(g.kunjumon.pos, 'give Kunjumon a slice', () => {
      g.kunjumon.fed = true;
      g.kunjumon.wanting = 0;
      g.say('Kunjumon is happy. One slice less for you.');
    });
  }
  for (const tin of g.tins) {
    if (tin.opened) continue;
    add(tin.spot.pos, `open the tin ${tin.spot.name}`, () => {
      if (!tin.hasCake) {
        tin.opened = true;
        clank(g, CONFIG.clank.openTin, 'tin');
        g.say(`Just ${tin.junk}.`);
      } else if (!g.hasKey) {
        clank(g, CONFIG.clank.takeKey, 'locked');
        g.say('This tin is locked. It smells of plum cake! Find the key.');
      } else {
        tin.opened = true;
        g.hasCake = true;
        clank(g, CONFIG.clank.unlock, 'cake');
        g.say('You have the cake! Now sneak back out to the gate.');
      }
    });
  }
  if (!g.hasKey) {
    add(g.key.pos, `search ${g.key.name}`, () => {
      g.hasKey = true;
      clank(g, CONFIG.clank.takeKey, 'key');
      g.say('You found the key.');
    });
  }
  for (const spot of HIDE_SPOTS) {
    add(spot.pos, `hide ${spot.name}`, () => {
      g.seenHiding = g.adults.some((a) => canSee(a, g.player));
      g.hiding = spot;
      g.breath = 0;
    });
  }
  return options.sort((a, b) => a.d - b.d)[0] ?? null;
}

/** Throws a chappal the way you are looking. The slap draws everyone to where it lands. */
function throwChappal(g: Game, aim: number) {
  if (!g.chappals || g.hiding) return;
  g.chappals--;
  let land = g.player;
  for (let d = 0.5; d <= CONFIG.chappal.distance; d += 0.25) {
    const p = { x: g.player.x + Math.cos(aim) * d, y: g.player.y + Math.sin(aim) * d };
    if (isBlocked(p.x, p.y)) break;
    land = p;
  }
  clank(g, CONFIG.chappal.loudness, 'slap', land);
}

const end = (g: Game, win: boolean, reason: string) => {
  const stars = !win ? 0 : 1 + Number(g.noiseMade < 12) + Number(g.time < CONFIG.round.seconds / 2);
  g.over = { win, reason, stars };
  g.cues.push({ name: win ? 'win' : 'lose', pos: g.player, text: win ? undefined : 'Enthaa ivide?' });
};

function catchPlayer(g: Game, reason: string) {
  if (g.excused) return end(g, false, reason);
  g.questioning = { reason };
  g.log.push(reason);
  g.cues.push({ name: 'voice-ammachi', pos: g.player, text: 'Enthaa ivide? What are you doing here?' });
}

/** Believed: marched back to the gate and the cake is confiscated. Not believed: the night is over. */
export function answerExcuse(g: Game, believed: boolean) {
  if (!g.questioning) return;
  const { reason } = g.questioning;
  g.questioning = null;
  g.excused = true;
  if (!believed) return end(g, false, reason);
  const confiscated = g.tins.find((t) => t.hasCake)!;
  if (g.hasCake) confiscated.opened = false;
  g.hasCake = false;
  g.alarmed = false;
  g.cakeChecked = false;
  g.player = { ...PLAYER_START };
  g.facing = -Math.PI / 2;
  g.hiding = null;
  g.seenHiding = false;
  g.holding = false;
  g.clanks = [];
  g.dog = createDog();
  g.kunjumon.wanting = 0;
  g.adults = g.adults.map((a) => createAdult(a.id, a.bed, a.hearing));
  g.say('Marched back to the gate with a warning. Next time there is no excuse.');
}

export const scoreOf = (g: Game) =>
  g.over?.win ? 1000 + g.over.stars * 200 + g.snacks * 75 + Math.round(CONFIG.round.seconds - g.time) : 0;

/** Before going back to bed, Ammachi looks at the cake. If it is gone, everyone hunts for you. */
function checkCake(g: Game, ammachi: Adult) {
  const spot = g.tins.find((t) => t.hasCake)!.spot.pos;
  if (ammachi.state === 'sleep') g.cakeChecked = false;
  else if (ammachi.state === 'return' && !g.cakeChecked) {
    g.cakeChecked = true;
    alertTo(ammachi, spot);
  }
  if (g.cakeChecked && g.hasCake && !g.alarmed && distance(ammachi.pos, spot) <= CONFIG.interact.reach) {
    g.alarmed = true;
    g.adults.forEach((adult) => alertTo(adult, g.player));
    g.cues.push({ name: 'alarm', pos: ammachi.pos, text: 'Ayyo! The cake is gone!' });
    g.say('Ammachi: "Ayyo! The cake is gone!"');
  }
}

export function stepGame(g: Game, input: Input, dt: number) {
  if (g.over || g.questioning) return;
  g.time += dt;
  g.messageLeft = Math.max(0, g.messageLeft - dt);
  g.cat.left = Math.max(0, g.cat.left - dt);
  if (input.interact) choiceAt(g)?.run();
  if (input.throw) throwChappal(g, input.aim ?? g.facing);

  let moveNoise = 0;
  if (!g.hiding && (input.dx || input.dy)) {
    const speed = input.sneak ? CONFIG.player.sneakSpeed : CONFIG.player.walkSpeed;
    const step = (speed * dt) / Math.hypot(input.dx, input.dy);
    const before = g.player;
    g.player = moveCircle(before, input.dx * step, input.dy * step, CONFIG.player.radius);
    g.facing = Math.atan2(input.dy, input.dx);
    const moved = g.player.x !== before.x || g.player.y !== before.y;
    if (moved && !input.sneak) moveNoise = CONFIG.player.walkNoise * (g.hasCake ? CONFIG.cake.carryNoiseBoost : 1);
  }

  if (!g.hiding) {
    for (const object of bump(g.objects, g.player)) {
      if (object.oiled) continue;
      const { loudness, sneak, message } = NOISY[object.kind];
      const volume = input.sneak ? sneak : loudness;
      if (volume === 0) continue;
      clank(g, volume, object.kind);
      g.say(message);
    }
  }

  updateEvents(g, dt);
  updateKunjumon(g, dt);

  g.clanks = g.clanks.filter((c) => (c.left -= dt) > 0);
  g.loudness = Math.max(moveNoise, input.voice, ...g.clanks.map((c) => c.noise.loudness));
  g.noiseMade += g.loudness * dt;
  const masking = cover(g);
  const noises: Noise[] = g.clanks.map((c) => ({ pos: c.noise.pos, loudness: c.noise.loudness * masking }));
  // A soft snore from a hiding place sounds like someone asleep, so it does not alert anyone.
  const faking = g.holding && input.voice >= CONFIG.breath.snoreMin && input.voice <= CONFIG.breath.snoreMax;
  const own = Math.max(moveNoise, faking ? 0 : input.voice) * masking;
  if (own > 0) noises.push({ pos: g.player, loudness: Math.min(1, own) });

  if (updateDog(g.dog, noises, dt)) {
    g.adults.forEach((adult) => alertTo(adult, g.dog.pos));
    g.cues.push({ name: 'bark', pos: g.dog.pos });
    g.say('BOW WOW! Kuttan woke the house!');
  }

  const hidden = g.hiding !== null && !g.seenHiding;
  for (const adult of g.adults) {
    const before = adult.state;
    // Uncle sleeps on the hall sofa: walk into him and he is up at once.
    if (adult.id === 'uncle' && !isAwake(adult) && !g.hiding && distance(adult.pos, g.player) < CONFIG.uncle.bumpReach) {
      alertTo(adult, g.player);
    }
    const grabbed = updateAdult(adult, g.player, noises, dt, hidden);
    if (before !== adult.state) {
      const line = adult.state === 'chase' ? 'Nilkku! Stop there!' : adult.state === 'search' && before !== 'chase' ? 'Aara athu? Who is there?' : adult.state === 'stir' ? 'Mmm… entha…' : null;
      if (line) g.cues.push({ name: `voice-${adult.id}`, pos: adult.pos, text: line });
    }
    if (grabbed) return catchPlayer(g, `${FAMILY_NAMES[adult.id]} found you.`);
    if (adult.id === 'ammachi') checkCake(g, adult);
  }

  // Hold your breath: with someone close to your hiding place, any sound gives you away.
  g.holding = hidden && g.adults.some((a) => isAwake(a) && levelOf(a.pos) === levelOf(g.player) && distance(a.pos, g.player) <= CONFIG.breath.range);
  if (!g.holding) { g.breath = 0; g.snoring = 0; }
  else {
    // A steady, soft snore passes for someone asleep in the cupboard: the adults give up and go back to bed.
    const snore = input.voice >= CONFIG.breath.snoreMin && input.voice <= CONFIG.breath.snoreMax;
    g.snoring = snore ? g.snoring + dt : 0;
    if (g.snoring >= CONFIG.breath.snoreSeconds) {
      for (const a of g.adults) {
        if (isAwake(a) && levelOf(a.pos) === levelOf(g.player) && distance(a.pos, g.player) <= CONFIG.breath.range * 2) {
          a.state = 'return';
          goTo(a, a.bed);
        }
      }
      g.snoring = 0;
      g.say('Zzz… they think it is Appachan snoring. They go back to bed.');
    } else if (!snore && input.voice > CONFIG.breath.maxNoise || input.voice > CONFIG.breath.snoreMax) {
      return catchPlayer(g, 'They heard you breathing.');
    } else if (!snore && g.breath < CONFIG.breath.seconds) g.breath += dt;
  }

  if (g.hasCake && atGate(g.player)) end(g, true, 'You got the cake out of the compound. Happy Christmas!');
  else if (g.time >= CONFIG.round.seconds) end(g, false, 'The rooster crowed. It is morning.');
}

/** 0..1: how close an awake adult is, for the heartbeat and the camera shake. */
export function tensionOf(g: Game): number {
  let nearest = Infinity;
  for (const a of g.adults) {
    if (isAwake(a) && levelOf(a.pos) === levelOf(g.player)) nearest = Math.min(nearest, distance(a.pos, g.player));
  }
  return Math.max(0, Math.min(1, 1 - nearest / 6));
}

/** 0..1: how strongly you can smell the cake. */
export function smell(g: Game): number {
  const tin = g.tins.find((t) => t.hasCake && !t.opened);
  if (!tin || levelOf(tin.spot.pos) !== levelOf(g.player)) return tin ? 0.05 * Number(levelOf(g.player) === 0) : 0;
  return Math.max(0, 1 - distance(g.player, tin.spot.pos) / CONFIG.cake.smellRange);
}
