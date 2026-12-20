// Own phones: the host's browser runs the game and tells everyone what they may know after each change.
// The relay sends the host's messages to every guest alike, so each guest's card is scrambled with numbers only that guest and the host have.
import { MAX_PLAYERS } from '../../../shared/chrillion/protocol';
import { type Card, type Game, type View, NEW, addPlayer, cardOf, carryOn, clue, count, deal, everyoneVoted, look, maxGrinches, nextClue, removePlayer, startTalk, startVote, steal, tells, tidy, toLobby, turnOf, viewOf, vote } from './game';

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

export const CHAT_LENGTH = 140;
export type HostMessage =
  | { type: 'state'; step: number; view: View }
  | { type: 'cards'; round: number; cards: Record<string, string> } // apart from the state, which would grow too long for the relay
  | { type: 'chat'; id: string; text: string };
export type GuestMessage =
  | { type: 'hello'; pad: string }
  | { type: 'back'; was: string; pad: string } // after a lost connection: "I was this player", proved with the old pad
  | { type: 'looked'; round: number }
  | { type: 'clue'; round: number; text: string }
  | { type: 'chat'; text: string }
  | { type: 'vote'; round: number; suspect: string }
  | { type: 'steal'; round: number; pick: string }
  | { type: 'bye' };

export class Table {
  game: Game;
  private step = 0;
  private pads = new Map<string, string>();
  private gone = new Map<string, Game['players'][number]>(); // left the lobby, and may come back
  private clock: ReturnType<typeof setTimeout> | undefined;

  constructor(private me: string, name: string, private publish: (message: HostMessage) => void) { this.game = addPlayer({ ...NEW, typed: true }, me, name); }

  private dealtCards = '';
  tell() {
    const cards: Record<string, string> = {};
    for (const p of this.game.players) {
      const card = cardOf(this.game, p.id), pad = this.pads.get(p.id);
      if (card && pad) cards[p.id] = seal(card, pad, this.game.round);
    }
    const message: HostMessage = { type: 'cards', round: this.game.round, cards }, now = JSON.stringify(message);
    if (now !== this.dealtCards && Object.keys(cards).length) this.publish(message);
    this.dealtCards = now;
    this.publish({ type: 'state', step: ++this.step, view: viewOf(this.game, Date.now()) });
  }
  private set(next: Game) {
    if (next === this.game) return;
    const before = this.game;
    this.game = next;
    if (next.phase !== before.phase || next.ends !== before.ends) {
      clearTimeout(this.clock);
      if (next.ends) this.clock = setTimeout(() => this.timeUp(), next.ends - Date.now());
    }
    this.tell();
  }
  /** Somebody was the last one we were waiting for. */
  private settle(g: Game): Game {
    if (g.phase === 'look') return startTalk(g, Date.now());
    if (g.phase === 'clue') return g.players.find((p) => p.id === turnOf(g))?.away ? nextClue(g, Date.now()) : g;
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
    else if (m.type === 'chat') this.chat(from, String(m.text));
    else if (m.round !== g.round) return; // late, from a round that is over
    else if (m.type === 'looked') this.set(look(g, from, Date.now()));
    else if (m.type === 'clue') this.clue(from, String(m.text));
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
  settings(grinches: number, minutes: number, typed = this.game.typed) { this.set({ ...this.game, typed, grinches: Math.max(1, Math.min(grinches, maxGrinches(this.game.players.length))), minutes: Math.max(0, Math.min(10, minutes)) }); }
  start() { this.parting(deal(this.game)); }
  looked() { this.set(look(this.game, this.me, Date.now())); }
  /** Starts the talking even though somebody has not looked. */
  hurry() { const g = this.game; if (g.phase === 'look') this.set(startTalk({ ...g, looked: g.players.filter((p) => p.dealt).map((p) => p.id) }, Date.now())); }
  vote() { this.set(startVote(this.game)); }
  clue(id: string, text: string) { this.set(clue(this.game, id, text, Date.now())); }
  /** Nobody has said anything in time, or the host moves things along. */
  timeUp() { const g = this.game; if (g.phase === 'clue') this.set(clue(g, turnOf(g), '', Date.now())); else this.vote(); }
  /** Chat goes out as it comes, except a snowman giving the word away in the middle of a round. */
  chat(id: string, text: string) {
    const g = this.game, said = tidy(text, CHAT_LENGTH), open = ['lobby', 'talk', 'scores'].includes(g.phase);
    if (!said || !open || !g.players.some((p) => p.id === id)) return;
    if (g.phase === 'talk' && !g.culprits.includes(id) && tells(said, g.word)) return;
    this.publish({ type: 'chat', id, text: said });
  }
  /** The host is back on a new connection: these guests are still here. */
  resume(ids: string[]) {
    for (const p of this.game.players) if (p.id !== this.me && !p.away && !ids.includes(p.id)) this.leave(p.id);
    this.tell();
  }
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
