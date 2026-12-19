import { beforeEach, describe, expect, it } from 'vitest';
import { draw, GRACE_MS, GUESS_MS, REVEAL_MS, WRITE_MS, seasonOf, SEAL_MS, TRIAL_MS } from '../../../shared/roulette/game';
import { openRouterProphet, readProphecies, type Prophet } from '../../../shared/roulette/host';
import { HOUSE, type CapsuleView, type RoomView, type ServerMessage } from '../../../shared/roulette/protocol';
import { createRoulette, memoryStore } from '../../../shared/roulette/server';

const random = (n: number) => Math.floor(Math.random() * n);

let time: number;
let heard: Record<string, ServerMessage[]>;
let dead: Set<string>;
let game: ReturnType<typeof createRoulette>;
const post = async (c: string, data: string) => { if (dead.has(c)) return false; (heard[c] ??= []).push(JSON.parse(data)); return true; };
const send = (c: string, m: unknown) => game.receive(c, JSON.stringify(m), post);
const last = (c: string, type: string) => heard[c].filter((m) => m.type === type).at(-1);
const room = (c: string) => last(c, 'room') as RoomView;
const tin = (c: string) => last(c, 'capsule') as CapsuleView;
const joined = (c: string) => heard[c].find((m) => m.type === 'joined') as { room: string; token: string };
const refusal = (c: string) => (last(c, 'refused') as { reason: string }).reason;
const open = (prophet?: Prophet) => { heard = {}; dead = new Set(); game = createRoulette({ store: memoryStore(), now: () => time, prophet }); };

async function gather(...names: string[]) {
  await send(names[0], { type: 'join', name: names[0] });
  const code = joined(names[0]).room;
  await Promise.all(names.slice(1).map((n) => send(n, { type: 'join', name: n, room: code })));
  return code;
}
const writeAll = (names: string[]) => Promise.all(names.map((n) => send(n, { type: 'write', other: `other by ${n}`, own: `own by ${n}` })));
/** A guess that is allowed, right or wrong. */
const anyGuess = (c: string) => { const [a, b] = room(c).people; return send(c, { type: 'guess', card: room(c).card!.number, target: a.id, author: b.id }); };
async function playCards(names: string[]) {
  while (room(names[0]).phase === 'guess') {
    await Promise.all(names.map(anyGuess));
    await send(names[0], { type: 'next' });
  }
}

beforeEach(() => { time = Date.parse('2026-12-20T20:00:00+05:30'); open(); });

describe('the draw', () => {
  it('never gives anyone themselves, gives everyone exactly one, and treats every draw alike', () => {
    for (const n of [3, 4, 8]) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      for (let k = 0; k < 300; k++) {
        const d = draw(ids, random);
        expect([...d].every(([from, to]) => from !== to)).toBe(true);
        expect(new Set(d.values()).size).toBe(n);
      }
    }
    const seen = new Map<string, number>();
    for (let k = 0; k < 9000; k++) { const key = [...draw(['a', 'b', 'c', 'd'], random).values()].join(''); seen.set(key, (seen.get(key) ?? 0) + 1); }
    expect(seen.size).toBe(9);
    for (const count of seen.values()) expect(count).toBeGreaterThan(800); // 1000 expected
  });

  it('is done again when someone leaves before anything is written', async () => {
    const names = ['Anu', 'Ben', 'Cia', 'Dev'];
    await gather(...names);
    await send('Anu', { type: 'start' });
    await send('Dev', { type: 'leave' });
    const left = ['Anu', 'Ben', 'Cia'].map(room);
    expect(left[0].people).toHaveLength(3);
    const targets = left.map((v) => v.writeFor!);
    expect(new Set(targets).size).toBe(3);
    left.forEach((v) => expect(v.writeFor).not.toBe(v.you));
  });
});

