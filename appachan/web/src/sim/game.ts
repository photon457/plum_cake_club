// One night: movement, noise, hiding, the cake hunt, the family, win and lose, for one to four cousins.
// Runs on the host only; guests keep a mirror of it (net/mirror.ts). Pure logic so it can be tested without a browser.
import type { Appearance } from '../../../shared/appearance';
import type { Vec2 } from '../../../shared/protocol';
import type { LineKey } from '../audio/voices';
import { CONFIG } from '../config';
import { type Dog, createDog, updateDog } from './dog';
import { type ActiveEvent, cover, updateEvents } from './events';
import { type Adult, alertTo, canSee, createAdult, goHome, isAwake, updateAdult } from './family';
import { BEDS, PLAYER_START, WIN_RADIUS, distance, isBlocked, levelOf, moveCircle, shiftLevel } from './grid';
import { type Kunjumon, createKunjumon, updateKunjumon } from './kunjumon';
import type { Noise } from './noise';
import { ROOMS } from './grid';
import { lightsOut, sightOf, updateLights } from './lights';
import { NOISY, type NoisyObject, bump, placeObjects } from './objects';
import { FUSE, HIDE_SPOTS, KEY_SPOTS, PICKUPS, type Pickup, type Spot, TIN_SPOTS } from './spots';

export { HIDE_SPOTS, KEY_SPOTS, PICKUPS, TIN_SPOTS, type Pickup, type Spot };

const JUNK = ['a sewing kit', 'some murukku', 'a pile of old bills', 'old buttons', 'dried chillies'];

/** The goal: back at the gate with the cake. */
export const atGate = (p: Vec2) => levelOf(p) === 0 && distance(p, PLAYER_START) <= WIN_RADIUS;

export const FAMILY_NAMES = { appachan: 'Appachan', ammachi: 'Ammachi', uncle: 'Uncle', aunty: 'Aunty', kuttan: 'Kuttan' };

export type Difficulty = 'easy' | 'normal';

/** Something the screen and speakers should react to. */
export interface Cue { name: string; pos: Vec2; line?: LineKey; by?: string } // by = the cousin who speaks it

export interface Tin { spot: Spot; hasCake: boolean; junk: string; opened: boolean }

export interface Cousin {
  id: string;
  name: string;
  pos: Vec2;
  facing: number;
  warp: number;         // goes up when the host moves them, so a guest's older positions are ignored
  touching: NoisyObject[];
  loudness: number;
  hasCake: boolean;
  chappals: number;
  lamp: boolean;        // the hand lamp is lit: you see, but they see you from further
  oil: number;          // oil cans in hand
  bone: number;
  snoring: number;      // seconds of a convincing fake snore while hidden
  hiding: Spot | null;
  seenHiding: boolean;  // they were watched getting in, so the spot will not save them
  breath: number;       // seconds of silence held while someone is close
  holding: boolean;
  questioning: { reason: string; by: string; left: number } | null; // caught and being asked to explain
  excused: boolean;     // one excuse each per night
  out: boolean;         // sent to bed
  look?: Appearance;    // what they look like; set by the screen, not by the simulation
}

export interface Game {
  seed: number;
  random: () => number;
  time: number;
  me: Cousin;           // the one on this screen
  cousins: Cousin[];    // everyone, the host first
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
  noiseMade: number;    // total, for the star rating
  snacks: number;       // eaten between everyone, for bonus points
  lights: boolean[];    // which rooms have their light on, by place in ROOMS
  fuseOff: boolean;     // the main fuse is pulled: no lights, no fans
  pickups: Pickup[];
  tins: Tin[];
  key: Spot;
  hasKey: boolean;
  clanks: { noise: Noise; left: number; by?: string }[];
  message: string;
  messageLeft: number;
  over: { win: boolean; reason: string; stars: number } | null;
  say(message: string): void;
  log: string[];        // what happened, for the diary
}

export interface Input { dx: number; dy: number; sneak: boolean; interact: boolean; voice: number; throw?: boolean; aim?: number; toggleLamp?: boolean }
/** A guest walks on their own screen and reports where they are. */
export interface GuestInput extends Input { pos: Vec2; facing: number; moving: boolean; warp: number; lamp: boolean }
export const STILL: Input = { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 };

export const createCousin = (id: string, name: string): Cousin => ({
  id, name, pos: { ...PLAYER_START }, facing: -Math.PI / 2, warp: 0, touching: [], loudness: 0, hasCake: false, chappals: 2, lamp: true, oil: 0, bone: 0, snoring: 0,
  hiding: null, seenHiding: false, breath: 0, holding: false, questioning: null, excused: false, out: false,
});

