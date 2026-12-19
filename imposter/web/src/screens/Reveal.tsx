import { useState } from 'react';
import type { ScreenProps } from '../App';
import { Curtain } from '../components/Curtain';
import { nextTurn } from '../game';

/** One player's look. App gives it a new key each turn, so it always starts with passing the phone. */
export function Reveal({ game, go }: ScreenProps) {
  const [here, setHere] = useState(false);
  const [seen, setSeen] = useState(false);
  const name = game.players[game.turn];
  const last = game.turn === game.players.length - 1;

  if (!here) return (
    <div className="my-auto text-center">
      <p className="text-frost">Player {game.turn + 1} of {game.players.length}</p>
      <h1 className="mt-2 mb-10 text-[2.4rem]">Pass the phone to <span className="block text-[3.4rem] text-gold">{name}</span></h1>
      <button type="button" className="btn" onClick={() => { setHere(true); go(game, 'tap'); }}>I’m {name}</button>
    </div>
  );
  return (
    <>
      <p className="text-center">For <b>{name}</b> only. Keep the screen to yourself.</p>
      <Curtain secret={game.imposters.includes(game.turn) ? 'IMPOSTER' : game.word} onSeen={() => setSeen(true)} />
      <button type="button" className="btn" disabled={!seen} onClick={() => go(nextTurn(game), last ? 'start' : 'tap')}>{last ? 'Everyone has looked' : 'Next player'}</button>
    </>
  );
}
