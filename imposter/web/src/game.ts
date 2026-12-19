// The rules: plain functions that take a game and return the next one. No React in here.
import { MAX_NAME, MAX_PLAYERS, MIN_PLAYERS, POINTS } from './config';
import { WORDS } from './words';

/** Players are known by their place in `players`. */
export interface Game {
  phase: 'setup' | 'reveal' | 'discuss' | 'guess' | 'scores';
  players: string[];
  imposterCount: number;
  /** Points from the rounds before this one. */
  scores: number[];
  usedWords: string[];
  word: string;
  imposters: number[];
  /** Whose turn it is to look behind the curtain. */
  turn: number;
  /** Everyone accused so far. */
  accused: number[];
  /** Who guessed right, ticked by the players at the end of the round. */
  credited: number[];
}

export const EMPTY: Game = { phase: 'setup', players: [], imposterCount: 1, scores: [], usedWords: [], word: '', imposters: [], turn: 0, accused: [], credited: [] };

/** Imposters always stay in the minority. */
export const maxImposters = (players: number) => Math.max(1, Math.floor((players - 1) / 2));

/** What is wrong with a new name, or '' if it is fine. */
export function nameProblem(players: string[], name: string) {
  if (!name.trim()) return 'Type a name first.';
  if (players.length >= MAX_PLAYERS) return `${MAX_PLAYERS} players is the most.`;
  if (players.some((p) => p.toLowerCase() === name.trim().toLowerCase())) return `${name.trim()} is already playing.`;
  return '';
}
export const addPlayer = (g: Game, name: string): Game =>
  nameProblem(g.players, name) ? g : { ...g, players: [...g.players, name.trim().slice(0, MAX_NAME)] };

export function removePlayer(g: Game, i: number): Game {
  const players = g.players.filter((_, at) => at !== i);
  return { ...g, players, imposterCount: Math.min(g.imposterCount, maxImposters(players.length)) };
}

function deal(g: Game, scores: number[]): Game {
  const fresh = WORDS.filter((w) => !g.usedWords.includes(w));
  const pool = fresh.length ? fresh : WORDS.filter((w) => w !== g.word);
  const word = pool[Math.floor(Math.random() * pool.length)];
  const seats = g.players.map((_, i) => i);
  const imposters = Array.from({ length: g.imposterCount }, () => seats.splice(Math.floor(Math.random() * seats.length), 1)[0]);
  return { ...g, phase: 'reveal', scores, word, imposters, usedWords: [...(fresh.length ? g.usedWords : []), word], turn: 0, accused: [], credited: [] };
}
export const startGame = (g: Game) => (g.players.length < MIN_PLAYERS ? g : deal(g, g.players.map(() => 0)));
export const nextRound = (g: Game) => deal(g, totals(g));

export const nextTurn = (g: Game): Game =>
  g.turn + 1 < g.players.length ? { ...g, turn: g.turn + 1 } : { ...g, phase: 'discuss' };

export const accuse = (g: Game, i: number): Game => (g.accused.includes(i) ? g : { ...g, accused: [...g.accused, i] });
export const caught = (g: Game) => g.imposters.filter((i) => g.accused.includes(i));

export const toggleCredit = (g: Game, i: number): Game =>
  ({ ...g, credited: g.credited.includes(i) ? g.credited.filter((c) => c !== i) : [...g.credited, i] });

export const roundPoints = (g: Game) =>
  g.players.map((_, i) => {
    if (g.imposters.includes(i)) return g.accused.includes(i) ? 0 : POINTS.survived;
    return g.credited.includes(i) ? POINTS.guessedRight : 0;
  });
export function totals(g: Game) {
  const now = roundPoints(g);
  return g.scores.map((s, i) => s + now[i]);
}

// The whole game is saved, because a phone may drop the page while everyone is talking.
const KEY = 'imposter-game-1';
export function load(): Game {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return EMPTY; }
}
export function save(g: Game) {
  try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* private mode: play on without saving */ }
}