/** Up and about: not in bed and not being questioned. */
export const isActiveCousin = (c: Cousin) => !c.out && !c.questioning;
export const carrier = (g: Game) => g.cousins.find((c) => c.hasCake);
/** "You" when playing alone, otherwise their name, since everyone reads the same messages. */
const who = (g: Game, c: Cousin) => (g.cousins.length > 1 ? c.name : 'You');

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
  const me = createCousin('host', 'You');
  return {
    seed,
    random,
    time: 0,
    me,
    cousins: [me],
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
    noiseMade: 0,
    snacks: 0,
    lights: ROOMS.map(() => false),
    fuseOff: false,
    pickups: PICKUPS.map((p) => ({ ...p, taken: false })),
    hasKey: false,
    clanks: [],
    message: "Appachan's plum cake is somewhere upstairs. Creep in and bring it back to the gate. L switches your lamp. The main fuse is outside, on the east wall.",
    messageLeft: 7,
    over: null,
    log: [],
    say(message) {
      if (this.log.length < 200 && message !== this.message) this.log.push(message);
      this.message = message;
      this.messageLeft = 4;
    },
  };
}

export interface Choice { label: string; run(): void }

function clank(g: Game, c: Cousin, loudness: number, name: string, pos: Vec2 = c.pos, line?: LineKey) {
  g.clanks.push({ noise: { pos: { ...pos }, loudness }, left: CONFIG.clank.seconds, by: c.id });
  g.cues.push({ name, pos: { ...pos }, line, by: c.id });
}

/** What pressing E would do right now: the nearest thing within reach. */
export function choiceAt(g: Game, c: Cousin): Choice | null {
  if (!isActiveCousin(c)) return null;
  if (c.hiding) return { label: 'come out', run: () => { c.hiding = null; c.seenHiding = false; } };

  const options: (Choice & { d: number })[] = [];
  const add = (pos: Vec2, label: string, run: () => void) => {
    const d = distance(c.pos, pos);
    if (d <= CONFIG.interact.reach) options.push({ d, label, run });
  };

  for (const p of g.pickups) {
    if (p.taken) continue;
    add(p.pos, `take ${p.name}`, () => {
      p.taken = true;
      if (p.kind === 'oil') { c.oil++; g.say('Oil for the creaky doors. Press E beside one.'); }
      else if (p.kind === 'bone') { c.bone++; g.say('A chicken bone. Kuttan will love it.'); }
      else {
        g.snacks++;
        clank(g, c, CONFIG.clank.snack, 'crunch');
        g.say('Crunch! Delicious… and a little loud.');
      }
    });
  }
  if (c.oil > 0) {
    for (const o of g.objects) {
      if (o.kind === 'door' && !o.oiled) {
        add(o.pos, 'oil the creaky door', () => { o.oiled = true; c.oil--; g.say('Silent as a shadow now.'); });
      }
    }
  }
  if (c.bone > 0 && g.dog.chewing === 0) {
    add(g.dog.pos, 'give Kuttan the bone', () => {
      c.bone--;
      g.dog.chewing = CONFIG.kuttan.chewSeconds;
      g.dog.barking = 0;
      g.say('Kuttan is happily chewing. He will not bark for a while.');
    });
  }
  if (g.kunjumon.wanting > 0 && c.hasCake) {
    add(g.kunjumon.pos, 'give Kunjumon a slice', () => {
      g.kunjumon.fed = true;
      g.kunjumon.wanting = 0;
      g.say('Kunjumon is happy. One slice less to share.');
    });
  }
  for (const tin of g.tins) {
    if (tin.opened) continue;
    add(tin.spot.pos, `open the tin ${tin.spot.name}`, () => {
      if (!tin.hasCake) {
        tin.opened = true;
        clank(g, c, CONFIG.clank.openTin, 'tin');
        g.say(`Just ${tin.junk}.`);
      } else if (!g.hasKey) {
        clank(g, c, CONFIG.clank.takeKey, 'locked');
        g.say('This tin is locked. It smells of plum cake! Find the key.');
      } else {
        tin.opened = true;
        c.hasCake = true;
        clank(g, c, CONFIG.clank.unlock, 'cake', c.pos, 'cousin-cake');
        g.say(`${who(g, c)} got the cake! Now sneak it back out to the gate.`);
      }
    });
  }
  if (!g.hasKey) {
    add(g.key.pos, `search ${g.key.name}`, () => {
      g.hasKey = true;
      clank(g, c, CONFIG.clank.takeKey, 'key');
      g.say(`${who(g, c)} found the key.`);
    });
  }
  add(FUSE.pos, g.fuseOff ? 'push the main fuse back in' : 'pull the main fuse', () => {
    g.fuseOff = !g.fuseOff;
    clank(g, c, CONFIG.clank.fuse, 'fuse');
    g.say(g.fuseOff ? 'Clunk. The whole house goes dark. Careful: every sound carries now.' : 'The lights can work again.');
  });
  for (const spot of HIDE_SPOTS) {
    add(spot.pos, `hide ${spot.name}`, () => {
      c.seenHiding = g.adults.some((a) => canSee(a, c.pos));
      c.hiding = spot;
      c.breath = 0;
    });
  }
  return options.sort((a, b) => a.d - b.d)[0] ?? null;
}

