// The rules of playing together. Runs only in the host's browser, which tells everyone the state after each change.
import { MAX_PLAYERS, type PartyState, type Player } from '../../shared/protocol';
import { type Question, ROUNDS, TIERS, type Verdict, pick } from '../../shared/questions';

export const ROUND_LIMIT = 45_000; // ms: the 25-second clock, plus its pauses while answers are judged

/** A guest's verdict if it is well formed, else null, which scores nothing. */
function readVerdict(value: unknown): Verdict | null {
  const { valid, name, points, share } = (value ?? {}) as Record<string, unknown>;
  if (valid !== true || typeof name !== 'string' || !(TIERS as unknown[]).includes(points)) return null;
  return { valid, name: name.slice(0, 40), points: points as number, share: typeof share === 'number' ? share : undefined };
}

export class Party {
  state: PartyState;
  private questions: Question[] = [];
  private answers = new Map<string, Verdict | null>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(id: string, name: string, private publish: (state: PartyState) => void) {
    this.state = { type: 'state', step: 0, phase: 'lobby', game: 0, round: 0, question: '', players: [{ id, name, points: 0, done: false }] };
  }

  private set(change: Partial<PartyState>) {
    this.state = { ...this.state, ...change, step: this.state.step + 1 };
    this.publish(this.state);
  }
  private everyone(change: (player: Player) => Partial<Player>): Player[] {
    return this.state.players.map((player) => ({ ...player, ...change(player) }));
  }

  arrive(id: string, name: string) {
    const { players, phase } = this.state;
    if (players.length < MAX_PLAYERS) this.set({ players: [...players, { id, name, points: 0, done: phase === 'ask' }] });
  }

  leave(id: string) {
    this.set({ players: this.state.players.filter((p) => p.id !== id) });
    this.settle();
  }

  start() {
    this.questions = pick(Math.floor(Math.random() * 2 ** 32));
    this.state = { ...this.state, game: this.state.game + 1, players: this.everyone(() => ({ points: 0 })) };
    this.begin(0);
  }

  next() {
    if (this.state.phase !== 'reveal') return;
    if (this.state.round + 1 < ROUNDS) this.begin(this.state.round + 1);
    else this.set({ phase: 'end' });
  }

  answer(id: string, game: unknown, round: unknown, verdict: unknown) {
    const { phase, players } = this.state;
    if (phase !== 'ask' || game !== this.state.game || round !== this.state.round) return;
    if (!players.some((p) => p.id === id && !p.done)) return;
    this.answers.set(id, readVerdict(verdict));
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
    this.set({
      phase: 'reveal',
      players: this.everyone((p) => {
        const last = this.answers.get(p.id) ?? null;
        return { done: true, last, points: p.points + (last?.points ?? 0) };
      }),
    });
  }
}
