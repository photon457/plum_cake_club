// What the host sends about the night, and how a guest rebuilds it.
// The seed gives a guest the same house, so a snapshot only carries what changes.
import type { HostMessage, Vec2 } from '../../../shared/protocol';
import { type Cousin, type Cue, type Difficulty, type Game, type GuestInput, createCousin, createGame } from '../sim/game';
import { distance, levelOf } from '../sim/grid';
import { HIDE_SPOTS, TIN_SPOTS } from '../sim/spots';

type CousinState = Omit<Cousin, 'touching' | 'hiding' | 'seenHiding'> & { hiding: string | null };

function pack(g: Game, difficulty: Difficulty, cues: Cue[]) {
  return {
    seed: g.seed, difficulty, time: g.time, message: g.message, messageLeft: g.messageLeft, hasKey: g.hasKey, snacks: g.snacks, fuseOff: g.fuseOff, lights: g.lights, over: g.over,
    events: g.events, clanks: g.clanks, cues, dog: g.dog, cat: g.cat,
    kunjumon: { pos: g.kunjumon.pos, facing: g.kunjumon.facing, wanting: g.kunjumon.wanting, fed: g.kunjumon.fed },
    adults: g.adults.map(({ id, pos, facing, state, wake }) => ({ id, pos, facing, state, wake })),
    tins: g.tins.map((t) => ({ spot: t.spot.id, opened: t.opened })),
    taken: g.pickups.map((p) => p.taken),
    oiled: g.objects.map((o) => !!o.oiled),
    cousins: g.cousins.map(({ touching: _, seenHiding: __, hiding, ...c }): CousinState => ({ ...c, hiding: hiding?.id ?? null })),
  };
}
export type Snapshot = ReturnType<typeof pack>;

/** The message to send, with numbers cut to two decimals to keep it small. */
export function snapshot(g: Game, difficulty: Difficulty, night: number, tick: number, cues: Cue[]): string {
  const message: HostMessage = { type: 'snapshot', tick, night, state: pack(g, difficulty, cues) };
  return JSON.stringify(message, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
}

const turnBy = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Moves part of the way to where something really is, or jumps if it is far off or on the other floor. */
export function ease(now: { pos: Vec2; facing: number }, real: { pos: Vec2; facing: number }, dt: number) {
  const t = Math.min(1, dt * 10);
  if (distance(now.pos, real.pos) > 2 || levelOf(now.pos) !== levelOf(real.pos)) now.pos = { ...real.pos };
  else now.pos = { x: now.pos.x + (real.pos.x - now.pos.x) * t, y: now.pos.y + (real.pos.y - now.pos.y) * t };
  now.facing += turnBy(now.facing, real.facing) * t;
}

/** A guest's copy of the night. */
export function createMirror(myId: string) {
  let game: Game | null = null;
  let latest: Snapshot | null = null;
  let night = -1;
  let tick = -1;

  return {
    /** Takes in a snapshot and returns the game; a new night gives a new game object. */
    apply(message: { tick: number; night: number; state: unknown }): Game {
      const s = message.state as Snapshot;
      if (game && message.night < night) return game; // late news from an earlier night
      if (!game || message.night !== night) {
        night = message.night;
        tick = -1;
        game = createGame(s.seed, s.difficulty);
        game.me = createCousin(myId, 'You');
        game.me.warp = -1; // take the host's position the first time
      }
      const g = game;
      g.cues.push(...s.cues); // even from a late snapshot: each sound is sent once
      if (message.tick <= tick) return g;
      tick = message.tick;
      latest = s;
      const { time, message: text, messageLeft, hasKey, snacks, fuseOff, lights, over, events, clanks, dog, cat } = s;
      Object.assign(g, { time, message: text, messageLeft, hasKey, snacks, fuseOff, lights, over, events, clanks, dog, cat });
      s.taken.forEach((taken, i) => { if (g.pickups[i]) g.pickups[i].taken = taken; });
      s.oiled.forEach((oiled, i) => { if (g.objects[i]) g.objects[i].oiled = oiled; });
      Object.assign(g.kunjumon, { wanting: s.kunjumon.wanting, fed: s.kunjumon.fed });
      for (const a of g.adults) {
        const real = s.adults.find((x) => x.id === a.id);
        if (real) Object.assign(a, { state: real.state, wake: real.wake });
      }
      s.tins.forEach((t, i) => {
        g.tins[i].spot = TIN_SPOTS.find((x) => x.id === t.spot) ?? g.tins[i].spot;
        g.tins[i].opened = t.opened;
      });
      g.cousins = s.cousins.map((c) => {
        const mine = c.id === myId;
        const cousin = mine ? g.me : createCousin(c.id, c.name);
        const hiding = HIDE_SPOTS.find((x) => x.id === c.hiding) ?? null;
        // Your own steps are already on your screen; only a warp from the host moves you.
        const walked = mine ? (cousin.warp === c.warp ? { pos: cousin.pos, facing: cousin.facing, lamp: cousin.lamp } : { lamp: cousin.lamp }) : {};
        return Object.assign(cousin, c, { hiding }, walked);
      });
      return g;
    },
    /** Moves the family smoothly between snapshots. Call it every frame. */
    glide(dt: number) {
      if (!game || !latest) return;
      for (const a of game.adults) {
        const real = latest.adults.find((x) => x.id === a.id);
        if (real) ease(a, real, dt);
      }
      ease(game.kunjumon, latest.kunjumon, dt);
    },
  };
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A guest's message as input for the game, or null if it makes no sense. */
export function readInput(m: Record<string, unknown>): (GuestInput & { seq: number }) | null {
  const pos = m.pos as Vec2 | undefined;
  if (!isNumber(m.seq) || !isNumber(pos?.x) || !isNumber(pos.y) || !isNumber(m.facing) || !isNumber(m.voice) || !isNumber(m.aim) || !isNumber(m.warp)) return null;
  return {
    seq: m.seq, pos: { x: pos.x, y: pos.y }, facing: m.facing, moving: m.moving === true, sneak: m.sneak === true, warp: m.warp, aim: m.aim,
    voice: Math.max(0, Math.min(1, m.voice)), interact: m.interact === true, throw: m.throw === true, lamp: m.lamp !== false, dx: 0, dy: 0,
  };
}