/** Throws a chappal the way they are looking. The slap draws everyone to where it lands. */
function throwChappal(g: Game, c: Cousin, aim: number) {
  if (!c.chappals || c.hiding) return;
  c.chappals--;
  let land = c.pos;
  for (let d = 0.5; d <= CONFIG.chappal.distance; d += 0.25) {
    const p = { x: c.pos.x + Math.cos(aim) * d, y: c.pos.y + Math.sin(aim) * d };
    if (isBlocked(p.x, p.y)) break;
    land = p;
  }
  clank(g, c, CONFIG.chappal.loudness, 'slap', land);
}

const end = (g: Game, win: boolean, reason: string) => {
  const stars = !win ? 0 : 1 + Number(g.noiseMade < 12) + Number(g.time < CONFIG.round.seconds / 2);
  g.over = { win, reason, stars };
  g.cues.push({ name: win ? 'win' : 'lose', pos: g.me.pos, line: win ? undefined : 'ammachi-lose' });
};

/** Puts a carried cake back in its tin. */
function dropCake(g: Game, c: Cousin) {
  if (!c.hasCake) return;
  c.hasCake = false;
  g.tins.find((t) => t.hasCake)!.opened = false;
  g.alarmed = false;
  g.cakeChecked = false;
  g.kunjumon.wanting = 0;
}

/** Out for the rest of the night. It is lost once nobody is left. */
function sendToBed(g: Game, c: Cousin, reason: string) {
  dropCake(g, c);
  c.out = true;
  c.hiding = null;
  c.holding = false;
  if (g.cousins.every((x) => x.out)) return end(g, false, reason);
  g.cues.push({ name: 'voice-ammachi', pos: c.pos, line: 'ammachi-lose' });
  g.say(`${c.name} was sent to bed.`);
}

function catchCousin(g: Game, c: Cousin, reason: string, by: Adult) {
  if (c.excused) {
    sendToBed(g, c, reason);
    if (!g.over) goHome(by);
    return;
  }
  c.questioning = { reason, by: by.id, left: CONFIG.excuse.seconds };
  g.log.push(reason);
  g.cues.push({ name: 'voice-ammachi', pos: c.pos, line: 'ammachi-caught' });
}

/** Believed: marched back to the gate and the cake is confiscated. Not believed: sent to bed. */
export function answerExcuse(g: Game, c: Cousin, believed: boolean) {
  if (!c.questioning) return;
  const { reason, by } = c.questioning;
  c.questioning = null;
  c.excused = true;
  const alone = g.cousins.length === 1;
  if (!believed) sendToBed(g, c, reason);
  if (g.over) return;
  const catcher = g.adults.find((a) => a.id === by);
  if (!alone && catcher) goHome(catcher);
  if (!believed) return;
  dropCake(g, c);
  Object.assign(c, { pos: { ...PLAYER_START }, facing: -Math.PI / 2, hiding: null, seenHiding: false, holding: false, warp: c.warp + 1 });
  if (alone) {
    // The night waited for the answer, so the whole house settles down again.
    g.clanks = [];
    g.dog = createDog();
    g.adults = g.adults.map((a) => createAdult(a.id, a.bed, a.hearing));
  }
  g.say(`${who(g, c)} got marched back to the gate with a warning. Next time there is no excuse.`);
}

export function addCousin(g: Game, id: string, name: string) {
  if (!g.cousins.some((c) => c.id === id)) g.cousins.push(createCousin(id, name));
}

export function removeCousin(g: Game, id: string) {
  const c = g.cousins.find((x) => x.id === id);
  if (!c || c === g.me) return;
  dropCake(g, c);
  g.cousins = g.cousins.filter((x) => x !== c);
  if (!g.over && g.cousins.every((x) => x.out)) end(g, false, 'Everyone is in bed.');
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
  const thief = carrier(g);
  if (g.cakeChecked && thief && !g.alarmed && distance(ammachi.pos, spot) <= CONFIG.interact.reach) {
    g.alarmed = true;
    g.adults.forEach((adult) => alertTo(adult, thief.pos));
    g.cues.push({ name: 'alarm', pos: ammachi.pos, line: 'ammachi-alarm' });
    g.say('Ammachi: "Ayyo! The cake is gone!"');
  }
}

