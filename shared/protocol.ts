// Messages shared by the game (web/) and the Lambdas (infra/). See ARCHITECTURE.md §5.
// Positions are in metres on the floor plan: x to the right, y down the map.

export interface Vec2 { x: number; y: number }

export type Role = 'host' | 'player' | 'spectator';
export type FamilyId = 'appachan' | 'ammachi' | 'uncle' | 'aunty' | 'kuttan';
export type FamilyState = 'sleep' | 'stir' | 'search' | 'chase' | 'return';
export type Action = 'hide' | 'grab' | 'open' | 'throw';
export type PingKind = 'stop' | 'go' | 'adult' | 'cake';
export type GameEventType = 'poltergeist' | 'carol' | 'powerCut' | 'bedCheck' | 'cakeMoved' | 'gulfCall' | 'bells' | 'cat';

export interface PlayerSnapshot { id: string; pos: Vec2; rot: number; anim: string }
export interface FamilySnapshot { id: FamilyId; pos: Vec2; state: FamilyState; torchDir: number; wake: number }

export type ClientMessage =
  | { type: 'join'; room: string; name: string; role: Role }
  | { type: 'start'; seed: number; players: { id: string; name: string; role: Role }[] }
  | { type: 'input'; seq: number; pos: Vec2; rot: number; anim: string; noise: number; action?: Action }
  | { type: 'snapshot'; tick: number; family: FamilySnapshot[]; players: PlayerSnapshot[]; changed: { id: string; state: string }[] }
  | { type: 'event'; event: GameEventType; room: string }
  | { type: 'ping'; kind: PingKind; pos: Vec2 }
  | { type: 'trigger'; event: GameEventType }
  | { type: 'caught'; playerId: string }
  | { type: 'verdict'; playerId: string; believed: boolean; reply: string }
  | { type: 'end'; result: 'win' | 'lose'; score: number };

// HTTP API
export interface ExcuseRequest { audioBase64: string; holdingCake: boolean; room: string; text?: string }
export interface ExcuseResponse { believed: boolean; reply: string; audioUrl?: string }
export interface GameEndRequest { names: string[]; result: 'win' | 'lose'; score: number; seconds: number; events: string[] }
export interface GameEndResponse { diary: string; audioUrl?: string }
