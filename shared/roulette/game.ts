// Resolution Roulette: the rules. Nothing here knows about networks or databases.
import { houseResolutions, reactTo, templateProphecy } from './host';
import { HOUSE, MAX_PLAYERS, MAX_TEXT, MIN_PLAYERS, type CapsuleView, type CardView, type ClientMessage, type Phase, type RoomView, type Verdict } from './protocol';

export interface Player {
  id: string; name: string; token: string; conn: string | null;
  /** When the phone went quiet. 0: they left on purpose. */
  quietSince?: number;
  detective: number; liar: number;
  target?: string; other?: string; own?: string;
}
export interface Card { text: string; target: string; author: string; guesses: Record<string, { target: string; author: string }>; line?: string; verdict?: Verdict }
export interface Room {
  code: string; phase: Phase; host: string; trial: boolean; ai: boolean; players: Player[]; made: number;
  cards: Card[]; at: number; used: string[];
  year: number; opensAt: number;
  /** When the game moves on by itself, and when it would if nobody's phone had gone quiet. */
  deadline?: number; limit?: number;
  sealAt?: number; midnight?: boolean;
  capsule: string; sealedAt?: number; prophecies?: Record<string, string>;
}
export interface Capsule {
  id: string; year: number; sealedAt: number; opensAt: number;
  people: { id: string; name: string; own: string; prophecy: string; detective: number; liar: number }[];
  cards: { text: string; target: string; author: string; verdict?: Verdict }[];
  /** kept[about][voter] */
  kept: Record<string, Record<string, boolean>>;
}
/** A whole number from 0 up to, not including, n. */
export type Random = (n: number) => number;

export const WRITE_MS = 4 * 60_000;
export const GUESS_MS = 75_000;
/** How long the others wait for a phone that locked or lost its signal. */
export const GRACE_MS = 25_000;
export const SEAL_MS = 6_000;
export const TRIAL_MS = 60_000;
export const NEAR_MIDNIGHT = 30 * 60_000;
const IST = 5.5 * 3_600_000;

/** Resolutions made in December are for the coming year. They are opened on its last day, Indian time. */
export function seasonOf(now: number) {
  const india = new Date(now + IST);
  const year = india.getUTCFullYear() + (india.getUTCMonth() === 11 ? 1 : 0);
  return { year, opensAt: Date.UTC(year, 11, 31) - IST };
}
const nextMidnight = (now: number) => Date.UTC(new Date(now + IST).getUTCFullYear() + 1, 0, 1) - IST;