/** Walks a cousin. Guests run this on their own screen too. Returns whether they moved. */
export function walkCousin(c: Cousin, input: Input, dt: number): boolean {
  if (c.hiding || (!input.dx && !input.dy)) return false;
  const speed = input.sneak ? CONFIG.player.sneakSpeed : CONFIG.player.walkSpeed;
  const step = (speed * dt) / Math.hypot(input.dx, input.dy);
  const before = c.pos;
  c.pos = moveCircle(before, input.dx * step, input.dy * step, CONFIG.player.radius);
  c.facing = Math.atan2(input.dy, input.dx);
  return c.pos.x !== before.x || c.pos.y !== before.y;
}

/** Takes a guest's word for where they are, unless it is impossible; then they are put back. */
function followGuest(c: Cousin, input: GuestInput): boolean {
  if (c.hiding || input.warp !== c.warp) return false;
  const here = shiftLevel(input.pos, levelOf(input.pos), levelOf(c.pos));
  if (isBlocked(input.pos.x, input.pos.y) || distance(here, c.pos) > CONFIG.net.maxStep) {
    c.warp++;
    return false;
  }
  c.pos = { ...input.pos };
  c.facing = input.facing;
  c.lamp = input.lamp;
  return input.moving;
}

/** One cousin's turn: use, throw, walk and bump into things. Returns how loud they are themselves. */
function act(g: Game, c: Cousin, input: Input | GuestInput, dt: number): number {
  if (input.toggleLamp && !('pos' in input)) c.lamp = !c.lamp; // a guest's own screen toggles theirs and reports it
  if (input.interact) choiceAt(g, c)?.run();
  if (input.throw) throwChappal(g, c, input.aim ?? c.facing);
  const moved = 'pos' in input ? followGuest(c, input) : walkCousin(c, input, dt);
  if (!c.hiding) {
    for (const object of bump(g.objects, c)) {
      if (object.oiled) continue;
      const { loudness, sneak, message } = NOISY[object.kind];
      const volume = input.sneak ? sneak : loudness;
      if (volume === 0) continue;
      clank(g, c, volume, object.kind);
      g.say(message.replace('You', who(g, c)));
    }
  }
  const walking = moved && !input.sneak ? CONFIG.player.walkNoise * (c.hasCake ? CONFIG.cake.carryNoiseBoost : 1) : 0;
  // A soft snore from a hiding place sounds like someone asleep, so it does not alert anyone.
  const faking = c.holding && input.voice >= CONFIG.breath.snoreMin && input.voice <= CONFIG.breath.snoreMax;
  return Math.max(walking, faking ? 0 : input.voice);
}

