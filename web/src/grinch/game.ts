// The rules of Find the Grinch: plain functions that take a game and return the next one.
// One phone or many, the game is the same. Only how people look and vote differs.
import { WORDS } from './words';

export const MIN_PLAYERS = 3;
export const MAX_TABLE = 12; // round one phone
export const MAX_NAME = 14;
export const OPTIONS = 8; // words a caught Grinch chooses between
export const POINTS = { away: 3, stole: 2, caught: 1, eye: 1 };
export const SCARVES = ['#e0524a', '#4f9f6e', '#f0bf52', '#5b93c4', '#e07fa0', '#9a6cc0', '#e98a3c', '#58b8b0', '#8f5a3c', '#f4e6ca', '#7f8896', '#b9d05a'];

export const CLUES = 2; // times round the table, when clues are typed
export const CLUE_LENGTH = 24;
export const CLUE_SECONDS = 45;

export type Phase = 'lobby' | 'look' | 'clue' | 'talk' | 'vote' | 'verdict' | 'steal' | 'scores';
export interface Player {
  id: string; name: string; points: number; scarf: number;
  /** Was dealt a card this round. Latecomers wait for the next one. */
  dealt: boolean;
  /** Lost their connection, and may come back. */
  away: boolean;
}
export interface Game {
  phase: Phase; players: Player[]; round: number;
  /** How many Grinches next time, and how long to talk (0: no clock). */
  grinches: number; minutes: number;
  /** Playing apart: clues are typed one at a time, and there is a chat. */
  typed: boolean;
  /** In the order they were given. '' is somebody who ran out of time. */
  clues: { id: string; text: string }[];
  word: string; hint: string; used: string[];
  culprits: string[];
  first: string;
  looked: string[];
  votes: Record<string, string>;
  /** Heads pulled off so far, and the ones just now. */
  out: string[]; latest: string[];
  /** No more heads to pull this round. */
  last: boolean;
  options: string[]; pick: string;
  gained: Record<string, number>;
  ends: number;
}
export const NEW: Game = { phase: 'lobby', players: [], round: 0, grinches: 1, minutes: 3, typed: false, clues: [], word: '', hint: '', used: [], culprits: [], first: '', looked: [], votes: {}, out: [], latest: [], last: false, options: [], pick: '', gained: {}, ends: 0 };

/** Snowmen are always in the majority, and three rascals are plenty. */
export const maxGrinches = (players: number) => Math.max(1, Math.min(3, Math.floor((players - 1) / 2)));
export const dealt = (g: Pick<Game, 'players'>) => g.players.filter((p) => p.dealt);
export const caught = (g: Game) => g.culprits.filter((id) => g.out.includes(id));

/** What is wrong with a new name, or '' if it is fine. */
export function nameProblem(g: Game, name: string) {
  const clean = name.trim();
  if (!clean) return 'Type a name first.';
  if (g.players.length >= MAX_TABLE) return `${MAX_TABLE} players is the most round one phone.`;
  if (g.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) return `Somebody is already called ${clean}. Add a letter or use a nickname.`;
  return '';
}
export function addPlayer(g: Game, id: string, wanted: string): Game {
  const base = wanted.trim().slice(0, MAX_NAME) || 'Friend';
  let name = base;
  for (let n = 2; g.players.some((p) => p.name.toLowerCase() === name.toLowerCase()); n++) name = `${base} ${n}`;
  const scarf = SCARVES.findIndex((_, i) => !g.players.some((p) => p.scarf === i));
  return { ...g, players: [...g.players, { id, name, points: 0, scarf: Math.max(0, scarf), dealt: false, away: false }] };
}
export function removePlayer(g: Game, id: string): Game {
  const players = g.players.filter((p) => p.id !== id);
  return { ...g, players, grinches: Math.min(g.grinches, maxGrinches(players.length)) };
}

function shuffled<T>(list: readonly T[]): T[] {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [all[i], all[k]] = [all[k], all[i]]; }
  return all;
}

/** A new round: a word nobody has had, new Grinches, and somebody to start. */
export function deal(g: Game): Game {
  const players = g.players.filter((p) => !p.away).map((p) => ({ ...p, dealt: true }));
  if (players.length < MIN_PLAYERS) return g;
  const every = Object.entries(WORDS).flatMap(([hint, words]) => words.map((word) => ({ hint, word })));
  const fresh = every.filter((w) => !g.used.includes(w.word));
  const { hint, word } = shuffled(fresh.length ? fresh : every.filter((w) => w.word !== g.word))[0];
  const ids = shuffled(players.map((p) => p.id));
  const grinches = Math.min(g.grinches, maxGrinches(players.length));
  return {
    ...NEW, phase: 'look', players, round: g.round + 1, grinches, minutes: g.minutes, typed: g.typed, word, hint, used: [...(fresh.length ? g.used : []), word],
    culprits: ids.slice(0, grinches), first: shuffled(ids)[0],
  };
}

