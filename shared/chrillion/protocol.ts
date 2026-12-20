// WebSocket messages for climbing together. The relay reads only `join`; everything else goes guest -> host or host -> guests.
import type { Verdict } from './questions';

export const MAX_PLAYERS = 8;
export const MAX_MESSAGE = 4096; // characters
export const ROOM_CODE = /^[A-HJ-NP-Z]{4}$/;

/**
 * The first message. The host leaves `room` out and is given a code.
 * A host who sends a secret `key` may lose the connection: the room waits, and joining with room and key takes it up again.
 */
export interface JoinMessage { type: 'join'; room?: string; name: string; key?: string }
export const HOST_AWAY = 120_000; // ms guests wait for a host to come back

export type RelayMessage =
  | { type: 'joined'; room: string; id: string }
  | { type: 'refused'; reason: string }
  | { type: 'arrived'; id: string; name: string } // to the host
  | { type: 'left'; id: string }                  // to the host
  | { type: 'members'; ids: string[] }            // to a host who came back: the guests still here
  | { type: 'waiting' }                           // to the guests: the host lost the connection and may come back
  | { type: 'closed' };                           // to the guests: the host has gone

/** How one question went for one player. */
export interface Result {
  name: string;
  /** What the answer itself is worth, which sets its rank. */
  points: number;
  /** What the player climbed for it. */
  gained: number;
  lantern: boolean;
  /** How many players gave this answer, this one included. */
  same: number;
  share?: number;
  note?: string;
}
export interface Player {
  id: string;
  name: string;
  points: number;
  /** Has finished this question, or arrived too late for it. */
  done: boolean;
  /** Has not lit the lantern yet in this climb. */
  lantern: boolean;
  /** This question's result, shown only once everyone is done. Null: no answer that counts. */
  last?: Result | null;
}
/** Host -> guests, after every change. */
export interface PartyState {
  type: 'state';
  /** Goes up with every change: messages can overtake each other on the way. */
  step: number;
  phase: 'lobby' | 'ask' | 'reveal' | 'end';
  game: number;
  round: number;
  question: string;
  players: Player[]; // the host is first
}
/** Guest -> host. */
export interface DoneMessage { type: 'done'; game: number; round: number; verdict: Verdict | null; lantern: boolean }
/** Guest -> host, after a lost connection: "I was this player". */
export interface BackMessage { type: 'back'; was: string }
/** Guest -> host, and then host -> guests with the player's id: someone rang their bell. */
export interface RingMessage { type: 'ring'; id?: string }
