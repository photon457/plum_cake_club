import { beforeEach, expect, test } from 'vitest';
import { type Member, type Store, createRelay } from './relay';

/** The relay with a database and connections that live in memory. */
export function fakeRelay() {
  const rooms = new Map<string, Member[]>();
  const store: Store = {
    open: async (room, id) => !rooms.has(room) && !!rooms.set(room, [{ id, host: true }]),
    add: async (room, id) => { rooms.get(room)!.push({ id, host: false }); },
    roomOf: async (id) => {
      for (const [room, members] of rooms) for (const m of members) if (m.id === id) return { room, host: m.host };
      return null;
    },
    members: async (room) => [...(rooms.get(room) ?? [])],
    remove: async (room, gone) => {
      const left = (rooms.get(room) ?? []).filter((m) => !gone.some((x) => x.id === m.id));
      if (left.length) rooms.set(room, left); else rooms.delete(room);
    },
  };
  return createRelay(store);
}

let relay: ReturnType<typeof fakeRelay>;
let inbox: Record<string, Record<string, unknown>[]>;
let dead: Set<string>;
const post = async (id: string, data: string) => { if (dead.has(id)) return false; (inbox[id] ??= []).push(JSON.parse(data)); return true; };
const send = (id: string, message: unknown) => relay.receive(id, JSON.stringify(message), post);
const take = (id: string) => inbox[id]?.splice(0) ?? [];

async function party(...guests: string[]) {
  await send('host', { type: 'join', name: 'Anu' });
  const room = take('host')[0].room as string;
  for (const g of guests) await send(g, { type: 'join', room, name: g });
  return room;
}
beforeEach(() => { relay = fakeRelay(); inbox = {}; dead = new Set(); });

test('a guest joins by code and the host is told', async () => {
  const room = await party();
  expect(room).toMatch(/^[A-HJ-NP-Z]{4}$/);
  await send('b', { type: 'join', room: room.toLowerCase(), name: '<b>Ben</b>' });
  expect(take('b')).toEqual([{ type: 'joined', room, id: 'b' }]);
  expect(take('host')).toEqual([{ type: 'arrived', id: 'b', name: 'bBen/b' }]);
});

test('wrong codes and full rooms are refused', async () => {
  await send('x', { type: 'join', room: 'ZZZZ', name: 'x' });
  await send('x', { type: 'join', room: { $ne: 1 }, name: 'x' });
  expect(take('x').map((m) => m.type)).toEqual(['refused', 'refused']);
  await party('b', 'c', 'd', 'e');
  expect(take('e')[0].type).toBe('refused');
});

test('guests reach only the host, the host reaches every guest, and nobody can fake who they are', async () => {
  await party('b', 'c');
  take('host'); take('b'); take('c');
  await send('b', { type: 'arrived', from: 'c', id: 'evil' });
  expect(take('host')).toEqual([{ type: 'arrived', id: 'evil', from: 'b' }]);
  expect(take('c')).toEqual([]);
  await send('host', { type: 'snapshot' });
  expect([take('b'), take('c')]).toEqual([[{ type: 'snapshot' }], [{ type: 'snapshot' }]]);
});

test('rooms are separate, and strangers, junk and huge messages go nowhere', async () => {
  await party('b');
  take('host'); take('b');
  await send('stranger', { type: 'snapshot' });
  for (const raw of ['nope', '[]', 'null', JSON.stringify({ type: 'input', x: 'a'.repeat(8000) })]) await relay.receive('b', raw, post);
  expect([take('host'), take('b')]).toEqual([[], []]);
});

test('leaving tells the host, and the host leaving closes the room', async () => {
  const room = await party('b', 'c');
  take('host'); take('b');
  await relay.leave('b', post);
  expect(take('host')).toEqual([{ type: 'left', id: 'b' }]);
  take('c');
  await relay.leave('host', post);
  expect(take('c')).toEqual([{ type: 'closed' }]);
  await send('d', { type: 'join', room, name: 'd' });
  expect(take('d')[0].type).toBe('refused');
});

test('a guest whose connection died is dropped', async () => {
  await party('b');
  take('host');
  dead.add('b');
  await send('host', { type: 'snapshot' });
  expect(take('host')).toEqual([{ type: 'left', id: 'b' }]);
});
