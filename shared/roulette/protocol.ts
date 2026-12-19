// Resolution Roulette: what travels between the phones and the server. See ARCHITECTURE.md §11.
// The server runs the game and tells each phone only what that player may know.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const MAX_TEXT = 140;
/** Times the names can be drawn before the tin is sealed. */
export const MAX_HANDS = 3;
export const MAX_NAME = 16;
/** The room's part of a code (see shared/codes.ts). No I or O. Rooms opened before the change have five letters. */
export const ROULETTE_CODE = /^[A-HJ-NP-Z]{4,5}$/;
export const CAPSULE_ID = /^[0-9a-f]{32}$/;
/** Appachan slips in resolutions of his own, so nobody can work out the authors by elimination. */
export const HOUSE = 'house';

export type Phase = 'lobby' | 'write' | 'guess' | 'reveal' | 'scores' | 'sealing' | 'sealed';
export type Verdict = 'fair' | 'slander';

export type ClientMessage =
  | { type: 'join'; name: string; room?: string; token?: string } // no room: open a new one. token: coming back
  | { type: 'trial'; on: boolean }                                // host: the tin opens after a minute
  | { type: 'start' }                                             // host
  | { type: 'write'; other: string; own: string; late?: boolean } // late: time is up, take whatever there is
  | { type: 'guess'; card: number; target: string; author: string; sure?: boolean }
  | { type: 'verdict'; card: number; verdict: Verdict }
  | { type: 'next' }                                              // host
  | { type: 'more' }                                              // host: draw names again before sealing
  | { type: 'seal' }                                              // host
  | { type: 'again' }                                             // host
  | { type: 'leave' }
  | { type: 'poke' }                                              // a deadline has passed on my screen
  | { type: 'alive' }
  | { type: 'capsule'; id: string }
  | { type: 'witness'; id: string; voter: string; about: string; on: boolean }; // I will check on them this year

export interface PersonView { id: string; name: string; here: boolean; done: boolean }
export interface Guess { target: string; author: string; sure?: boolean }
/** `said` is what they guessed; the two flags say which parts were right. */
export interface GuessResult { id: string; said: Guess; target: boolean; author: boolean; points: number }
export interface CardView {
  number: number; of: number; text: string;
  mine: boolean; // you wrote it: guess anyway, as a bluff
  guess?: Guess;
  canSwear: boolean; // once in each hand: double or nothing
  /** Only once everyone has guessed. */
  answer?: { target: string; author: string; results: GuessResult[]; fooled: number; earned: number; bluff?: string; line: string; verdict?: Verdict };
}
export interface ScoreView { id: string; detective: number; liar: number }
export interface RoomView {
  type: 'room'; version: number; now: number;
  code: string; phase: Phase; you: string; host: string; trial: boolean; ai: boolean;
  year: number; // the year the resolutions are for
  opensAt: number;
  hand: number;
  deadline?: number;
  people: PersonView[];
  writeFor?: string; // missing if you came in after the draw
  needOwn?: boolean;
  card?: CardView;
  scores?: ScoreView[];
  detectives?: string[]; liars?: string[];
  sealAt?: number;
  capsule?: string;
}
export interface CapsuleCard { text: string; author: string; verdict?: Verdict }
export interface CapsulePerson {
  id: string; name: string;
  own?: string; prophecy?: string; detective?: number; liar?: number; cards?: CapsuleCard[];
  witnesses?: string[]; // who has promised to check on them
}
export interface CapsuleView {
  type: 'capsule'; now: number; id: string; year: number; sealedAt: number; opensAt: number; trial: boolean; open: boolean; people: CapsulePerson[];
}
export type ServerMessage =
  | { type: 'joined'; room: string; token: string }
  | { type: 'refused'; reason: string; gone?: boolean } // gone: forget the saved room
  | { type: 'nothing'; id: string }                     // there is no such capsule
  | RoomView | CapsuleView;
