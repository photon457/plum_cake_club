// Messages shared by the game (web/) and the Lambdas (infra/). See ARCHITECTURE.md §5.
// Positions are in metres on the floor plan: x to the right, y down the map.

export interface Vec2 { x: number; y: number }

export type FamilyId = 'appachan' | 'ammachi' | 'uncle' | 'aunty' | 'kuttan';
export type FamilyState = 'sleep' | 'stir' | 'search' | 'chase' | 'return';
export type GameEventType = 'poltergeist' | 'carol' | 'powerCut' | 'bedCheck' | 'cakeMoved' | 'gulfCall' | 'bells' | 'cat' | 'rain';

// WebSocket: playing together. The relay reads only `join`; everything else goes guest -> host or host -> guests.
export const MAX_COUSINS = 4;
export const MAX_MESSAGE = 8000; // characters
export const ROOM_CODE = /^[A-HJ-NP-Z]{4}$/; // no I or O, which look like 1 and 0

/** The first message. The host leaves `room` out and is given a code. */
export interface JoinMessage { type: 'join'; room?: string; name: string }
/** What the relay itself says. Messages from guests always carry `from`; these never do. */
export type RelayMessage =
  | { type: 'joined'; room: string; id: string }
  | { type: 'refused'; reason: string }
  | { type: 'arrived'; id: string; name: string } // to the host
  | { type: 'left'; id: string }                  // to the host
  | { type: 'closed' };                           // to the guests: the host is gone
export type GuestMessage =
  | { type: 'input'; seq: number; pos: Vec2; facing: number; moving: boolean; sneak: boolean; voice: number; interact: boolean; throw: boolean; aim: number; warp: number; lamp: boolean }
  | { type: 'answer'; believed: boolean }
  | { type: 'look'; look: unknown };            // what this cousin looks like; the host checks it
/** `night` goes up with each new game. The snapshot's shape belongs to the game: see web/src/net/mirror.ts. */
export type HostMessage =
  | { type: 'snapshot'; tick: number; night: number; state: unknown }
  | { type: 'diary'; text: string }
  | { type: 'lobby'; names: string[] }           // who is in the room, the host first
  | { type: 'intro' }                            // the host pressed play: everyone watches the opening film
  | { type: 'looks'; looks: Record<string, unknown> }; // how each cousin looks, by id

// HTTP API
/** One line of the talk with Ammachi. */
export interface TalkLine { who: 'child' | 'ammachi'; text: string }
/** The child's turns in one talk. On the last one Ammachi must decide. */
export const MAX_TALK_TURNS = 4;
export interface ExcuseRequest { audioBase64: string; holdingCake: boolean; room: string; text?: string; history: TalkLine[] }
/** `believed` only counts once `done`; until then `reply` asks the child something more. `heard` is what the child said. */
export interface ExcuseResponse { done: boolean; believed: boolean; reply: string; heard?: string; audioUrl?: string }
export interface GameEndRequest { names: string[]; result: 'win' | 'lose'; score: number; seconds: number; events: string[] }
export interface GameEndResponse { diary: string; audioUrl?: string }
