import { describe, expect, it } from 'vitest';
import { blocked, forced, freshDraw, isValid, mend, type Draw, type Pair } from '../../../shared/friend/draw';
import type { Group } from '../../../shared/friend/group';
import type { Answer, View } from '../../../shared/friend/protocol';
import { createFriend } from '../../../shared/friend/server';
import { memoryStore } from '../../../shared/roulette/server';

/** Repeatable luck. */
const dice = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const randomPairs = (list: string[], n: number, random: (n: number) => number): Pair[] => Array.from({ length: n }, () => { const a = random(list.length); return [list[a], list[(a + 1 + random(list.length - 1)) % list.length]]; });
/** Every valid draw, by brute force. */
function every(list: string[], apart: Pair[]): Draw[] {
  const out: Draw[] = [];
  const go = (i: number, draw: Draw) => {
    if (i === list.length) { if (isValid(draw, list, apart)) out.push({ ...draw }); return; }
    for (const r of list) if (!Object.values(draw).includes(r)) go(i + 1, { ...draw, [list[i]]: r });
  };
  go(0, {});
  return out;
}

describe('the draw', () => {
  it('is always valid, and only fails when brute force fails too', () => {
    const random = dice(1);
    let none = 0;
    for (let i = 0; i < 250; i++) {
      const list = ids(3 + random(3)), apart = randomPairs(list, random(6), random), possible = every(list, apart), draw = freshDraw(list, apart, random);
      expect(Boolean(draw)).toBe(possible.length > 0);
      expect(blocked(list, apart) === null).toBe(possible.length > 0);
      if (draw) expect(isValid(draw, list, apart)).toBe(true); else none++;
      if (draw) expect(forced(list, apart).map(([g]) => g)).toEqual(list.filter((g) => new Set(possible.map((d) => d[g])).size === 1));
    }
    expect(none).toBeGreaterThan(5);
  });
  it('makes every possible draw equally likely', () => {
    const random = dice(7), list = ids(4), apart: Pair[] = [['p0', 'p1']], count = new Map<string, number>();
    for (let i = 0; i < 8000; i++) { const key = Object.values(freshDraw(list, apart, random)!).join(); count.set(key, (count.get(key) ?? 0) + 1); }
    expect(count.size).toBe(every(list, apart).length);
    for (const n of count.values()) expect(Math.abs(n / (8000 / count.size) - 1)).toBeLessThan(0.12);
  });
  it('finds the only way through when luck would not', () => {
    // 12 people who may each give to very few: luck alone would take millions of tries
    const list = ids(12), apart: Pair[] = list.flatMap((a, i) => list.slice(i + 1).filter((_, k) => ![0, 10].includes(k) || (k === 10 && i)).map((b): Pair => [a, b]));
    const draw = freshDraw(list, apart, dice(3));
    expect(draw && isValid(draw, list, apart)).toBe(true);
  });
  it('names the people who are stuck', () => {
    const apart: Pair[] = [['p0', 'p1'], ['p0', 'p2'], ['p0', 'p3']];
    expect(blocked(ids(4), apart)!.givers).toContain('p0');
  });
});

describe('a repair after someone drops out', () => {
  it('is valid, possible whenever a draw is, and changes as few people as it can', () => {
    const random = dice(11);
    for (let i = 0; i < 250; i++) {
      const list = ids(4 + random(2)), apart = randomPairs(list, random(4), random), old = freshDraw(list, apart, random);
      if (!old) continue;
      const left = list.slice(1), spent = new Set(left.filter(() => random(3) === 0));
      const price = (d: Draw) => left.reduce((sum, g) => sum + (d[g] === old[g] ? 0 : spent.has(g) ? 101 : 1), 0);
      const fixed = mend(old, left, apart, (g) => (spent.has(g) ? 1 : 0), random), all = every(left, apart);
      expect(Boolean(fixed)).toBe(all.length > 0);
      if (!fixed) continue;
      expect(isValid(fixed, left, apart)).toBe(true);
      expect(price(fixed)).toBe(Math.min(...all.map(price)));
    }
  });
  it('is quick for the biggest group', () => {
    const random = dice(5), list = ids(24), old = freshDraw(list, [], random)!;
    const start = performance.now();
    expect(mend(old, list.slice(1), [], () => 0, random)).toBeTruthy();
    expect(performance.now() - start).toBeLessThan(200);
  });
});

