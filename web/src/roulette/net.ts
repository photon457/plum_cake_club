// The line to the Resolution Roulette server. Phones lock and lose signal all the time, so it keeps coming back by itself.
import { roomPart, withGame } from '../../../shared/codes';
import type { ClientMessage, ServerMessage } from '../../../shared/roulette/protocol';

const URL = (import.meta.env.VITE_ROULETTE_WS_URL as string | undefined)
  || (import.meta.env.DEV ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/roulette-live` : undefined);
export const hasServer = Boolean(URL);

export interface Line { send(m: ClientMessage): void; close(): void }

/** Codes gain the game's two letters on the way in and lose them on the way out. */
function greeting(m: ClientMessage): ClientMessage { return m.type === 'join' && m.room ? { ...m, room: roomPart(m.room) } : m; }
function read(data: string): ServerMessage {
  const m = JSON.parse(data) as ServerMessage;
  if (m.type === 'joined') m.room = withGame('roulette', m.room);
  if (m.type === 'room') m.code = withGame('roulette', m.code);
  return m;
}

/** `hello` is sent first on every new connection, so it must always say who we are. */
export function openLine(hello: () => ClientMessage, hear: (m: ServerMessage) => void, connected: (yes: boolean) => void): Line {
  let socket: WebSocket | undefined, done = false, tries = 0, timer = 0;

  function connect() {
    clearTimeout(timer);
    const s = socket = new WebSocket(URL!);
    // A connection that never opens would otherwise hang for minutes.
    const stuck = setTimeout(() => s.close(), 8000);
    s.onopen = () => { clearTimeout(stuck); tries = 0; s.send(JSON.stringify(greeting(hello()))); connected(true); };
    s.onmessage = (e) => { if (s === socket) try { hear(read(String(e.data))); } catch (error) { console.error(error); } };
    s.onclose = () => {
      clearTimeout(stuck);
      if (done || s !== socket) return;
      connected(false);
      timer = window.setTimeout(connect, Math.min(8000, 400 * 2 ** tries++));
    };
  }
  const wake = () => {
    if (done || document.visibilityState !== 'visible') return;
    if (socket?.readyState === WebSocket.CLOSED) connect();
  };
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);
  const alive = setInterval(() => { if (socket?.readyState === WebSocket.OPEN) socket.send('{"type":"alive"}'); }, 240_000); // the server hangs up after ten quiet minutes
  connect();

  return {
    send: (m) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m)); },
    close: () => { done = true; clearTimeout(timer); clearInterval(alive); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); socket?.close(); },
  };
}
