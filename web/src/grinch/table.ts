// Own phones: the host's browser runs the game and tells everyone what they may know after each change.
// The relay sends the host's messages to every guest alike, so each guest's card is scrambled with numbers only that guest and the host have.
import { MAX_PLAYERS } from '../../../shared/chrillion/protocol';
import { type Card, type Game, type View, NEW, addPlayer, cardOf, carryOn, count, deal, everyoneVoted, look, maxGrinches, removePlayer, startTalk, startVote, steal, toLobby, viewOf, vote } from './game';

const CARD = 64, ROUNDS = 12; // bytes on a card, always the same, so its length says nothing; rounds before the numbers repeat
export const PAD = CARD * ROUNDS * 2; // letters
export const newPad = () => Array.from(crypto.getRandomValues(new Uint8Array(CARD * ROUNDS)), (n) => n.toString(16).padStart(2, '0')).join('');
const isPad = (value: unknown): value is string => typeof value === 'string' && value.length === PAD && /^[0-9a-f]+$/.test(value);

const bytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const mixed = (data: Uint8Array, pad: string, round: number) => { const key = bytes(pad.slice((round % ROUNDS) * CARD * 2, (round % ROUNDS + 1) * CARD * 2)); return data.map((b, i) => b ^ key[i]); };
export function seal(card: Card, pad: string, round: number): string {
  const plain = new Uint8Array(CARD);
  plain.set(new TextEncoder().encode(`${card.grinch ? 1 : 0}|${card.word}|${card.hint}`).slice(0, CARD));
  return Array.from(mixed(plain, pad, round), (n) => n.toString(16).padStart(2, '0')).join('');
}
export function unseal(sealed: string, pad: string, round: number): Card {
  const [grinch, word, hint] = new TextDecoder().decode(mixed(bytes(sealed), pad, round)).replace(/\0+$/, '').split('|');
  return { grinch: grinch === '1', word, hint };
}

export interface StateMessage { type: 'state'; step: number; view: View; cards: Record<string, string> }
export type GuestMessage =
  | { type: 'hello'; pad: string }
  | { type: 'back'; was: string; pad: string } // after a lost connection: "I was this player", proved with the old pad
  | { type: 'looked'; round: number }
  | { type: 'vote'; round: number; suspect: string }
  | { type: 'steal'; round: number; pick: string }
  | { type: 'bye' };

export class Table {
  game: Game;
  private step = 0;
  private pads = new Map<string, string>();
  private gone = new Map<string, Game['players'][number]>(); // left the lobby, and may come back
  private clock: ReturnType<typeof setTimeout> | undefined;

  constructor(private me: string, name: string, private publish: (message: StateMessage) => void) { this.game = addPlayer(NEW, me, name); }

  tell() {
    const cards: Record<string, string> = {};
    for (const p of this.game.players) {
      const card = cardOf(this.game, p.id), pad = this.pads.get(p.id);
      if (card && pad) cards[p.id] = seal(card, pad, this.game.round);
    }
    this.publish({ type: 'state', step: ++this.step, view: viewOf(this.game, Date.now()), cards });
  }
  private set(next: Game) {
    if (next === this.game) return;
    const before = this.game.phase;
    this.game = next;
    if (next.phase !== before) {
      clearTimeout(this.clock);
      if (next.phase === 'talk' && next.ends) this.clock = setTimeout(() => this.vote(), next.ends - Date.now());
    }
    this.tell();
  }
  /** Somebody was the last one we were waiting for. */
  private settle(g: Game): Game {
    if (g.phase === 'look') return startTalk(g, Date.now());
    return g.phase === 'vote' && Object.keys(g.votes).length && everyoneVoted(g) ? count(g) : g;
  }

  arrive(id: string, name: string) {
    if (this.game.players.some((p) => p.id === id) || this.game.players.filter((p) => !p.away).length >= MAX_PLAYERS) return;
    this.set(addPlayer(this.game, id, name));
  }
  leave(id: string, forGood = false) {
    const player = this.game.players.find((p) => p.id === id);
    if (!player || id === this.me) return;
    if (this.game.phase === 'lobby' || !player.dealt) {
      if (!forGood) this.gone.set(id, player);
      this.set(removePlayer(this.game, id));
    } else this.set(this.settle({ ...this.game, players: this.game.players.map((p) => (p.id === id ? { ...p, away: true } : p)) }));
  }
  receive(from: string, m: Record<string, unknown>) {
    const g = this.game;
    if (m.type === 'hello' && isPad(m.pad) && !this.pads.has(from)) { this.pads.set(from, m.pad); this.tell(); }
    else if (m.type === 'back') this.back(from, String(m.was), m.pad);
    else if (m.type === 'bye') this.leave(from, true);
    else if (m.round !== g.round) return; // late, from a round that is over
    else if (m.type === 'looked') this.set(look(g, from, Date.now()));
    else if (m.type === 'vote') this.ballot(from, String(m.suspect));
    else if (m.type === 'steal' && g.latest.includes(from) && g.culprits.includes(from)) this.set(steal(g, String(m.pick)));
  }
  ballot(id: string, suspect: string) { if (!this.game.votes[id]) this.set(this.settle(vote(this.game, id, suspect))); }

  private back(id: string, was: string, pad: unknown) {
    if (!isPad(pad) || this.pads.get(was) !== pad || was === this.me || id === was) return;
    const old = this.game.players.find((p) => p.id === was) ?? this.gone.get(was);
    if (!old) return;
    this.gone.delete(was);
    this.pads.delete(was);
    this.pads.set(id, pad);
    const players = this.game.players.some((p) => p.id === was) ? this.game.players.filter((p) => p.id !== id) : this.game.players.map((p) => (p.id === id ? old : p));
    // Their old id is in the votes, the cards and the order of play, so it is changed everywhere at once.
    const next = JSON.parse(JSON.stringify({ ...this.game, players }).replaceAll(JSON.stringify(was), JSON.stringify(id))) as Game;
    this.set({ ...next, players: next.players.map((p) => (p.id === id ? { ...old, id, away: false } : p)) });
  }

  // What the host presses
  settings(grinches: number, minutes: number) { this.set({ ...this.game, grinches: Math.max(1, Math.min(grinches, maxGrinches(this.game.players.length))), minutes: Math.max(0, Math.min(10, minutes)) }); }
  start() { this.parting(deal(this.game)); }
  looked() { this.set(look(this.game, this.me, Date.now())); }
  /** Starts the talking even though somebody has not looked. */
  hurry() { const g = this.game; if (g.phase === 'look') this.set(startTalk({ ...g, looked: g.players.filter((p) => p.dealt).map((p) => p.id) }, Date.now())); }
  vote() { this.set(startVote(this.game)); }
  count() { this.set(count(this.game)); }
  carryOn() { this.set(carryOn(this.game)); }
  steal(pick: string) { this.set(steal(this.game, pick)); }
  again() { this.parting(toLobby(this.game)); }
  /** A new round goes on without those who are away, but keeps their points for when they come back. */
  private parting(next: Game) {
    for (const p of this.game.players) if (!next.players.some((q) => q.id === p.id)) this.gone.set(p.id, { ...p, dealt: false, points: next.phase === 'lobby' ? 0 : p.points });
    this.set(next);
  }
  stop() { clearTimeout(this.clock); }
}