describe('rooms', () => {
  it('needs three people, unique names, and only the host starts', async () => {
    const code = await gather('Anu', 'Ben');
    await send('Anu', { type: 'start' });
    expect(room('Anu').phase).toBe('lobby');
    await send('x', { type: 'join', name: 'ben', room: code });
    expect(refusal('x')).toMatch(/already in there/);
    await send('Cia', { type: 'join', name: 'Cia', room: code.toLowerCase() });
    await send('Ben', { type: 'start' });
    expect(room('Anu').phase).toBe('lobby');
    await send('Anu', { type: 'start' });
    expect(room('Cia').phase).toBe('write');
    await send('y', { type: 'join', name: 'Late', room: code });
    expect(refusal('y')).toMatch(/middle of a round/);
    await send('z', { type: 'join', name: 'Z', room: 'ZZZZZ' });
    expect(refusal('z')).toMatch(/no room/);
  });

  it('holds eight, even when they all arrive at once', async () => {
    const names = 'abcdefgh'.split('');
    const code = await gather(...names);
    expect(new Set(names.map((n) => room(n).you)).size).toBe(8);
    expect(heard.b[0].type).toBe('joined'); // before any picture of the room
    await send('i', { type: 'join', name: 'i', room: code });
    expect(refusal('i')).toMatch(/full/);
  });

  it('lets a phone come back to its own seat, and moves the host on', async () => {
    const names = ['Anu', 'Ben', 'Cia'];
    const code = await gather(...names);
    await send('Anu', { type: 'start' });
    const before = room('Anu');
    await game.leave('Anu', post);
    expect(room('Ben').host).toBe(room('Ben').you);
    await send('Anu2', { type: 'join', name: '', room: code, token: joined('Anu').token });
    expect(room('Anu2')).toMatchObject({ you: before.you, writeFor: before.writeFor, phase: 'write' });
    // A late goodbye from the old connection must not throw the new one out.
    await game.leave('Anu', post);
    expect(room('Ben').people.every((p) => p.here)).toBe(true);
  });

  it('waits a little for a quiet phone, then goes on without it', async () => {
    const names = ['Anu', 'Ben', 'Cia', 'Dev'];
    await gather(...names);
    await send('Anu', { type: 'start' });
    dead.add('Dev');
    await writeAll(['Anu', 'Ben', 'Cia']);
    expect(room('Anu').phase).toBe('write');
    expect(room('Anu').deadline).toBe(time + GRACE_MS);
    await send('Ben', { type: 'poke' });
    expect(room('Anu').phase).toBe('write');
    time += GRACE_MS;
    await send('Ben', { type: 'poke' });
    expect(room('Anu').phase).toBe('guess');
    expect(room('Anu').card!.of).toBe(4); // three written, one from Appachan
  });
});

