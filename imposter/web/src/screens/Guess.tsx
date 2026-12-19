import { useState } from 'react';
import type { ScreenProps } from '../App';
import { Fireworks } from '../components/Sky';
import { accuse, caught } from '../game';

/** A snowman who takes a wrong guess badly. */
const MeltingSnowman = () => (
  <svg viewBox="0 0 160 170" aria-hidden="true" className="mx-auto w-44">
    <ellipse cx="80" cy="160" rx="62" ry="9" fill="#c9dccf" />
    <g className="animate-melt" style={{ transformOrigin: '80px 160px' }}>
      <circle cx="80" cy="118" r="42" fill="#fffaf0" />
      <circle cx="80" cy="58" r="29" fill="#fffaf0" />
      <path d="M52 78q28 14 56 0l3 12q-31 14-62 0z" fill="#b3131f" />
      <circle cx="70" cy="52" r="3.5" />
      <circle cx="90" cy="52" r="3.5" />
      <path d="M80 57l20 4-20 4z" fill="#e8772e" />
      <path d="M72 75q8-7 16 0" fill="none" stroke="#000" strokeWidth="3" strokeLinecap="round" />
      <path d="M58 36h44v-5H92V9H68v22H58z" fill="#06190f" />
    </g>
  </svg>
);

export function Guess({ game, go }: ScreenProps) {
  const left = game.imposters.length - caught(game).length;
  const [picked, setPicked] = useState<number>();
  // After a reload with every imposter caught, go straight back to the last verdict.
  const [verdict, setVerdict] = useState(left === 0 ? game.accused.at(-1) : undefined);
  const toScores = () => go({ ...game, phase: 'scores' }, 'tap');

  if (verdict !== undefined) {
    const right = game.imposters.includes(verdict);
    return (
      <div className="my-auto text-center">
        {right && <Fireworks />}
        <div role="status" className={right ? 'animate-pop' : 'animate-droop'}>
          {!right && <MeltingSnowman />}
          <h1 className="mt-5 text-[2.7rem]"><span className="text-gold">{game.players[verdict]}</span> {right ? 'WAS the imposter!' : 'was NOT the imposter'}</h1>
        </div>
        {right && left > 0 && <p className="mt-3">{left} more to find.</p>}
        <div className="mt-10">
          {left === 0
            ? <button type="button" className="btn" onClick={toScores}>See the scores</button>
            : <button type="button" className="btn" onClick={() => { setVerdict(undefined); setPicked(undefined); go(game, 'tap'); }}>{right ? 'Keep guessing' : 'Guess again'}</button>}
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="text-center">
        <h1 className="text-[2.4rem]">Guess the Imposter</h1>
        <p className="mt-1 text-frost">Agree on a name, tap it, then press Guess.</p>
      </header>
      <ul className="grid grid-cols-2 gap-3">
        {game.players.map((p, i) => {
          const look = game.accused.includes(i) ? 'border-transparent font-normal text-frost' : picked === i ? 'border-gold bg-velvet font-bold' : 'border-transparent bg-fir font-bold';
          return (
            <li key={p}>
              <button
                type="button" disabled={game.accused.includes(i)} aria-pressed={picked === i} onClick={() => { setPicked(i); go(game, 'tap'); }}
                className={`min-h-[64px] w-full rounded-[14px] border-3 p-2 leading-tight break-words ${look}`}
              >
                {p}{game.accused.includes(i) && <span className="block text-[1rem]">{game.imposters.includes(i) ? 'caught' : 'not the imposter'}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto grid gap-5">
        <button type="button" className="btn" disabled={picked === undefined} onClick={() => {
          go(accuse(game, picked!), game.imposters.includes(picked!) ? 'win' : 'lose');
          setVerdict(picked);
        }}>Guess</button>
        <button type="button" className="btn-quiet" onClick={toScores}>Reveal Imposter</button>
      </div>
    </>
  );
}