export function shuffle<T>(list: readonly T[], random: Random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = random(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** Who writes for whom. Every valid draw is equally likely, and nobody ever gets themselves. */
export function draw(ids: readonly string[], random: Random): Map<string, string> {
  if (ids.length < 2) throw new Error('a draw needs two people');
  for (;;) {
    const to = shuffle(ids, random);
    if (to.every((t, i) => t !== ids[i])) return new Map(ids.map((id, i) => [id, to[i]]));
  }
}

const tidy = (v: unknown) => (typeof v === 'string' ? v.replace(/[<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT) : '');
const here = (room: Room) => room.players.filter((p) => p.conn);
const person = (room: Room, id: unknown) => room.players.find((p) => p.id === id);
const nameOf = (room: Room, id: string) => (id === HOUSE ? 'Appachan' : person(room, id)?.name ?? 'Someone');
const isDone = (room: Room, p: Player) =>
  (room.phase === 'write' ? Boolean(p.other) : room.phase === 'guess' ? Boolean(room.cards[room.at].guesses[p.id]) : false);
const until = (room: Room, time: number | undefined) => { room.deadline = room.limit = time; };

export function newRoom(code: string, capsule: string, ai: boolean, now: number): Room {
  return { code, phase: 'lobby', host: '', trial: false, ai, players: [], made: 0, cards: [], at: 0, used: [], capsule, ...seasonOf(now) };
}

/** Returns the new player, or why they cannot come in. */
export function enter(room: Room, name: string, token: string, conn: string): Player | string {
  if (room.phase !== 'lobby') return 'That game has already started. Ask them to let you in after this round.';
  // Someone who wandered off before the start gives up their seat, and their name.
  const same = (p: Player) => p.name.toLowerCase() === name.toLowerCase();
  if (room.players.some((p) => p.conn && same(p))) return `Someone called ${name} is already in there. Use another name.`;
  room.players = room.players.filter((p) => p.conn || !same(p));
  if (room.players.length >= MAX_PLAYERS) room.players = here(room);
  if (room.players.length >= MAX_PLAYERS) return 'That room is full.';
  const player: Player = { id: `p${++room.made}`, name, token, conn, detective: 0, liar: 0 };
  room.players.push(player);
  if (!person(room, room.host)?.conn) room.host = player.id;
  return player;
}

export function comeBack(room: Room, id: string, conn: string): boolean {
  const p = person(room, id);
  if (!p) return false;
  p.conn = conn;
  p.quietSince = undefined;
  room.deadline = room.limit;
  if (!person(room, room.host)?.conn) room.host = id;
  return true;
}

/** A phone has gone quiet. Its player keeps their seat and can come back. */
export function drop(room: Room, id: string, now: number, random: Random, onPurpose = false) {
  const p = person(room, id);
  if (!p) return;
  p.conn = null;
  p.quietSince = onPurpose ? 0 : now;
  if (room.host === id) room.host = here(room)[0]?.id ?? id;
  settle(room, now, random);
}

function deal(room: Room, now: number, random: Random) {
  const order = draw(room.players.map((p) => p.id), random);
  for (const p of room.players) { p.target = order.get(p.id); p.other = p.own = undefined; }
  until(room, now + WRITE_MS);
}

function collect(room: Room, now: number, random: Random) {
  const written: Card[] = room.players.filter((p) => p.other).map((p) => ({ text: p.other!, target: p.target!, author: p.id, guesses: {} }));
  // With three players there are only two possible draws, so knowing your own gives away the rest. Two decoys hide it.
  const decoys = houseResolutions(room.players.length <= 3 ? 2 : 1, room.used, random);
  room.used.push(...decoys);
  const made = decoys.map((text): Card => ({ text, target: room.players[random(room.players.length)].id, author: HOUSE, guesses: {} }));
  room.cards = shuffle([...written, ...made], random);
  room.at = 0;
  toGuess(room, now);
}

function toGuess(room: Room, now: number) {
  room.phase = 'guess';
  until(room, now + GUESS_MS);
}

/** How everyone but the author did on one card. People who did not guess are left out. */
const marks = (room: Room, card: Card) => room.players.filter((p) => p.id !== card.author && card.guesses[p.id]).map((p) => {
  const g = card.guesses[p.id], target = g.target === card.target, author = g.author === card.author;
  return { id: p.id, target, author, points: (target ? 1 : 0) + (author ? 2 : 0) };
});

function reveal(room: Room, random: Random) {
  const card = room.cards[room.at];
  const results = marks(room, card);
  for (const r of results) person(room, r.id)!.detective += r.points;
  const fooled = results.filter((r) => !r.author);
  const author = person(room, card.author);
  if (author) author.liar += fooled.length;
  card.line = reactTo({
    author: card.author === HOUSE ? null : nameOf(room, card.author), target: nameOf(room, card.target),
    right: results.filter((r) => r.author).map((r) => nameOf(room, r.id)),
    wrong: fooled.map((r) => ({ name: nameOf(room, r.id), blamed: nameOf(room, card.guesses[r.id].author) })),
  }, random);
  room.phase = 'reveal';
  until(room, undefined);
}

/** Moves on when nobody is left to wait for, or the time is up. True if anything changed. */
export function settle(room: Room, now: number, random: Random): boolean {
  if (room.phase === 'sealing' && now >= room.sealAt!) {
    room.phase = 'sealed';
    room.sealedAt = room.sealAt!;
    if (room.trial) room.opensAt = room.sealedAt + TRIAL_MS;
    const taken: string[] = [];
    room.prophecies = Object.fromEntries(room.players.map((p) => [p.id, room.prophecies?.[p.id] ?? templateProphecy(p.name, room.year, taken, random)]));
    return true;
  }
  if (room.phase !== 'write' && room.phase !== 'guess') return false;
  const move = () => { if (room.phase === 'write') collect(room, now, random); else reveal(room, random); return true; };
  if (now >= room.deadline!) return move();
  const missing = room.players.filter((p) => !isDone(room, p));
  if (missing.some((p) => p.conn)) return false;
  // Only quiet phones are holding things up. Give them a moment to come back.
  const patience = Math.max(0, ...missing.map((p) => (p.quietSince ? p.quietSince + GRACE_MS : 0)));
  if (now >= patience) return move();
  if (patience >= room.deadline!) return false;
  room.deadline = patience;
  return true;
}

/** One message from one player. True if the room changed. Anything out of turn is ignored. */
export function play(room: Room, id: string, m: ClientMessage, now: number, random: Random, newId: () => string): boolean {
  const me = person(room, id);
  if (!me) return false;
  const host = room.host === id;
  switch (m.type) {
    case 'trial':
      if (!host || room.phase !== 'lobby') return false;
      room.trial = m.on === true;
      return true;
    case 'start':
      if (!host || room.phase !== 'lobby' || here(room).length < MIN_PLAYERS) return false;
      room.players = here(room); // the draw is only among people who are really here
      Object.assign(room, seasonOf(now));
      room.phase = 'write';
      deal(room, now, random);
      return true;
    case 'write': {
      const other = tidy(m.other), own = tidy(m.own);
      if (room.phase !== 'write' || me.other || !other || !own) return false;
      me.other = other;
      me.own = own;
      settle(room, now, random);
      return true;
    }
    case 'guess': {
      if (room.phase !== 'guess') return false;
      const card = room.cards[room.at];
      const target = person(room, m.target)?.id, author = m.author === HOUSE ? HOUSE : person(room, m.author)?.id;
      if (card.guesses[id] || !target || !author || target === author) return false;
      card.guesses[id] = { target, author };
      settle(room, now, random);
      return true;
    }
    case 'verdict': {
      const card = room.cards[room.at];
      if (room.phase !== 'reveal' || card.target !== id || card.verdict || (m.verdict !== 'fair' && m.verdict !== 'slander')) return false;
      card.verdict = m.verdict;
      return true;
    }
    case 'next':
      if (!host || room.phase !== 'reveal') return false;
      if (room.at + 1 < room.cards.length) { room.at++; toGuess(room, now); } else room.phase = 'scores';
      return true;
    case 'seal': {
      if (!host) return false;
      if (room.phase === 'sealing' && room.midnight) { room.midnight = false; room.sealAt = now + SEAL_MS; return true; }
      if (room.phase !== 'scores') return false;
      const midnight = nextMidnight(now);
      room.midnight = midnight - now <= NEAR_MIDNIGHT;
      room.sealAt = room.midnight ? midnight : now + SEAL_MS;
      room.phase = 'sealing';
      return true;
    }
    case 'again':
      if (!host || room.phase !== 'sealed') return false;
      for (const p of room.players) { p.detective = p.liar = 0; p.target = p.other = p.own = undefined; }
      room.phase = 'lobby'; room.cards = []; room.at = 0; room.capsule = newId();
      room.sealAt = room.sealedAt = room.midnight = room.prophecies = undefined;
      Object.assign(room, seasonOf(now));
      return true;
    case 'leave': {
      const gone = () => {
        room.players = room.players.filter((p) => p !== me);
        if (host) room.host = (here(room)[0] ?? room.players[0])?.id ?? '';
      };
      if (room.phase === 'lobby') gone();
      // Nobody has written anything yet: draw again among the others, as if this person had never been in it.
      else if (room.phase === 'write' && room.players.every((p) => !p.other) && room.players.length > MIN_PLAYERS) { gone(); deal(room, now, random); }
      else drop(room, id, now, random, true);
      return true;
    }
    case 'poke':
      return settle(room, now, random);
    default:
      return false;
  }
}

/** Everything this player may see, and nothing else. Authors stay on the server until the reveal. */
export function viewFor(room: Room, id: string, version: number, now: number): RoomView {
  const { phase } = room;
  const card = room.cards[room.at];
  const view: RoomView = {
    type: 'room', version, now, code: room.code, phase, you: id, host: room.host, trial: room.trial, ai: room.ai,
    year: room.year, opensAt: room.opensAt, deadline: room.deadline,
    people: room.players.map((p) => ({ id: p.id, name: p.name, here: Boolean(p.conn), done: isDone(room, p) })),
  };
  if (phase === 'write') view.writeFor = person(room, id)?.target;
  if (phase === 'guess' || phase === 'reveal') {
    const shown: CardView = { number: room.at + 1, of: room.cards.length, text: card.text, mine: card.author === id, guess: card.guesses[id] };
    if (phase === 'reveal') {
      const results = marks(room, card);
      shown.answer = { target: card.target, author: card.author, results, fooled: results.filter((r) => !r.author).length, line: card.line ?? '', verdict: card.verdict };
    }
    view.card = shown;
  }
  if (phase === 'scores' || phase === 'sealing' || phase === 'sealed') {
    view.scores = room.players.map((p) => ({ id: p.id, detective: p.detective, liar: p.liar })).sort((a, b) => b.detective + b.liar - a.detective - a.liar);
    const best = (key: 'detective' | 'liar') => {
      const top = Math.max(...room.players.map((p) => p[key]));
      return top ? room.players.filter((p) => p[key] === top).map((p) => p.id) : [];
    };
    view.detectives = best('detective');
    view.liars = best('liar');
  }
  if (phase === 'sealing') { view.sealAt = room.sealAt; view.midnight = room.midnight; }
  if (phase === 'sealed') view.capsule = room.capsule;
  return view;
}

export function makeCapsule(room: Room): Capsule {
  return {
    id: room.capsule, year: room.year, sealedAt: room.sealedAt!, opensAt: room.opensAt, kept: {},
    people: room.players.map((p) => ({ id: p.id, name: p.name, own: p.own ?? '', prophecy: room.prophecies?.[p.id] ?? '', detective: p.detective, liar: p.liar })),
    cards: room.cards.map(({ text, target, author, verdict }) => ({ text, target, author, verdict })),
  };
}

/** Until the server's own clock says it is time, only the names come out. */
export function viewCapsule(c: Capsule, now: number): CapsuleView {
  const open = now >= c.opensAt;
  return {
    type: 'capsule', now, id: c.id, year: c.year, sealedAt: c.sealedAt, opensAt: c.opensAt, open,
    people: c.people.map((p) => (!open ? { id: p.id, name: p.name } : {
      ...p, cards: c.cards.filter((k) => k.target === p.id).map(({ text, author, verdict }) => ({ text, author, verdict })), kept: c.kept[p.id] ?? {},
    })),
  };
}

export function voteKept(c: Capsule, voter: unknown, about: unknown, kept: unknown, now: number): boolean {
  const known = (id: unknown): id is string => c.people.some((p) => p.id === id);
  if (now < c.opensAt || !known(voter) || !known(about) || voter === about || typeof kept !== 'boolean') return false;
  (c.kept[about] ??= {})[voter] = kept;
  return true;
}
