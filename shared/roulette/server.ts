// Resolution Roulette: rooms, connections and the tin. It runs on Lambda (infra/lambda/roulette.ts) and in the dev server
// (web/tools/roulette-dev.ts). Every change is read, applied, and written back only if nobody else wrote in between.
import { comeBack, drop, enter, makeCapsule, newRoom, play, stepForward, viewCapsule, viewFor, type Capsule, type Random, type Room } from './game';
import type { Prophet } from './host';
import { CAPSULE_ID, MAX_NAME, ROULETTE_CODE, type ClientMessage, type ServerMessage } from './protocol';

export interface Store {
  get<T>(key: string): Promise<{ value: T; version: number } | null>;
  /** Writes version + 1, but only over `version` (0: only if nothing is there). False if someone was faster. No keepMs: for good. */
  put(key: string, value: unknown, version: number, keepMs?: number): Promise<boolean>;
  del(key: string): Promise<void>;
}
/** Sends to one connection. False if it is gone. */
export type Post = (conn: string, data: string) => Promise<boolean>;
export interface Deps { store: Store; prophet?: Prophet; now?: () => number; random?: Random }

const ROOM_MS = 6 * 3_600_000;
const MAX_RAW = 2000;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
export const fairRandom: Random = (n) => { // throws away the few values that would favour small numbers
  const top = Math.floor(2 ** 32 / n) * n;
  for (;;) { const [x] = crypto.getRandomValues(new Uint32Array(1)); if (x < top) return x % n; }
};
const roomKey = (code: string) => `ROOM#${code}`;
const connKey = (conn: string) => `CONN#${conn}`;
const tinKey = (id: string) => `CAPSULE#${id}`;