describe('a round', () => {
  const names = ['Anu', 'Ben', 'Cia', 'Dev'];

  it('never sends a secret before its time', async () => {
    await gather(...names);
    await send('Anu', { type: 'start' });
    await writeAll(names);
    heard = Object.fromEntries(names.map((n) => [n, heard[n].slice(-1)]));
    for (const n of names) {
      const v = room(n), raw = JSON.stringify(v);
      expect(v.phase).toBe('guess');
      expect(raw).not.toMatch(/own by|token|"author"|"conn"|"target"/);
      expect(v.card!.mine).toBe(v.card!.text === `other by ${n}`);
    }
    await send('Anu', { type: 'guess', card: 1, target: room('Anu').people[0].id, author: room('Anu').people[1].id });
    expect(JSON.stringify(room('Ben'))).not.toMatch(/"author"|"target"/); // nor what others guessed
    expect(JSON.stringify(heard)).not.toContain('own by');
  });

  it('scores guesses, fooled players and decoys', async () => {
    await gather(...names);
    await send('Anu', { type: 'start' });
    const writesFor = Object.fromEntries(names.map((n) => [n, room(n).writeFor!]));
    const ids = Object.fromEntries(names.map((n) => [n, room(n).you]));
    await writeAll(names);
    const expected = Object.fromEntries(names.map((n) => [ids[n], { detective: 0, liar: 0 }]));
    let decoys = 0;
    while (room('Anu').phase === 'guess') {
      const author = names.find((n) => room('Anu').card!.text === `other by ${n}`);
      if (author) {
        // Everyone gets it right except the first other person, who blames somebody else.
        const others = names.filter((n) => n !== author), wrong = others[0];
        for (const n of names) {
          const target = writesFor[author];
          const bad = names.map((x) => ids[x]).find((id) => id !== ids[author] && id !== target)!;
          await send(n, { type: 'guess', card: room(n).card!.number, target, author: n === wrong || n === author ? bad : ids[author] });
        }
        for (const n of others) expected[ids[n]].detective += n === wrong ? 1 : 3;
        expected[ids[author]].liar += 1;
        const a = room('Anu').card!.answer!;
        expect(a).toMatchObject({ target: writesFor[author], author: ids[author], fooled: 1 });
        expect(a.results.some((r) => r.id === ids[author])).toBe(false);
        // Only the person it is for can judge it.
        await send(author, { type: 'verdict', card: room('Anu').card!.number, verdict: 'fair' });
        expect(room('Anu').card!.answer!.verdict).toBeUndefined();
        await send(names.find((n) => ids[n] === writesFor[author])!, { type: 'verdict', card: room('Anu').card!.number, verdict: 'slander' });
        expect(room('Anu').card!.answer!.verdict).toBe('slander');
      } else {
        decoys++;
        for (const n of names) await send(n, { type: 'guess', card: room(n).card!.number, target: ids.Anu, author: HOUSE });
        for (const r of room('Anu').card!.answer!.results) expected[r.id].detective += r.points;
        expect(room('Anu').card!.answer!.results.every((r) => r.author)).toBe(true);
      }
      await send('Ben', { type: 'next' });
      expect(room('Anu').phase).toBe('reveal');
      await send('Anu', { type: 'next' });
    }
    expect(decoys).toBe(1);
    expect(room('Anu').phase).toBe('scores');
    expect(Object.fromEntries(room('Anu').scores!.map(({ id, ...s }) => [id, s]))).toEqual(expected);
  });

  it('survives everyone answering in the same instant, and ignores nonsense', async () => {
    const eight = 'abcdefgh'.split('');
    await gather(...eight);
    await send('a', { type: 'start' });
    await writeAll(eight);
    expect(room('a')).toMatchObject({ phase: 'guess', card: { of: 9 } });
    for (const raw of ['nope', '[]', 'null', '{"type":"guess","target":{"$ne":1}}', 'x'.repeat(9000)]) await game.receive('a', raw, post);
    const me = room('a').you;
    await send('a', { type: 'guess', card: 1, target: me, author: me });
    expect(room('a').card!.guess).toBeUndefined();
    await Promise.all(eight.map(anyGuess));
    expect(room('a').phase).toBe('reveal');
  });

  it('goes on when the time is up, by the server clock only', async () => {
    await gather(...names);
    await send('Anu', { type: 'start' });
    await writeAll(names);
    await send('Ben', { type: 'poke' });
    expect(room('Anu').phase).toBe('guess');
    time += GUESS_MS;
    await send('Ben', { type: 'poke' });
    expect(room('Anu')).toMatchObject({ phase: 'reveal', card: { answer: { results: [] } } });
  });

  it('keeps half-finished writing, but only at the very end', async () => {
    await gather(...names);
    await send('Anu', { type: 'start' });
    await writeAll(names.slice(1));
    await send('Anu', { type: 'write', other: 'nearly', own: '', late: true });
    expect(room('Anu').phase).toBe('write');
    time += WRITE_MS - 2000;
    await send('Anu', { type: 'write', other: 'nearly', own: '', late: true });
    expect(room('Anu')).toMatchObject({ phase: 'guess', card: { of: 5 } });
  });

  it('does not let a late guess land on the next slip, and moves on if the host has gone quiet', async () => {
    await gather(...names);
    await send('Anu', { type: 'start' });
    await writeAll(names);
    await Promise.all(names.map(anyGuess));
    expect(room('Ben').phase).toBe('reveal');
    time += REVEAL_MS;
    await send('Ben', { type: 'poke' });
    expect(room('Ben')).toMatchObject({ phase: 'guess', card: { number: 2 } });
    const [a, b] = room('Ben').people;
    await send('Ben', { type: 'guess', card: 1, target: a.id, author: b.id });
    expect(room('Ben').card!.guess).toBeUndefined();
  });

  it('pays double for a guess sworn on, once a round, and tells nobody before the reveal', async () => {
    await gather(...names);
    await send('Anu', { type: 'start' });
    const ids = Object.fromEntries(names.map((n) => [n, room(n).you])), writesFor = Object.fromEntries(names.map((n) => [n, room(n).writeFor!]));
    await writeAll(names);
    const writer = () => names.find((n) => room('Anu').card!.text === `other by ${n}`);
    while (!writer()) { await Promise.all(names.map(anyGuess)); await send('Anu', { type: 'next' }); }
    const w = writer()!, card = room('Anu').card!.number, target = writesFor[w], [right, wrong, plain] = names.filter((n) => n !== w);
    const bad = Object.values(ids).find((id) => id !== ids[w] && id !== target)!;
    const before = Object.fromEntries(names.map((n) => [n, 0]));
    await send(right, { type: 'guess', card, target, author: ids[w], sure: true });
    expect(JSON.stringify(room(plain))).not.toContain('sure');
    await send(wrong, { type: 'guess', card, target, author: bad, sure: true });
    await send(plain, { type: 'guess', card, target, author: bad });
    await send(w, { type: 'guess', card, target, author: bad });
    const a = room('Anu').card!.answer!, points = (n: string) => a.results.find((r) => r.id === ids[n])?.points ?? before[n];
    expect([points(right), points(wrong), points(plain)]).toEqual([5, 1, 1]);
    expect(a).toMatchObject({ fooled: 2, earned: 3, bluff: bad });
    expect(room(right).card!.canSwear).toBe(false);
    expect(room(plain).card!.canSwear).toBe(true);
    await send('Anu', { type: 'next' });
    if (room('Anu').phase !== 'guess') return;
    const [x, y] = room(right).people;
    await send(right, { type: 'guess', card: card + 1, target: x.id, author: y.id, sure: true });
    expect(room(right).card!.guess!.sure).toBeUndefined();
  });

  it('can draw names again into the same tin, and lets a latecomer in between', async () => {
    const code = await gather(...names);
    await send('Anu', { type: 'start' });
    const first = Object.fromEntries(names.map((n) => [n, room(n).writeFor!]));
    await writeAll(names);
    await playCards(names);
    const scores = room('Anu').scores!;
    await send('Eva', { type: 'join', name: 'Eva', room: code });
    expect(room('Eva').phase).toBe('scores');
    await send('Anu', { type: 'more' });
    for (const n of names) { expect(room(n)).toMatchObject({ phase: 'write', hand: 2, needOwn: false }); expect(room(n).writeFor).not.toBe(first[n]); }
    expect(room('Eva').needOwn).toBe(true);
    await Promise.all(names.map((n) => send(n, { type: 'write', other: `again by ${n}`, own: '' })));
    await send('Eva', { type: 'write', other: 'again by Eva', own: 'own by Eva' });
    await playCards([...names, 'Eva']);
    const total = (s: typeof scores) => s.reduce((sum, p) => sum + p.detective + p.liar, 0);
    expect(total(room('Anu').scores!)).toBeGreaterThan(total(scores));
    await send('Anu', { type: 'seal' });
    time = Math.max(time + SEAL_MS, room('Anu').opensAt);
    await send('Anu', { type: 'poke' });
    await send('Anu', { type: 'capsule', id: room('Anu').capsule });
    const raw = JSON.stringify(tin('Anu'));
    for (const n of names) for (const what of ['own', 'other', 'again']) expect(raw).toContain(`${what} by ${n}`);
  });

  it('hides the authors with two decoys when only three play', async () => {
    const three = names.slice(0, 3);
    await gather(...three);
    await send('Anu', { type: 'start' });
    await writeAll(three);
    expect(room('Anu').card!.of).toBe(5);
  });
});