// ------------------------------------------------------------------ the server
const DAY = Date.parse('2026-12-01T10:00:00+05:30');
function table(seed = 4) {
  const all = new Map<string, { json: string; version: number }>();
  const clock = { now: DAY }, ask = createFriend({ store: memoryStore(all), now: () => clock.now, random: dice(seed) });
  const say = (m: object) => ask(JSON.stringify(m));
  const seats: Record<string, { token: string; id: string }> = {};
  let room = '';
  const as = async (name: string, m: object): Promise<View> => {
    const a = await say({ room, token: seats[name].token, ...m });
    if (!a.ok) throw new Error(a.reason);
    return a.view!;
  };
  const sit = (name: string, a: Answer) => { if (!a.ok) throw new Error(a.reason); seats[name] = { token: a.token!, id: a.view!.you }; room = a.view!.room; return a.view!; };
  return {
    clock, say, seats, as, get room() { return room; },
    saved: () => JSON.parse(all.get(`FRIEND#${room}`)!.json) as Group,
    start: async (name: string) => sit(name, await say({ do: 'start', name, title: 'Cousins', amount: 1000, currency: 'INR', day: '2026-12-25' })),
    join: async (name: string) => sit(name, await say({ do: 'join', room, name })),
  };
}
async function full(names: string[], seed?: number) {
  const t = table(seed);
  await t.start(names[0]);
  for (const n of names.slice(1)) await t.join(n);
  for (const n of names) await t.as(n, { do: 'wish', wish: `wish of ${n}`, address: `home of ${n}` });
  return t;
}
const FIVE = ['Anu', 'Ben', 'Meera', 'Arun', 'Divya'];

