// The connection to a room on the relay, for Chrillion and Find the Grinch: the relay only passes messages, so they share it. While developing, the dev server has its own rooms; otherwise set VITE_CHRILLION_WS_URL.
import { type GameId, roomPart, withGame } from '../../../shared/codes';
import type { JoinMessage, RelayMessage } from '../../../shared/chrillion/protocol';

const URL = (import.meta.env.VITE_CHRILLION_WS_URL as string | undefined)
  || (import.meta.env.DEV ? `${location.protocol.replace('http', 'ws')}//${location.host}/chrillion-live` : '');
export const hasRooms = Boolean(URL);

/** Anything that can arrive. The contents are checked where they are used. */
export type Incoming = { type: string; from?: string } & Record<string, unknown>;
export interface Room { code: string; id: string; host: boolean; /** The host's secret, for taking the room up again. */ key: string; send(message: object): void; close(): void }

/** Opens a new room, joins one if given a code, or takes your own room up again if given its key too. Rejects with a message fit to show the player. */
export function openRoom(name: string, code: string | undefined, onMessage: (m: Incoming) => void, onClosed: () => void, game: GameId = 'chrillion', hostKey = ''): Promise<Room> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(URL);
    let room: Room | null = null;
    let done = false;
    const host = code === undefined || Boolean(hostKey), key = host ? hostKey || crypto.randomUUID() : '';
    const fail = (reason: string) => { done = true; clearTimeout(timer); socket.close(); reject(new Error(reason)); };
    const timer = setTimeout(() => fail('The game server did not answer. Try again.'), 10_000);
    const send = (message: object) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
    // The server hangs up after ten quiet minutes, which a lobby can easily reach.
    const alive = setInterval(() => send({ type: 'alive' }), 240_000);

    socket.onopen = () => send({ type: 'join', room: code && roomPart(code), name, ...(host && { key }) } satisfies JoinMessage);
    socket.onmessage = (event) => {
      let m: Incoming;
      try { m = JSON.parse(String(event.data)); } catch { return; }
      if (room) return onMessage(m);
      const reply = m as RelayMessage;
      if (reply.type === 'refused') fail(reply.reason);
      if (reply.type !== 'joined') return;
      clearTimeout(timer);
      room = { code: withGame(game, reply.room), id: reply.id, host, key, send, close: () => { done = true; if (host) send({ type: 'close' }); socket.close(); } };
      resolve(room);
    };
    socket.onclose = () => {
      clearInterval(alive);
      if (done) return;
      if (room) onClosed(); else fail('Could not reach the game server. Try again.');
    };
  });
}
