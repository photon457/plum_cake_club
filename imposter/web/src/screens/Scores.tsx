import type { ScreenProps } from '../App';
import { POINTS } from '../config';
import { caught, nextRound, roundPoints, toggleCredit, totals } from '../game';

export function Scores({ game, go }: ScreenProps) {
  const { players, imposters } = game;
  const now = roundPoints(game), sums = totals(game);
  const board = players.map((name, i) => ({ name, i })).sort((a, b) => sums[b.i] - sums[a.i]);
  const found = caught(game).length, away = imposters.length - found;

  return (
    <>
      <header className="animate-pop text-center">
        <p className="text-frost">{imposters.length > 1 ? 'The imposters were' : 'The imposter was'}</p>
        <h1 className="text-[2.5rem] text-gold">{new Intl.ListFormat('en').format(imposters.map((i) => players[i]))}</h1>
        <p className="mt-3 text-frost">The secret word was</p>
        <h2 className="text-[2rem]">{game.word}</h2>
        {away > 0 && <p className="mt-3">{away > 1 ? `${away} imposters got away: +${POINTS.survived} each.` : `${found ? 'One' : 'The'} imposter got away: +${POINTS.survived}.`}</p>}
      </header>

      {found > 0 && (
        <section>
          <h2 className="text-[1.5rem]">Who guessed right?</h2>
          <p className="mb-2 text-frost">Tap everyone who did. +{POINTS.guessedRight} each.</p>
          <ul className="grid grid-cols-2 gap-2">
            {players.map((p, i) => !imposters.includes(i) && (
              <li key={p}>
                <button
                  type="button" aria-pressed={game.credited.includes(i)} onClick={() => go(toggleCredit(game, i), 'tap')}
                  className={`min-h-[52px] w-full rounded-[12px] border-3 px-2 leading-tight font-bold break-words ${game.credited.includes(i) ? 'border-gold bg-velvet' : 'border-transparent bg-fir'}`}
                >{p}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-1 text-[1.5rem]">Leaderboard</h2>
        <ol>
          {board.map(({ name, i }) => (
            <li key={name} className="flex items-baseline gap-3 border-b border-fir py-1.5">
              <span className="w-7 font-display text-[1.4rem] text-gold">{1 + sums.filter((s) => s > sums[i]).length}</span>
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {now[i] > 0 && <span className="text-gold">+{now[i]}</span>}
              <b className="w-8 text-right text-[1.4rem] tabular-nums">{sums[i]}</b>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-auto grid gap-4">
        <button type="button" className="btn" onClick={() => go(nextRound(game), 'start')}>Next Round</button>
        <button type="button" className="btn-quiet" onClick={() => go({ ...game, phase: 'setup' }, 'tap')}>New Game</button>
      </div>
    </>
  );
}