describe('a group', () => {
  it('shows a wishlist and an address to the giver and nobody else', async () => {
    const t = await full(FIVE);
    for (const n of FIVE) expect(JSON.stringify(await t.as(n, { do: 'look' })).match(/wish of \w+/g)).toEqual([`wish of ${n}`]);
    await t.as('Anu', { do: 'draw' });
    const { gives, people } = t.saved(), name = (id: string) => people.find((p) => p.id === id)!.name;
    for (const n of FIVE) {
      const raw = JSON.stringify(await t.as(n, { do: 'look' })), to = name(gives[t.seats[n].id]);
      for (const other of FIVE) expect(raw.includes(`home of ${other}`)).toBe(other === n || other === to);
      expect(raw).not.toContain('token');
      expect(raw).not.toContain('list');
    }
  });
  it('keeps pairs apart, and hides them from everyone but the organiser', async () => {
    for (let seed = 1; seed < 30; seed++) {
      const t = await full(FIVE, seed), id = (n: string) => t.seats[n].id;
      const view = await t.as('Anu', { do: 'apart', a: id('Ben'), b: id('Meera'), on: true });
      expect(view.apart).toHaveLength(1);
      expect((await t.as('Ben', { do: 'look' })).apart).toBeUndefined();
      await t.as('Anu', { do: 'draw' });
      expect(t.saved().gives[id('Ben')]).not.toBe(id('Meera'));
      expect(t.saved().gives[id('Meera')]).not.toBe(id('Ben'));
      await expect(t.as('Anu', { do: 'apart', a: id('Anu'), b: id('Arun'), on: true })).rejects.toThrow('can’t change');
    }
  });
  it('closes the gap after a dropout and tells only the people it touches', async () => {
    for (let seed = 1; seed < 40; seed++) {
      const t = await full(FIVE, seed), id = (n: string) => t.seats[n].id;
      await t.as('Anu', { do: 'draw' });
      const before = t.saved().gives, rest = FIVE.filter((n) => n !== 'Ben');
      const seen = Object.fromEntries(await Promise.all(rest.map(async (n) => [n, await t.as(n, { do: 'look' })] as const)));
      expect((await t.say({ room: t.room, token: t.seats.Ben.token, do: 'leave' }))).toMatchObject({ ok: false, gone: true });
      const after = t.saved().gives;
      expect(isValid(after, rest.map(id), [])).toBe(true);
      expect(JSON.stringify(t.saved())).not.toContain('home of Ben');
      const santa = rest.find((n) => before[id(n)] === id('Ben'))!;
      for (const n of rest) {
        const view = await t.as(n, { do: 'look' }), same = before[id(n)] === after[id(n)];
        expect(view.friend!.isNew).toBe(!same);
        expect(view.lately).toEqual({ name: 'Ben', at: DAY, redraw: false });
        // Someone the repair did not touch sees nothing but that Ben has gone.
        if (same) expect({ ...view, people: [], lately: null }).toEqual({ ...seen[n], people: [], lately: null });
      }
      expect(after[id(santa)]).not.toBe(id('Ben'));
      expect(rest.filter((n) => before[id(n)] !== after[id(n)]).length).toBeLessThanOrEqual(2);
    }
  });
  it('leaves alone whoever has already bought something, if it can', async () => {
    for (let seed = 1; seed < 40; seed++) {
      const t = await full([...FIVE, 'Jo', 'Sunil'], seed), id = (n: string) => t.seats[n].id;
      await t.as('Anu', { do: 'draw' });
      const before = t.saved().gives, santa = Object.keys(before).find((g) => before[g] === id('Ben'))!;
      const buyers = Object.keys(t.seats).filter((n) => n !== 'Ben' && id(n) !== santa).slice(0, 3);
      for (const n of buyers) await t.as(n, { do: 'progress', progress: 'bought' });
      if (t.saved().organiser === id('Ben')) continue;
      await t.as('Anu', { do: 'remove', id: id('Ben') });
      for (const n of buyers) expect(t.saved().gives[id(n)]).toBe(before[id(n)]);
    }
  });
  it('asks for a new draw when too few are left, then changes as little as it can', async () => {
    const t = await full(['Anu', 'Ben', 'Meera']);
    await t.as('Anu', { do: 'draw' });
    await t.say({ room: t.room, token: t.seats.Ben.token, do: 'leave' });
    const view = await t.as('Anu', { do: 'look' });
    expect(view).toMatchObject({ stage: 'gather', lately: { name: 'Ben', redraw: true } });
    expect(view.friend).toBeUndefined();
    await expect(t.as('Anu', { do: 'draw' })).rejects.toThrow('at least 3');
    await t.join('Arun');
    expect((await t.as('Anu', { do: 'draw' })).stage).toBe('drawn');
  });
  it('does not strand the group when the pairs kept apart block a repair', async () => {
    let blockedOnce = false;
    for (let seed = 1; seed < 30; seed++) {
      const t = await full(['Anu', 'Ben', 'Meera', 'Arun'], seed), id = (n: string) => t.seats[n].id;
      await t.as('Anu', { do: 'apart', a: id('Anu'), b: id('Meera'), on: true });
      await t.as('Anu', { do: 'draw' });
      await t.as('Anu', { do: 'remove', id: id('Ben') }); // Anu and Meera can now only give to Arun
      const view = await t.as('Anu', { do: 'look' });
      expect(view.stage).toBe('gather');
      await expect(t.as('Anu', { do: 'draw' })).rejects.toThrow('kept apart');
      await t.as('Anu', { do: 'apart', a: id('Anu'), b: id('Meera'), on: false });
      expect((await t.as('Anu', { do: 'draw' })).stage).toBe('drawn');
      blockedOnce = true;
    }
    expect(blockedOnce).toBe(true);
  });
  it('makes a latecomer wait, then fits them in by changing one other person', async () => {
    const t = await full(FIVE);
    await t.as('Anu', { do: 'draw' });
    const before = t.saved().gives, late = await t.join('Jo');
    expect(late.friend).toBeUndefined();
    await expect(t.as('Ben', { do: 'admit', id: t.seats.Jo.id })).rejects.toThrow('Only the organiser');
    await t.as('Anu', { do: 'admit', id: t.seats.Jo.id });
    const after = t.saved().gives;
    expect(isValid(after, Object.values(t.seats).map((s) => s.id), [])).toBe(true);
    expect(Object.keys(before).filter((g) => before[g] !== after[g])).toHaveLength(1);
    expect((await t.as('Jo', { do: 'look' })).friend).toMatchObject({ isNew: false });
  });
  it('hands the group on when the organiser leaves', async () => {
    const t = await full(FIVE);
    await t.say({ room: t.room, token: t.seats.Anu.token, do: 'leave' });
    expect((await t.as('Ben', { do: 'draw' })).stage).toBe('drawn');
  });
  it('says the names on the gift day in India, and cannot be hurried', async () => {
    const t = await full(FIVE), plan = { do: 'plan', title: 'Cousins', amount: 500, currency: 'INR' };
    await t.as('Anu', { do: 'draw' });
    await expect(t.as('Anu', { ...plan, day: '2026-12-02' })).rejects.toThrow('only move later');
    expect((await t.as('Anu', { ...plan, day: '2026-12-26' })).amount).toBe(500);
    t.clock.now = Date.parse('2026-12-25T23:59:59+05:30');
    expect((await t.as('Ben', { do: 'look' })).list).toBeUndefined();
    t.clock.now += 1000;
    expect((await t.as('Ben', { do: 'look' })).list).toHaveLength(5);
    await expect(t.as('Anu', { do: 'remove', id: t.seats.Ben.id })).rejects.toThrow('names are out');
    expect(await t.say({ do: 'join', room: t.room, name: 'Late' })).toMatchObject({ ok: false });
  });
  it('tells you your present is posted, and your friend that it came', async () => {
    const t = await full(FIVE);
    await t.as('Anu', { do: 'draw' });
    const { gives } = t.saved(), to = FIVE.find((n) => t.seats[n].id === gives[t.seats.Anu.id])!;
    await t.as('Anu', { do: 'progress', progress: 'bought' });
    expect((await t.as(to, { do: 'look' })).parcel).toEqual({ posted: false, arrived: false }); // bought is nobody's business
    await t.as('Anu', { do: 'progress', progress: 'posted' });
    expect((await t.as(to, { do: 'look' })).parcel).toEqual({ posted: true, arrived: false });
    await t.as(to, { do: 'arrived', on: true });
    expect((await t.as('Anu', { do: 'look' })).friend!.arrived).toBe(true);
  });
  it('survives everyone writing at once', async () => {
    const t = await full(FIVE);
    await Promise.all(FIVE.map((n) => t.as(n, { do: 'wish', wish: `new ${n}`, address: '' })));
    expect(t.saved().people.map((p) => p.wish)).toEqual(FIVE.map((n) => `new ${n}`));
  });
  it('turns away nonsense, strangers, doubles and outsiders', async () => {
    const t = await full(FIVE);
    for (const raw of ['', '[]', 'null', '{"do":"look"}', 'x'.repeat(7000), JSON.stringify({ do: 'look', room: t.room, token: 'nope' }), JSON.stringify({ do: 'join', room: t.room, name: ' anu ' }), JSON.stringify({ do: 'join', room: t.room, name: {} }), JSON.stringify({ do: 'start', name: 'A', title: 'x', amount: 1e9, currency: 'INR', day: '2026-12-25' }), JSON.stringify({ do: 'start', name: 'A', title: 'x', amount: 10, currency: 'INR', day: '2026-13-45' }), JSON.stringify({ do: 'start', name: 'A', title: 'x', amount: 10, currency: 'INR', day: '2026-12-01' })]) {
      expect(await createFriend({ store: memoryStore(), now: () => DAY })(raw)).toMatchObject({ ok: false });
      expect(await t.say(JSON.parse(raw.startsWith('{') ? raw : '{}'))).toMatchObject({ ok: false });
    }
    for (const m of [{ do: 'draw' }, { do: 'remove', id: t.seats.Anu.id }, { do: 'apart', a: t.seats.Ben.id, b: t.seats.Anu.id, on: true }]) await expect(t.as('Ben', m)).rejects.toThrow('Only the organiser');
    expect(await t.say({ do: 'peek', room: t.room })).toEqual({ ok: true, peek: { title: 'Cousins', people: 5, drawn: false } });
  });
});