describe('the tin', () => {
  const names = ['Anu', 'Ben', 'Cia'];
  async function seal(trial = false) {
    await gather(...names);
    if (trial) await send('Anu', { type: 'trial', on: true });
    await send('Anu', { type: 'start' });
    await writeAll(names);
    await playCards(names);
    await send('Anu', { type: 'seal' });
  }

  it('opens as the next year begins in India', () => {
    const on = (when: string) => { const s = seasonOf(Date.parse(when)); return [s.year, s.opensAt]; };
    const y2027 = Date.parse('2027-01-01T00:00:00+05:30'), y2028 = Date.parse('2028-01-01T00:00:00+05:30');
    expect(on('2026-12-19T12:00:00+05:30')).toEqual([2027, y2027]);
    expect(on('2026-12-31T23:59:00+05:30')).toEqual([2027, y2027]);
    expect(on('2027-01-01T00:01:00+05:30')).toEqual([2027, y2028]); // for the year that has just begun
    expect(on('2027-12-05T00:00:00+05:30')).toEqual([2028, y2028]);
  });

  it('stays shut until the server says so, then shows everything and takes promises', async () => {
    await seal();
    time += SEAL_MS;
    await send('Ben', { type: 'poke' });
    const id = room('Cia').capsule!;
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    await send('later', { type: 'capsule', id });
    expect(tin('later').open).toBe(false);
    expect(JSON.stringify(tin('later'))).not.toMatch(/own|prophecy|other by|author/);
    await send('later', { type: 'witness', id, voter: 'p1', about: 'p2', on: true });
    time = tin('later').opensAt - 1;
    await send('later', { type: 'capsule', id });
    expect(tin('later').open).toBe(false);
    time += 1;
    await send('later', { type: 'capsule', id });
    const anu = tin('later').people.find((p) => p.name === 'Anu')!;
    expect(anu).toMatchObject({ own: 'own by Anu', witnesses: [] });
    expect(anu.prophecy).toContain('Anu');
    await send('later', { type: 'witness', id, voter: 'p1', about: 'p2', on: true });
    await send('later', { type: 'witness', id, voter: 'p2', about: 'p2', on: true });
    expect(tin('later').people.find((p) => p.id === 'p2')!.witnesses).toEqual(['p1']);
    await send('later', { type: 'witness', id, voter: 'p1', about: 'p2', on: false });
    expect(tin('later').people.find((p) => p.id === 'p2')!.witnesses).toEqual([]);
    await send('later', { type: 'capsule', id: 'f'.repeat(32) });
    expect(heard.later.at(-1)!.type).toBe('nothing');
  });

  it('sealed just before midnight, opens at midnight and not before', async () => {
    time = Date.parse('2026-12-31T23:59:50+05:30');
    await seal();
    time += SEAL_MS;
    await Promise.all(names.map((n) => send(n, { type: 'poke' })));
    const id = room('Anu').capsule!;
    expect(room('Anu')).toMatchObject({ phase: 'sealed', opensAt: Date.parse('2027-01-01T00:00:00+05:30') });
    await send('Anu', { type: 'capsule', id });
    expect(tin('Anu').open).toBe(false);
    time = Date.parse('2027-01-01T00:00:00+05:30');
    await send('Anu', { type: 'capsule', id });
    expect(tin('Anu').open).toBe(true);
  });

  it('can be tried out, opening after a minute, and the same people can play again', async () => {
    await seal(true);
    time += SEAL_MS;
    await send('Anu', { type: 'poke' });
    const id = room('Anu').capsule!;
    time += TRIAL_MS;
    await send('Anu', { type: 'capsule', id });
    expect(tin('Anu').open).toBe(true);
    await send('Anu', { type: 'again' });
    expect(room('Ben')).toMatchObject({ phase: 'lobby', people: [{ name: 'Anu' }, { name: 'Ben' }, { name: 'Cia' }] });
    await send('Anu', { type: 'start' });
    expect(room('Ben').phase).toBe('write');
  });

  it('keeps the AI’s prophecies, and manages without them', async () => {
    open(async (people) => ({ [people[0].id]: `Saw ${people[0].own}` }));
    await seal(true);
    time += SEAL_MS;
    await send('Anu', { type: 'poke' });
    time += TRIAL_MS;
    await send('Anu', { type: 'capsule', id: room('Anu').capsule });
    expect(tin('Anu').people.find((p) => p.name === 'Anu')!.prophecy).toBe('Saw own by Anu');
    expect(tin('Anu').people.find((p) => p.name === 'Ben')!.prophecy).toContain('Ben');
  });
});

describe('OpenRouter', () => {
  const people = [{ id: 'p1', name: 'Anu', own: 'x', fromFriends: [] }];
  it('reads JSON even when the model talks around it', () => {
    expect(readProphecies('Sure! ```json\n{"p1":" <b>Hi ","p9":"no"}\n```', ['p1', 'p2'])).toEqual({ p1: 'bHi' });
    expect(readProphecies('I cannot do that', ['p1'])).toBeNull();
  });
  it('gives up quietly on errors', async () => {
    const bad = (async () => new Response('no', { status: 401 })) as typeof fetch;
    expect(await openRouterProphet('k', 'm', bad)(people, 2027)).toBeNull();
    const good = (async () => Response.json({ choices: [{ message: { content: '{"p1":"Yes"}' } }] })) as typeof fetch;
    expect(await openRouterProphet('k', 'm', good)(people, 2027)).toEqual({ p1: 'Yes' });
  });
});