export function createRoulette({ store, prophet, now = Date.now, random = fairRandom }: Deps) {
  const tell = (post: Post, conn: string, m: ServerMessage) => post(conn, JSON.stringify(m));

  /** Applies a change and shows everyone the result. `change` returns false to leave the room as it was. */
  async function update(code: string, post: Post, change: (room: Room) => boolean): Promise<boolean> {
    for (let tries = 0; tries < 12; tries++) {
      const saved = await store.get<Room>(roomKey(code));
      if (!saved) return false;
      const room = structuredClone(saved.value), before = room.phase;
      if (!change(room)) return false;
      // The tin goes into storage before anyone hears about it. Its id was fixed earlier, so a second try lands on the same one.
      if (room.phase === 'sealed' && before !== 'sealed') await store.put(tinKey(room.capsule), makeCapsule(room), 0);
      if (await store.put(roomKey(code), room, saved.version, ROOM_MS)) {
        await show(room, saved.version + 1, post);
        // Asked as soon as the writing is done, so the answer is there long before the lid goes on.
        if (room.phase === 'guess' && before === 'write') await foretell(room, post);
        return true;
      }
      await new Promise((r) => setTimeout(r, 10 + Math.random() * 40 * (tries + 1)));
    }
    console.warn('Gave up on a busy room');
    return false;
  }

  async function show(room: Room, version: number, post: Post) {
    const there = room.players.filter((p) => p.conn);
    const heard = await Promise.all(there.map((p) => tell(post, p.conn!, viewFor(room, p.id, version, now()))));
    for (const [i, p] of there.entries()) if (!heard[i]) await gone(room.code, p.id, p.conn!, post);
  }

  async function foretell(room: Room, post: Post) {
    if (!prophet) return;
    const told = await prophet(room.players.map((p) => ({
      id: p.id, name: p.name, own: p.own ?? '', fromFriends: [...room.past, ...room.cards].filter((c) => c.target === p.id).map((c) => c.text),
    })), room.year);
    if (!told) return;
    await update(room.code, post, (r) => {
      if (r.capsule !== room.capsule || r.hand !== room.hand || r.phase === 'sealed') return false;
      r.prophecies = told;
      return true;
    });
  }

  const gone = (code: string, id: string, conn: string, post: Post) => update(code, post, (room) => {
    if (room.players.find((p) => p.id === id)?.conn !== conn) return false; // already back on another connection
    drop(room, id, now(), random);
    return true;
  });

  async function leave(conn: string, post: Post) {
    const seat = await store.get<{ code: string; id: string }>(connKey(conn));
    if (!seat) return;
    await store.del(connKey(conn));
    await gone(seat.value.code, seat.value.id, conn, post);
  }

  async function join(conn: string, m: Record<string, unknown>, post: Post) {
    const refuse = (reason: string, forget = false) => tell(post, conn, { type: 'refused', reason, ...(forget && { gone: true }) });
    if (await store.get(connKey(conn))) return;
    const name = typeof m.name === 'string' ? m.name.replace(/[<>\p{Cc}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
    const sit = async (code: string, id: string, token: string) => {
      await store.put(connKey(conn), { code, id }, 0, ROOM_MS);
      await tell(post, conn, { type: 'joined', room: code, token });
    };

    if (m.room === undefined) {
      if (!name) return refuse('Type your name first.');
      for (let tries = 0; tries < 8; tries++) {
        const code = Array.from({ length: 4 }, () => LETTERS[random(LETTERS.length)]).join(''), token = secret();
        const room = newRoom(code, secret(), Boolean(prophet), now());
        const me = enter(room, name, token, conn);
        if (typeof me === 'string' || !(await store.put(roomKey(code), room, 0, ROOM_MS))) continue;
        await sit(code, me.id, token);
        return show(room, 1, post);
      }
      return refuse('No room is free right now. Try again.');
    }

    const code = typeof m.room === 'string' ? m.room.toUpperCase() : '';
    const saved = ROULETTE_CODE.test(code) ? await store.get<Room>(roomKey(code)) : null;
    if (!saved) return refuse('There is no room with that code.', true);

    const back = typeof m.token === 'string' ? saved.value.players.find((p) => p.token === m.token) : undefined;
    if (back) {
      await sit(code, back.id, back.token);
      await update(code, post, (room) => comeBack(room, back.id, conn));
      return;
    }
    if (!name) return refuse('Type your name first.', typeof m.token === 'string');
    const token = secret();
    let id = '', why = 'That room is busy. Try again.';
    // The new phone must hear that it is in before its first picture of the room, so that picture waits.
    let first = '';
    const held: Post = async (c, data) => (c === conn ? ((first = data), true) : post(c, data));
    const entered = await update(code, held, (room) => {
      const p = enter(room, name, token, conn);
      if (typeof p === 'string') { why = p; return false; }
      id = p.id;
      return true;
    });
    if (!entered) return refuse(why);
    await sit(code, id, token);
    if (first) await post(conn, first);
  }

  async function capsule(conn: string, m: Record<string, unknown>, post: Post) {
    const id = typeof m.id === 'string' && CAPSULE_ID.test(m.id) ? m.id : '';
    for (let tries = 0; tries < 8; tries++) {
      const saved = id ? await store.get<Capsule>(tinKey(id)) : null;
      if (!saved) return tell(post, conn, { type: 'nothing', id });
      const voted = m.type === 'witness' && stepForward(saved.value, m.voter, m.about, m.on, now());
      if (voted && !(await store.put(tinKey(id), saved.value, saved.version))) continue;
      return tell(post, conn, viewCapsule(saved.value, now()));
    }
  }

  return {
    leave,
    async receive(conn: string, raw: string, post: Post): Promise<void> {
      if (raw.length > MAX_RAW) return;
      let m: Record<string, unknown>;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object' || Array.isArray(m) || m.type === 'alive') return;
      if (m.type === 'join') { await join(conn, m, post); return; }
      if (m.type === 'capsule' || m.type === 'witness') { await capsule(conn, m, post); return; }
      const seat = await store.get<{ code: string; id: string }>(connKey(conn));
      if (!seat) return;
      await update(seat.value.code, post, (room) => play(room, seat.value.id, m as unknown as ClientMessage, now(), random, secret));
      if (m.type === 'leave') await store.del(connKey(conn));
    },
  };
}

export type Memory = Map<string, { json: string; version: number }>;
/** Rooms that live in memory, for the dev server and the tests. Copies in and out, like a real database. */
export function memoryStore(all: Memory = new Map(), changed: () => void = () => {}): Store {
  return {
    async get(key) { const x = all.get(key); return x ? { value: JSON.parse(x.json), version: x.version } : null; },
    async put(key, value, version) {
      if ((all.get(key)?.version ?? 0) !== version) return false;
      all.set(key, { json: JSON.stringify(value), version: version + 1 });
      changed();
      return true;
    },
    async del(key) { all.delete(key); changed(); },
  };
}
