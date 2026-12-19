import { useEffect, useRef, useState } from 'react';
import { Lights } from './components/Lights';
import { Snow } from './components/Sky';
import { load, save, type Game } from './game';
import { Guess } from './screens/Guess';
import { Reveal } from './screens/Reveal';
import { Scores } from './screens/Scores';
import { Setup } from './screens/Setup';
import { isMuted, play, setMuted, type Sound } from './sound';

/** Every screen gets the game, and `go` to move to its next state with a sound. */
export interface ScreenProps { game: Game; go: (next: Game, sound: Sound) => void }

const Discuss = ({ game, go }: ScreenProps) => (
  <div className="my-auto text-center">
    <h1 className="animate-pop text-[4.2rem] text-gold">Game On!</h1>
    <p className="mt-3 text-[1.6rem]">Start discussing.</p>
    <p className="mx-auto mt-3 mb-12 max-w-[26ch] text-frost">Give clues about the word, but not so clear that the imposter works it out.</p>
    <button type="button" className="btn" onClick={() => go({ ...game, phase: 'guess' }, 'tap')}>Guess the Imposter</button>
  </div>
);
const SCREENS = { setup: Setup, reveal: Reveal, discuss: Discuss, guess: Guess, scores: Scores };

export function App() {
  const [game, setGame] = useState(load);
  const [quiet, setQuiet] = useState(isMuted);
  const main = useRef<HTMLElement>(null);
  const Screen = SCREENS[game.phase];
  const step = `${game.phase}-${game.turn}`;

  useEffect(() => save(game), [game]);
  // A screen reader starts at the top of each new screen.
  useEffect(() => main.current?.focus(), [step]);

  const mute = () => { setMuted(!quiet); setQuiet(!quiet); play('tap'); };
  const quit = () => { if (confirm('Stop this game? The scores will be lost.')) setGame({ ...game, phase: 'setup' }); };

  return (
    <div className="relative isolate mx-auto flex h-dvh max-w-[460px] flex-col">
      <Snow />
      <Lights />
      <div className="flex shrink-0 justify-between px-3 pt-[calc(env(safe-area-inset-top)+30px)]">
        {game.phase === 'setup' ? <span /> : <button type="button" onClick={quit} className="min-h-11 px-2 text-frost">Quit</button>}
        <button type="button" onClick={mute} className="min-h-11 px-2 text-frost">Sound {quiet ? 'off' : 'on'}</button>
      </div>
      <main key={step} ref={main} tabIndex={-1} className="flex flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto px-5 pt-1 pb-[calc(env(safe-area-inset-bottom)+22px)]">
        <Screen game={game} go={(next, sound) => { setGame(next); play(sound); }} />
      </main>
    </div>
  );
}
