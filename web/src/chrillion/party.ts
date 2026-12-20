// The rules of climbing together. Runs only in the host's browser, which tells everyone the state after each change.
import { MAX_PLAYERS, type PartyState, type Player, type Result } from '../../../shared/chrillion/protocol';
import { type Question, ROUNDS, type Verdict, normalise, pick } from '../../../shared/chrillion/questions';
import { gain } from '../../../shared/chrillion/ranks';

export const ROUND_LIMIT = 52_000; // ms: the 25-second clock, plus its pauses while answers are judged

/** A guest's verdict if it is well formed, else null, which scores nothing. */
function readVerdict(value: unknown): Verdict | null {
  const { valid, name, points, share } = (value ?? {}) as Record<string, unknown>;
  if (valid !== true || typeof name !== 'string' || !name.trim() || !Number.isInteger(points) || (points as number) < 10 || (points as number) > 100) return null;
  return { valid, name: name.slice(0, 40), points: points as number, share: typeof share === 'number' ? share : undefined };
}

export class Party {
  state: PartyState;
  private questions: Question[] = [];
  private answers = new Map<string, { verdict: Verdict | null; lantern: boolean }>();
  private gone = new Map<string, { player: Player; at: number }>(); // those who dropped out of this game and may come back
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(id: string, name: string, private publish: (state: PartyState) => void) {
    this.state = { type: 'state', step: 0, phase: 'lobby', game: 0, round: 0, question: '', players: [{ id, name, points: 0, done: false, lantern: true }] };
  }

  private set(change: Partial<PartyState>) {
    this.state = { ...this.state, ...change, step: this.state.step + 1 };
    this.publish(this.state);
  }
  private everyone(change: (player: Player) => Partial<Player>): Player[] {
    return this.state.players.map((player) => ({ ...player, ...change(player) }));
  }

  arrive(id: string, wanted: string) {
    const { players, phase } = this.state;
    if (players.length >= MAX_PLAYERS || players.some((p) => p.id === id)) return;
    let name = wanted;
    for (let n = 2; players.some((p) => p.name.toLowerCase() === name.toLowerCase()); n++) name = `${wanted} ${n}`;
    this.set({ players: [...players, { id, name, points: 0, done: phase === 'ask', lantern: true }] });
  }

  /** Someone lost their connection and came in again: they get their name, height and lantern back. */
  back(id: string, was: unknown) {
    const { players } = this.state;
    const seat = players.findIndex((p) => p.id === was);
    const before = players[seat] ?? this.gone.get(String(was))?.player;
    const me = players.find((p) => p.id === id);
    if (!before || !me || was === players[0].id || id === was) return;
    const at = seat >= 0 ? seat : this.gone.get(before.id)!.at;
    this.gone.delete(before.id);
    const answer = this.answers.get(before.id);
    if (answer) { this.answers.set(id, answer); this.answers.delete(before.id); }
    const others = players.filter((p) => p.id !== was && p.id !== id);
    // Back in the same place, so everyone's star keeps its colour.
    others.splice(at, 0, { ...before, id, done: this.state.phase !== 'ask' || this.answers.has(id) });
    this.set({ players: others });
    this.settle();
  }

  /** The host is back on a new connection: these guests are still here. */
  resume(ids: string[]) {
    for (const p of this.state.players.slice(1)) if (!ids.includes(p.id)) this.leave(p.id);
    this.set({});
  }

  leave(id: string) {
    const at = this.state.players.findIndex((p) => p.id === id);
    if (at < 0) return;
    this.gone.set(id, { player: this.state.players[at], at });
    this.set({ players: this.state.players.filter((p) => p.id !== id) });
    this.settle();
  }

  start() {
    this.questions = pick(Math.floor(Math.random() * 2 ** 32));
    this.gone.clear();
    this.state = { ...this.state, game: this.state.game + 1, players: this.everyone(() => ({ points: 0, lantern: true })) };
    this.begin(0);
  }

  next() {
    if (this.state.phase !== 'reveal') return;
    if (this.state.round + 1 < ROUNDS) this.begin(this.state.round + 1);
    else this.set({ phase: 'end' });
  }

  answer(id: string, game: unknown, round: unknown, verdict: unknown, lantern: unknown = false) {
    const { phase, players } = this.state;
    if (phase !== 'ask' || game !== this.state.game || round !== this.state.round) return;
    const player = players.find((p) => p.id === id);
    if (!player || player.done) return;
    this.answers.set(id, { verdict: readVerdict(verdict), lantern: lantern === true && player.lantern });
    this.set({ players: this.everyone((p) => ({ done: p.done || p.id === id })) });
    this.settle();
  }

  stop() { clearTimeout(this.timer); }

  private begin(round: number) {
    this.answers.clear();
    this.stop();
    this.timer = setTimeout(() => this.reveal(), ROUND_LIMIT); // someone's tab may be asleep
    this.set({ phase: 'ask', round, question: this.questions[round].id, players: this.everyone(() => ({ done: false, last: undefined })) });
  }
  private settle() {
    if (this.state.phase === 'ask' && this.state.players.every((p) => p.done)) this.reveal();
  }
  private reveal() {
    this.stop();
    const here = new Set(this.state.players.map((p) => p.id));
    const said = new Map<string, { same: number; points: number }>();
    for (const [id, { verdict }] of this.answers) {
      if (!verdict || !here.has(id)) continue;
      const key = normalise(verdict.name), before = said.get(key) ?? { same: 0, points: 0 };
      // Each was judged a moment after the last, so the points can differ a little: all get the best of them.
      said.set(key, { same: before.same + 1, points: Math.max(before.points, verdict.points) });
    }
    this.set({
      phase: 'reveal',
      players: this.everyone((p) => {
        const { verdict, lantern } = this.answers.get(p.id) ?? { verdict: null, lantern: false };
        const { same, points } = (verdict && said.get(normalise(verdict.name))) ?? { same: 1, points: 0 };
        const last: Result | null = verdict && { name: verdict.name, points, share: verdict.share, same, lantern, gained: gain(points, same, lantern) };
        return { done: true, last, lantern: p.lantern && !lantern, points: p.points + (last?.gained ?? 0) };
      }),
    });
  }
}
