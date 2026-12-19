import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { HOLD_MS } from '../config';
import { play } from '../sound';

const opens = (key: string) => key === ' ' || key === 'Enter';

/** Velvet curtains that open only while they are held. The secret is not on the page at any other time. */
export function Curtain({ secret, onSeen }: { secret: string; onSeen: () => void }) {
  const [state, setState] = useState<'' | 'pressed' | 'open'>('');
  const timer = useRef(0);

  const press = () => {
    clearTimeout(timer.current);
    setState('pressed');
    timer.current = window.setTimeout(() => { setState('open'); play('curtain'); onSeen(); }, HOLD_MS);
  };
  const release = () => { clearTimeout(timer.current); setState(''); };

  // Switching app, locking the phone or a system pop-up also shuts the curtains.
  useEffect(() => {
    addEventListener('blur', release);
    addEventListener('pagehide', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      clearTimeout(timer.current);
      removeEventListener('blur', release);
      removeEventListener('pagehide', release);
      document.removeEventListener('visibilitychange', release);
    };
  }, []);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId); // a finger that slides off still counts as holding
    press();
  };
  const up = (e: PointerEvent) => { if (e.isPrimary) release(); };

  return (
    <button
      type="button" aria-label={state === 'open' ? secret : 'Press and hold to open the curtains'}
      className={`theatre min-h-0 flex-1 ${state}`}
      onPointerDown={down} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
      onKeyDown={(e) => { if (opens(e.key)) { e.preventDefault(); if (!e.repeat) press(); } }}
      onKeyUp={(e) => { if (opens(e.key)) release(); }}
      onBlur={release} onContextMenu={(e) => e.preventDefault()}
    >
      {state === 'open' && <span className="secret">{secret}</span>}
      <span className="drape" /><span className="drape" /><span className="valance" />
      {state !== 'open' && <span className="absolute inset-x-0 bottom-[12%] text-[1.5rem] font-bold [text-shadow:0_2px_8px_#3a0408]">Press and hold to look</span>}
    </button>
  );
}
