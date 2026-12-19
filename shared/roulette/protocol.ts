// Resolution Roulette: what travels between the phones and the server. See ARCHITECTURE.md §11.
// The server runs the game and tells each phone only what that player may know.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const MAX_TEXT = 140;
export const MAX_NAME = 16;
/** Five letters, so nobody mixes it up with a four-letter code for Don't Wake Appachan. No I or O. */
export const ROULETTE_CODE = /^[A-HJ-NP-Z]{5}$/;
export const CAPSULE_ID = /^[0-9a-f]{32}$/;
/** Appachan slips in resolutions of his own, so nobody can work out the authors by elimination. */
export const HOUSE = 'house';

export type Phase = 'lobby' | 'write' | 'guess' | 'reveal' | 'scores' | 'sealing' | 'sealed';
export type Verdict = 'fair' | 'slander';

export type ClientMessage =
  | { type: 'join'; name: string; room?: string; token?: string } // no room: open a new one. token: coming back
  | { type: 'trial'; on: boolean }                                // host: the tin opens after a minute
  | { type: 'start' }                                             // host
  | { type: 'write'; other: string; own: string }
  | { type: 'guess'; target: string; author: string }
  | { type: 'verdict'; verdict: Verdict }
  | { type: 'next' }                                              // host
  | { type: 'seal' }                                              // host: start sealing, or seal now instead of at midnight
  | { type: 'again' }                                             // host
  | { type: 'leave' }
  | { type: 'poke' }                                              // a deadline has passed on my screen
  | { type: 'alive' }
  | { type: 'capsule'; id: string }
  | { type: 'kept'; id: string; voter: string; about: string; kept: boolean };

export interface PersonView { id: string; name: string; here: boolean; done: boolean }
export interface GuessResult { id: string; target: boolean; author: boolean; points: number }
export interface CardView {
  number: number; of: number; text: string;
  mine: boolean; // you wrote it: guess anyway, as a bluff
  guess?: { target: string; author: string };
  /** Only once everyone has guessed. */
  answer?: { target: string; author: string; results: GuessResult[]; fooled: number; line: string; verdict?: Verdict };
}
export interface ScoreView { id: string; detective: number; liar: number }
export interface RoomView {
  type: 'room'; version: number; now: number;
  code: string; phase: Phase; you: string; host: string; trial: boolean; ai: boolean;
  year: number; // the year the resolutions are for
  opensAt: number;
  deadline?: number;
  people: PersonView[];
  writeFor?: string;
  card?: CardView;
  scores?: ScoreView[];
  detectives?: string[]; liars?: string[];
  sealAt?: number; midnight?: boolean;
  capsule?: string;
}
export interface CapsuleCard { text: string; author: string; verdict?: Verdict }
export interface CapsulePerson {
  id: string; name: string;
  own?: string; prophecy?: string; detective?: number; liar?: number; cards?: CapsuleCard[]; kept?: Record<string, boolean>;
}
export interface CapsuleView {
  type: 'capsule'; now: number; id: string; year: number; sealedAt: number; opensAt: number; open: boolean; people: CapsulePerson[];
}
export type ServerMessage =
  | { type: 'joined'; room: string; token: string }
  | { type: 'refused'; reason: string; gone?: boolean } // gone: forget the saved room
  | { type: 'nothing'; id: string }                     // there is no such capsule
  | RoomView | CapsuleView;