/** Advances the night. `input` is this screen's cousin; `guests` holds the latest from everyone else. */
export function stepGame(g: Game, input: Input, dt: number, guests: Record<string, GuestInput> = {}) {
  if (g.over || (g.cousins.length === 1 && g.me.questioning)) return; // alone, the night waits for your excuse
  g.time += dt;
  g.messageLeft = Math.max(0, g.messageLeft - dt);
  g.cat.left = Math.max(0, g.cat.left - dt);

  const inputOf = (c: Cousin) => (c === g.me ? input : guests[c.id]) ?? STILL;
  const own = new Map(g.cousins.filter(isActiveCousin).map((c) => [c, act(g, c, inputOf(c), dt)]));

  updateEvents(g, dt);
  updateKunjumon(g, dt);

  g.clanks = g.clanks.filter((c) => (c.left -= dt) > 0);
  for (const c of g.cousins) c.loudness = Math.max(own.get(c) ?? 0, ...g.clanks.filter((k) => k.by === c.id).map((k) => k.noise.loudness));
  g.noiseMade += Math.max(...g.cousins.map((c) => c.loudness)) * dt;
  const masking = cover(g);
  const noises: Noise[] = g.clanks.map((c) => ({ pos: c.noise.pos, loudness: c.noise.loudness * masking }));
  for (const [c, loudness] of own) if (loudness > 0) noises.push({ pos: c.pos, loudness: Math.min(1, loudness * masking) });

  if (updateDog(g.dog, noises, dt)) {
    g.adults.forEach((adult) => alertTo(adult, g.dog.pos));
    g.cues.push({ name: 'bark', pos: g.dog.pos });
    g.say('BOW WOW! Kuttan woke the house!');
  }

  const isHidden = (c: Cousin) => c.hiding !== null && !c.seenHiding;
  for (const adult of g.adults) {
    if (g.cousins.some((c) => c.questioning?.by === adult.id)) continue; // busy asking questions
    const before = adult.state;
    const up = g.cousins.filter(isActiveCousin);
    // Uncle sleeps on the hall sofa: walk into him and he is up at once.
    const bumped = adult.id === 'uncle' && !isAwake(adult) && up.find((c) => !c.hiding && distance(adult.pos, c.pos) < CONFIG.uncle.bumpReach);
    if (bumped) alertTo(adult, bumped.pos);
    const exposed = up.filter((c) => !isHidden(c));
    const grabbed = exposed[updateAdult(adult, exposed.map((c) => c.pos), noises, dt, exposed.map((c) => sightOf(g, c)))];
    if (before === 'return' && adult.state === 'sleep') lightsOut(g, adult.pos);
    if (before !== adult.state) {
      const { id, state } = adult;
      if (state === 'chase' || state === 'stir' || (state === 'search' && before !== 'chase')) {
        g.cues.push({ name: `voice-${id}`, pos: adult.pos, line: `${id}-${state}` });
      }
    }
    if (grabbed) {
      catchCousin(g, grabbed, `${FAMILY_NAMES[adult.id]} found ${who(g, grabbed).replace('You', 'you')}.`, adult);
      if (g.over) return;
    } else if (adult.id === 'ammachi') checkCake(g, adult);
  }

  updateLights(g, dt);

  // Hold your breath: with someone close to your hiding place, any sound gives you away.
  for (const c of g.cousins) {
    if (c.questioning && g.cousins.length > 1 && (c.questioning.left -= dt) <= 0) answerExcuse(g, c, false);
    const wasHolding = c.holding;
    const near = isActiveCousin(c) && isHidden(c)
      ? g.adults.find((a) => isAwake(a) && levelOf(a.pos) === levelOf(c.pos) && distance(a.pos, c.pos) <= CONFIG.breath.range) : undefined;
    c.holding = near !== undefined;
    if (c.holding && !wasHolding) g.cues.push({ name: 'voice-cousin', pos: c.pos, line: 'cousin-near', by: c.id });
    if (!near) { c.breath = 0; c.snoring = 0; }
    else {
      const voice = inputOf(c).voice;
      // A steady, soft snore passes for someone asleep in the cupboard: the adults give up and go back to bed.
      const snore = voice >= CONFIG.breath.snoreMin && voice <= CONFIG.breath.snoreMax;
      c.snoring = snore ? c.snoring + dt : 0;
      if (c.snoring >= CONFIG.breath.snoreSeconds) {
        for (const a of g.adults) {
          if (isAwake(a) && levelOf(a.pos) === levelOf(c.pos) && distance(a.pos, c.pos) <= CONFIG.breath.range * 2) goHome(a);
        }
        c.snoring = 0;
        g.say(`Zzz… they think it is Appachan snoring. They go back to bed.`);
      } else if ((!snore && voice > CONFIG.breath.maxNoise) || voice > CONFIG.breath.snoreMax) {
        catchCousin(g, c, `They heard ${who(g, c).replace('You', 'you')} breathing.`, near);
      } else if (!snore && c.breath < CONFIG.breath.seconds) c.breath += dt;
    }
    if (g.over) return;
  }

  const thief = carrier(g);
  if (thief && atGate(thief.pos)) end(g, true, `${who(g, thief)} got the cake out of the compound. Happy Christmas!`);
  else if (g.time >= CONFIG.round.seconds) end(g, false, 'The rooster crowed. It is morning.');
}

/** 0..1: how close an awake adult is, for the heartbeat and the camera shake. */
export function tensionOf(g: Game, c: Cousin): number {
  let nearest = Infinity;
  for (const a of g.adults) {
    if (isAwake(a) && levelOf(a.pos) === levelOf(c.pos)) nearest = Math.min(nearest, distance(a.pos, c.pos));
  }
  return Math.max(0, Math.min(1, 1 - nearest / 6));
}

/** 0..1: how strongly you can smell the cake. */
export function smell(g: Game, c: Cousin): number {
  const tin = g.tins.find((t) => t.hasCake && !t.opened);
  if (!tin || levelOf(tin.spot.pos) !== levelOf(c.pos)) return tin ? 0.05 * Number(levelOf(c.pos) === 0) : 0;
  return Math.max(0, 1 - distance(c.pos, tin.spot.pos) / CONFIG.cake.smellRange);
}
