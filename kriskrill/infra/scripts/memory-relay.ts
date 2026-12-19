import { type Member, type Store, createRelay } from '../lambda/relay';

/** The relay with a database and connections that live in memory. */
export function memoryRelay() {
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
