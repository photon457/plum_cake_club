// The connection to a room on the relay. Set VITE_WS_URL in web/.env.local to turn on playing together.
import { roomPart, withGame } from '../../../shared/codes';
import type { GuestMessage, JoinMessage, RelayMessage } from '../../../shared/protocol';

const URL = import.meta.env.VITE_WS_URL as string | undefined;
export const hasRooms = Boolean(URL);

/** Anything that can arrive. The contents are checked where they are used. */
export type Incoming = { type: string; from?: string } & Record<string, unknown>;
export interface Room { code: string; id: string; host: boolean; send(data: string): void; tell(message: GuestMessage): void; close(): void }

/** Opens a new room, or joins one if given a code. Rejects with a message fit to show the player. */
export function openRoom(name: string, code: string | undefined, onMessage: (m: Incoming) => void, onClosed: () => void): Promise<Room> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(URL!);
    let room: Room | null = null;
    let done = false;
    const fail = (reason: string) => { done = true; clearTimeout(timer); socket.close(); reject(new Error(reason)); };
    const timer = setTimeout(() => fail('The game server did not answer.'), 10_000);
    const send = (data: string) => { if (socket.readyState === WebSocket.OPEN) socket.send(data); };
    // The server hangs up after ten quiet minutes, which a lobby can easily reach.
    const alive = setInterval(() => send('{"type":"alive"}'), 240_000);

    socket.onopen = () => {
      const join: JoinMessage = { type: 'join', room: code && roomPart(code), name };
      send(JSON.stringify(join));
    };
    socket.onmessage = (event) => {
      let m: Incoming;
      try { m = JSON.parse(String(event.data)); } catch { return; }
      if (room) return onMessage(m);
      const reply = m as RelayMessage;
      if (reply.type === 'refused') fail(reply.reason);
      if (reply.type !== 'joined') return;
      clearTimeout(timer);
      room = {
        code: withGame('appachan', reply.room), id: reply.id, host: code === undefined, send, tell: (message) => send(JSON.stringify(message)),
        close: () => { done = true; socket.close(); },
      };
      resolve(room);
    };
    socket.onclose = () => {
      clearInterval(alive);
      if (done) return;
      if (room) onClosed(); else fail('Could not reach the game server.');
    };
  });
}
