import { beforeEach, expect, test } from 'vitest';
import { memoryRelay } from '../../../shared/chrillion/relay';

let relay: ReturnType<typeof memoryRelay>;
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
beforeEach(() => { relay = memoryRelay(); inbox = {}; dead = new Set(); });

test('a guest joins by code and the host is told', async () => {
  const room = await party();
  expect(room).toMatch(/^[A-HJ-NP-Z]{4}$/);
  await send('b', { type: 'join', room: room.toLowerCase(), name: ' Ben the very long name ' });
  expect(take('b')).toEqual([{ type: 'joined', room, id: 'b' }]);
  expect(take('host')).toEqual([{ type: 'arrived', id: 'b', name: 'Ben the very l' }]);
});

test('wrong codes and full rooms are refused', async () => {
  await send('x', { type: 'join', room: 'ZZZZ', name: 'x' });
  await send('x', { type: 'join', room: { $ne: 1 }, name: 'x' });
  expect(take('x').map((m) => m.type)).toEqual(['refused', 'refused']);
  await party('b', 'c', 'd', 'e', 'f', 'g', 'h', 'i');
  expect(take('h')[0].type).toBe('joined');
  expect(take('i')[0].type).toBe('refused');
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

test('a guest who joins right after a message gets the next one', async () => {
  const room = await party('b');
  await send('host', { type: 'state', n: 1 });
  await send('c', { type: 'join', room, name: 'c' });
  take('c');
  await send('host', { type: 'state', n: 2 });
  expect(take('c')).toEqual([{ type: 'state', n: 2 }]);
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

test('a host with a key can lose the connection and take the room up again', async () => {
  const key = 'a-long-enough-secret';
  await send('host', { type: 'join', name: 'Anu', key });
  const room = take('host')[0].room as string;
  for (const g of ['b', 'c']) await send(g, { type: 'join', room, name: g });
  take('host'); take('b'); take('c');
  dead.add('host');
  await relay.leave('host', post);
  expect(take('b')).toEqual([{ type: 'waiting' }]);
  await relay.leave('c', post);
  await send('d', { type: 'join', room, name: 'd' });
  expect(take('d')[0].type).toBe('refused');
  await send('thief', { type: 'join', room, name: 'Anu', key: 'another-long-secret' });
  expect(take('thief')[0].type).toBe('refused');
  await send('host2', { type: 'join', room, name: 'Anu', key });
  expect(take('host2')).toEqual([{ type: 'joined', room, id: 'host2' }, { type: 'members', ids: ['b'] }]);
  await relay.leave('host', post); // the old connection is noticed late
  await send('b', { type: 'done' });
  expect(take('host2')).toEqual([{ type: 'done', from: 'b' }]);
  await send('b', { type: 'close' }); // not a guest's to close
  await send('host2', { type: 'close' });
  expect(take('b')).toEqual([{ type: 'closed' }]);
  await send('host3', { type: 'join', room, name: 'Anu', key });
  expect(take('host3')[0].type).toBe('refused');
});