export function look(g: Game, id: string, now: number): Game {
  if (g.phase !== 'look' || g.looked.includes(id) || !dealt(g).some((p) => p.id === id)) return g;
  return startTalk({ ...g, looked: [...g.looked, id] }, now);
}
/** The talking starts once everyone who is still here has looked. */
export function startTalk(g: Game, now: number): Game {
  if (g.phase !== 'look' || !g.looked.length || dealt(g).some((p) => !p.away && !g.looked.includes(p.id))) return g;
  return g.typed ? nextClue(g, now) : talk(g, now);
}
const talk = (g: Game, now: number): Game => ({ ...g, phase: 'talk', ends: g.minutes ? now + g.minutes * 60_000 : 0 });

/** The table, starting with whoever goes first. */
export function inOrder<T extends { id: string }>(players: T[], first: string): T[] {
  const at = Math.max(0, players.findIndex((p) => p.id === first));
  return [...players.slice(at), ...players.slice(0, at)];
}
/** Whose clue it is, or ''. */
export const turnOf = (g: Game) => { const order = inOrder(dealt(g), g.first); return g.phase === 'clue' ? order[g.clues.length % order.length]?.id ?? '' : ''; };
/** Moves on to the next person who is here, or to the talking once everyone has had their turns. */
export function nextClue(g: Game, now: number): Game {
  const order = inOrder(dealt(g), g.first), clues = [...g.clues];
  while (clues.length < order.length * CLUES && order[clues.length % order.length].away) clues.push({ id: order[clues.length % order.length].id, text: '' });
  return clues.length < order.length * CLUES ? { ...g, phase: 'clue', clues, ends: now + CLUE_SECONDS * 1000 } : talk({ ...g, clues }, now);
}
export const tidy = (text: string, most: number) => text.replace(/\s+/g, ' ').trim().slice(0, most);
/** Does this give the word away? "An elf" is given away by "elf" and "elfs", but not by "myself". */
export function tells(text: string, word: string): boolean {
  const plain = (t: string) => ` ${t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()}`;
  const secret = plain(word).replace(/^ (a|an|the) /, ' ');
  return Boolean(word) && (plain(text).includes(secret) || plain(text).replace(/ /g, '') === secret.replace(/ /g, ''));
}
export function clue(g: Game, id: string, text: string, now: number): Game {
  const said = tidy(text, CLUE_LENGTH);
  if (turnOf(g) !== id || (said && !g.culprits.includes(id) && tells(said, g.word))) return g;
  return nextClue({ ...g, clues: [...g.clues, { id, text: said }] }, now);
}
export const startVote = (g: Game): Game => (g.phase === 'talk' ? { ...g, phase: 'vote', ends: 0 } : g);

/** One phone: the table agrees on a name. There are as many tries as there are Grinches. */
export function accuse(g: Game, id: string): Game {
  if (g.phase !== 'vote' || g.out.includes(id) || !dealt(g).some((p) => p.id === id)) return g;
  const out = [...g.out, id];
  return { ...g, phase: 'verdict', out, latest: [id], last: out.length >= g.culprits.length };
}

/** Own phones: a secret vote each. */
export function vote(g: Game, id: string, suspect: string): Game {
  const here = dealt(g).map((p) => p.id);
  if (g.phase !== 'vote' || id === suspect || !here.includes(id) || !here.includes(suspect)) return g;
  return { ...g, votes: { ...g.votes, [id]: suspect } };
}
export const everyoneVoted = (g: Game) => dealt(g).every((p) => p.away || g.votes[p.id]);
/** Pulls off the heads with the most votes, one for each Grinch. If the last place is a tie, nobody in the tie is touched. */
export function count(g: Game): Game {
  if (g.phase !== 'vote') return g;
  const tally = new Map<string, number>();
  for (const suspect of Object.values(g.votes)) tally.set(suspect, (tally.get(suspect) ?? 0) + 1);
  const order = [...tally].sort((a, b) => b[1] - a[1]);
  const k = g.culprits.length, next = order[k]?.[1] ?? 0;
  const latest = order.slice(0, k).filter(([, n]) => n > next).map(([id]) => id);
  return { ...g, phase: 'verdict', out: latest, latest, last: true };
}

