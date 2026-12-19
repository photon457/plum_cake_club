import { useState, type FormEvent } from 'react';
import type { ScreenProps } from '../App';
import { MAX_NAME, MAX_PLAYERS, MIN_PLAYERS } from '../config';
import { addPlayer, maxImposters, nameProblem, removePlayer, startGame } from '../game';

export function Setup({ game, go }: ScreenProps) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const { players, imposterCount } = game;
  const missing = MIN_PLAYERS - players.length;

  const add = (e: FormEvent) => {
    e.preventDefault();
    const wrong = nameProblem(players, name);
    setProblem(wrong);
    if (!wrong) { go(addPlayer(game, name), 'tap'); setName(''); }
  };
  const setCount = (n: number) => go({ ...game, imposterCount: n }, 'tap');

  return (
    <>
      <header className="text-center">
        <h1 className="text-[2.9rem] text-gold">Christmas Imposter</h1>
        <p className="mt-2 text-frost">One phone, one secret word. Everyone sees it except the imposter.</p>
      </header>

      <section>
        <h2 className="mb-2 text-[1.6rem]">Who is playing?</h2>
        <form onSubmit={add} className="flex gap-2">
          <input
            value={name} onChange={(e) => { setName(e.target.value); setProblem(''); }} maxLength={MAX_NAME}
            aria-label="Player name" placeholder="Player name" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done"
            aria-invalid={!!problem} aria-describedby="name-problem"
            className="min-h-[60px] min-w-0 flex-1 rounded-[14px] bg-snow px-4 text-[1.3rem] text-pine placeholder:text-[#5d7267]"
          />
          <button className="btn w-auto!">Add</button>
        </form>
        <p id="name-problem" role="alert" className="mt-2 text-gold">{problem}</p>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {players.map((p, i) => (
            <li key={p} className="flex items-center rounded-[12px] bg-fir pl-3">
              <span className="min-w-0 flex-1 truncate">{p}</span>
              <button
                type="button" aria-label={`Remove ${p}`} onClick={() => { setProblem(''); go(removePlayer(game, i), 'tap'); }}
                className="grid h-12 w-11 shrink-0 place-items-center text-[1.6rem] leading-none text-frost"
              >×</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex items-center justify-between">
        <h2 id="count-label" className="text-[1.6rem]">Imposters</h2>
        <div role="group" aria-labelledby="count-label" className="flex items-center gap-2">
          <button type="button" aria-label="Fewer imposters" disabled={imposterCount <= 1} onClick={() => setCount(imposterCount - 1)} className="btn-quiet w-14! p-0! disabled:opacity-40">−</button>
          <output className="w-10 text-center font-display text-[2rem]">{imposterCount}</output>
          <button type="button" aria-label="More imposters" disabled={imposterCount >= maxImposters(players.length)} onClick={() => setCount(imposterCount + 1)} className="btn-quiet w-14! p-0! disabled:opacity-40">+</button>
        </div>
      </section>

      <div className="mt-auto">
        <p className="mb-2 text-center text-frost">
          {missing > 0 ? `Add ${missing} more ${missing === 1 ? 'player' : 'players'} to start.` : `${players.length} of ${MAX_PLAYERS} players.`}
        </p>
        <button type="button" className="btn" disabled={missing > 0} onClick={() => go(startGame(game), 'start')}>Start Game</button>
      </div>
    </>
  );
}
