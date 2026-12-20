// Asks the Christmas Friend server one thing at a time, and remembers which groups this browser belongs to.
import type { Answer, Ask } from '../../../shared/friend/protocol';

// `npm run dev` has its own server; the live one is on the same HTTP API as Don't Wake Appachan's.
const URL_ = import.meta.env.DEV ? '/friend-live' : import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/friend` : '';

export interface Seat { room: string; token: string; title: string }

/** Throws if the server cannot be reached. */
export async function ask(what: Ask, seat?: Pick<Seat, 'room' | 'token'>): Promise<Answer> {
  if (!URL_) return { ok: false, reason: 'This game isn’t switched on yet.' };
  // text/plain needs no permission request first, which halves the waiting
  const response = await fetch(URL_, { method: 'POST', body: JSON.stringify({ ...what, ...(seat && { room: seat.room, token: seat.token }) }), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`The server answered ${response.status}`);
  return await response.json() as Answer;
}

const KEY = 'friend-groups';
export function seats(): Seat[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((s): s is Seat => typeof s?.room === 'string' && typeof s.token === 'string' && typeof s.title === 'string') : [];
  } catch { return []; }
}
const write = (all: Seat[]) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private window: their own link still works */ } };
export const remember = (seat: Seat) => write([seat, ...seats().filter((s) => s.room !== seat.room)]);
export const forget = (room: string) => write(seats().filter((s) => s.room !== room));
