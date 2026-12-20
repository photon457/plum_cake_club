// The WebSocket relay: puts players in rooms and passes messages guest -> host and host -> guests.
// It never reads game data: the host's browser runs the game. Used by the Lambda and by the dev server.
import { MAX_MESSAGE, MAX_PLAYERS, ROOM_CODE, type RelayMessage } from './protocol';

export interface Member { id: string; host: boolean; key?: string }
export interface Store {
  /** Claims a room for its host. False if the code is taken. */
  open(room: string, id: string, key?: string): Promise<boolean>;
  /** Forgets the host's connection but keeps the room for them. */
  pause(room: string, id: string): Promise<void>;
  /** Gives the room to its host's new connection. */
  resume(room: string, host: Member, id: string): Promise<void>;
  add(room: string, id: string): Promise<void>;
  roomOf(id: string): Promise<{ room: string; host: boolean } | null>;
  members(room: string): Promise<Member[]>;
  remove(room: string, members: Member[]): Promise<void>;
}
/** Sends to one connection. False if it is gone. */
export type Post = (id: string, data: string) => Promise<boolean>;

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');

export function createRelay(store: Store) {
  const tell = (post: Post, id: string, message: RelayMessage) => post(id, JSON.stringify(message));

  async function leave(id: string, post: Post, forGood = false) {
    const mine = await store.roomOf(id);
    if (!mine) return;
    const members = await store.members(mine.room);
    if (mine.host && !forGood && members.some((m) => m.host && m.key)) {
      await store.pause(mine.room, id);
      await Promise.all(members.filter((m) => !m.host).map((m) => tell(post, m.id, { type: 'waiting' })));
    } else if (mine.host) {
      await store.remove(mine.room, members);
      await Promise.all(members.filter((m) => !m.host).map((m) => tell(post, m.id, { type: 'closed' })));
    } else {
      await store.remove(mine.room, [{ id, host: false }]);
      const host = members.find((m) => m.host);
      if (host) await tell(post, host.id, { type: 'left', id });
    }
  }

  async function join(id: string, message: Record<string, unknown>, post: Post) {
    const refuse = (reason: string) => tell(post, id, { type: 'refused', reason });
    if (await store.roomOf(id)) return refuse('You are already in a room.');
    const key = typeof message.key === 'string' && message.key.length >= 16 && message.key.length <= 64 ? message.key : undefined;
    if (message.room === undefined) {
      for (let tries = 0; tries < 5; tries++) {
        const room = newCode();
        if (await store.open(room, id, key)) return tell(post, id, { type: 'joined', room, id });
      }
      return refuse('No room is free right now. Try again.');
    }
    const room = typeof message.room === 'string' ? message.room.toUpperCase() : '';
    const members = ROOM_CODE.test(room) ? await store.members(room) : [];
    const host = members.find((m) => m.host);
    if (!host) return refuse('There is no room with that code.');
    if (message.key !== undefined) {
      if (!key || host.key !== key) return refuse('There is no room with that code.');
      await store.resume(room, host, id);
      await tell(post, id, { type: 'joined', room, id });
      return tell(post, id, { type: 'members', ids: members.filter((m) => !m.host).map((m) => m.id) });
    }
    if (host.key && !(await store.roomOf(host.id))) return refuse('The host’s phone has gone to sleep. Ask them to open the game, then try again.');
    if (members.length >= MAX_PLAYERS) return refuse('That room is full.');
    await store.add(room, id);
    await tell(post, id, { type: 'joined', room, id });
    return tell(post, host.id, { type: 'arrived', id, name: (typeof message.name === 'string' && message.name.trim().slice(0, 14)) || 'Friend' });
  }

  async function pass(id: string, raw: string, message: Record<string, unknown>, post: Post) {
    // Looked up every time: each message is sent once, so a friend who joined a moment ago must not miss it.
    const mine = await store.roomOf(id);
    if (!mine) return;
    const others = (await store.members(mine.room)).filter((m) => m.host !== mine.host).map((m) => m.id);
    // `from` is set here, last, so a guest cannot pretend to be someone else or the relay.
    const data = mine.host ? raw : JSON.stringify({ ...message, from: id });
    const there = await Promise.all(others.map((to) => post(to, data)));
    const gone = others.filter((_, i) => !there[i]);
    for (const to of gone) await leave(to, post);
  }

  return {
    leave: (id: string, post: Post) => leave(id, post),
    async receive(id: string, raw: string, post: Post): Promise<void> {
      if (raw.length > MAX_MESSAGE) return;
      let message: unknown;
      try { message = JSON.parse(raw); } catch { return; }
      if (!message || typeof message !== 'object' || Array.isArray(message)) return;
      const m = message as Record<string, unknown>;
      if (m.type === 'join') await join(id, m, post);
      else if (m.type === 'close') { if ((await store.roomOf(id))?.host) await leave(id, post, true); }
      else if (m.type !== 'alive') await pass(id, raw, m, post); // `alive` only keeps the connection open
    },
  };
}

/** The relay with its rooms in memory, for the dev server and the tests. */
export function memoryRelay() {
  const rooms = new Map<string, Member[]>(), paused = new Set<string>();
  return createRelay({
    open: async (room, id, key) => !rooms.has(room) && !!rooms.set(room, [{ id, host: true, key }]),
    pause: async (_, id) => { paused.add(id); },
    resume: async (room, host, id) => { paused.delete(host.id); rooms.set(room, rooms.get(room)!.map((m) => (m.host ? { ...m, id } : m))); },
    add: async (room, id) => { rooms.get(room)!.push({ id, host: false }); },
    roomOf: async (id) => {
      if (paused.has(id)) return null;
      for (const [room, members] of rooms) for (const m of members) if (m.id === id) return { room, host: m.host };
      return null;
    },
    members: async (room) => [...(rooms.get(room) ?? [])],
    remove: async (room, gone) => {
      const left = (rooms.get(room) ?? []).filter((m) => !gone.some((x) => x.id === m.id));
      if (left.length) rooms.set(room, left); else rooms.delete(room);
    },
  });
}