/** After the heads: another try, the caught Grinch's last trick, or the scores. */
export function carryOn(g: Game): Game {
  if (g.phase !== 'verdict') return g;
  if (!g.last) return { ...g, phase: 'vote', latest: [] };
  if (!caught(g).length) return score(g);
  const others = shuffled(WORDS[g.hint].filter((w) => w !== g.word)).slice(0, OPTIONS - 1);
  return { ...g, phase: 'steal', options: shuffled([...others, g.word]) };
}
/** The caught Grinch names the word. '' gives up. */
export const steal = (g: Game, pick: string): Game => (g.phase === 'steal' && (!pick || g.options.includes(pick)) ? score({ ...g, pick }) : g);

function score(g: Game): Game {
  const found = caught(g), gained: Record<string, number> = {};
  for (const { id } of dealt(g)) {
    gained[id] = !g.culprits.includes(id) ? found.length * POINTS.caught + (g.culprits.includes(g.votes[id]) ? POINTS.eye : 0)
      : !found.includes(id) ? POINTS.away : g.pick === g.word ? POINTS.stole : 0;
  }
  return { ...g, phase: 'scores', gained, players: g.players.map((p) => ({ ...p, points: p.points + (gained[p.id] ?? 0) })) };
}
export const toLobby = (g: Game): Game => ({ ...NEW, players: g.players.filter((p) => !p.away).map((p) => ({ ...p, points: 0, dealt: false })), grinches: g.grinches, minutes: g.minutes, typed: g.typed, used: g.used });

// ---- What everyone may know

export interface Card { grinch: boolean; word: string; hint: string }
export const cardOf = (g: Game, id: string): Card | null => {
  if (!g.word || !dealt(g).some((p) => p.id === id)) return null;
  const grinch = g.culprits.includes(id);
  return { grinch, word: grinch ? '' : g.word, hint: g.hint };
};

export interface View extends Pick<Game, 'phase' | 'players' | 'round' | 'grinches' | 'minutes' | 'typed' | 'clues' | 'first' | 'looked' | 'latest' | 'last' | 'options' | 'pick' | 'gained'> {
  voted: string[];
  turn: string;
  /** Which of `latest` turned out green. */
  green: string[];
  /** Only once the round is over. */
  word: string; culprits: string[]; votes: Record<string, string>;
  /** Milliseconds left to talk or give a clue, or 0. */
  left: number;
}
export function viewOf(g: Game, now: number): View {
  const { phase, players, round, grinches, minutes, typed, clues, first, looked, latest, last, options, pick, gained } = g, over = phase === 'scores';
  return {
    phase, players, round, grinches, minutes, typed, clues, first, looked, latest, last, options, pick, gained, turn: turnOf(g), voted: Object.keys(g.votes),
    green: latest.filter((id) => g.culprits.includes(id)), word: over ? g.word : '', culprits: over ? g.culprits : [], votes: over ? g.votes : {},
    left: g.ends ? Math.max(0, g.ends - now) : 0,
  };
}

// ---- One phone: saved after every step, because a phone may drop the page while everyone is talking
const KEY = 'find-the-grinch';
/** A saved game, if it is whole. A damaged one is thrown away instead of breaking the page. */
export function load(store: Pick<Storage, 'getItem' | 'removeItem'>): Game | null {
  try {
    const g = { ...NEW, ...JSON.parse(store.getItem(KEY) ?? 'null') } as Game;
    const ids = new Set(g.players.map((p) => p.id));
    const sound = g.players.length > 0 && ids.size === g.players.length && g.players.every((p) => typeof p.name === 'string' && Number.isFinite(p.points) && SCARVES[p.scarf])
      && ['lobby', 'look', 'talk', 'vote', 'verdict', 'steal', 'scores'].includes(g.phase)
      && [g.culprits, g.looked, g.out, g.latest].every((list) => list.every((id) => ids.has(id)))
      && Array.isArray(g.used) && Array.isArray(g.options) && typeof g.votes === 'object' && typeof g.gained === 'object'
      && (g.phase === 'lobby' || (WORDS[g.hint]?.includes(g.word) && g.culprits.length > 0 && ids.has(g.first)));
    if (sound) return g;
  } catch { /* not a game at all */ }
  try { store.removeItem(KEY); } catch { /* private window */ }
  return null;
}
export function save(store: Pick<Storage, 'setItem' | 'removeItem'>, g: Game | null) {
  try { if (g?.players.length) store.setItem(KEY, JSON.stringify(g)); else store.removeItem(KEY); } catch { /* private window: play on without saving */ }
}
