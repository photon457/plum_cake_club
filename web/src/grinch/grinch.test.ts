import { expect, it } from 'vitest';
import { memoryRelay } from '../../../shared/chrillion/relay';
import { MAX_MESSAGE } from '../../../shared/chrillion/protocol';
import { type Game, MAX_TABLE, NEW, OPTIONS, SCARVES, accuse, addPlayer, cardOf, carryOn, clue, count, deal, load, look, maxGrinches, nameProblem, removePlayer, save, startVote, steal, tells, turnOf, viewOf, vote } from './game';
import { type HostMessage, Table, newPad, seal, unseal } from './table';
import { WORDS } from './words';

const table = (n: number, grinches = 1): Game => { let g: Game = { ...NEW, grinches }; for (let i = 0; i < n; i++) g = addPlayer(g, `p${i}`, `P${i}`); return g; };
const voting = (n: number, culprits: string[]): Game => { let g = { ...deal(table(n, culprits.length)), culprits }; for (const p of g.players) g = look(g, p.id, 0); return startVote(g); };
const points = (g: Game) => g.players.map((p) => p.points);

it('has enough short words of every kind, none twice', () => {
  const all = Object.values(WORDS).flat();
  expect(new Set(all.map((w) => w.toLowerCase())).size).toBe(all.length);
  for (const [hint, words] of Object.entries(WORDS)) {
    expect(words.length, hint).toBeGreaterThan(OPTIONS);
    for (const w of words) { expect(w.length).toBeLessThan(20); expect(new TextEncoder().encode(`0|${w}|${hint}`).length).toBeLessThanOrEqual(64); }
  }
});
it('keeps names apart and Grinches in the minority', () => {
  expect(nameProblem(table(1), ' p0 ')).toContain('already');
  expect(nameProblem(table(MAX_TABLE), 'Late')).toBeTruthy();
  expect(addPlayer(table(1), 'x', 'p0').players[1].name).toBe('p0 2');
  expect([3, 4, 5, 7, 12].map(maxGrinches)).toEqual([1, 1, 2, 3, 3]);
  expect(removePlayer(table(5, 2), 'p0').grinches).toBe(1);
  expect(new Set(table(12).players.map((p) => p.scarf)).size).toBe(SCARVES.length);
  expect(deal(table(2)).phase).toBe('lobby');
});
it('gives anyone a turn as the Grinch, and no word twice until all are used', () => {
  let g = table(5, 2);
  const seen = new Set<string>(), words = new Set<string>(), total = Object.values(WORDS).flat().length;
  for (let i = 0; i < total; i++) { g = deal(g); words.add(g.word); g.culprits.forEach((id) => seen.add(id)); expect(new Set(g.culprits).size).toBe(2); }
  expect(words.size).toBe(total);
  expect(seen.size).toBe(5);
  expect(deal(g).word).not.toBe(g.word);
});
it('tells the Grinch the kind of thing, never the word', () => {
  const g = { ...deal(table(4)), culprits: ['p2'] };
  expect(cardOf(g, 'p2')).toEqual({ grinch: true, word: '', hint: g.hint });
  expect(cardOf(g, 'p1')).toEqual({ grinch: false, word: g.word, hint: g.hint });
  for (const phase of ['look', 'talk', 'vote', 'verdict'] as const) {
    const view = JSON.stringify(viewOf({ ...g, phase }, 0));
    expect(view).not.toContain(g.word);
    expect(view).not.toContain('"culprits":["p2"]');
  }
});
it('one phone: one wrong head and the Grinch gets away', () => {
  let g = accuse(voting(4, ['p1']), 'p0');
  expect(g).toMatchObject({ phase: 'verdict', last: true });
  g = carryOn(g);
  expect(g.phase).toBe('scores');
  expect(points(g)).toEqual([0, 3, 0, 0]);
});
it('one phone: a caught Grinch can steal points back with the word', () => {
  const g = carryOn(accuse(voting(4, ['p1']), 'p1'));
  expect(g.phase).toBe('steal');
  expect(new Set(g.options).size).toBe(OPTIONS);
  expect(g.options).toContain(g.word);
  expect(points(steal(g, g.word))).toEqual([1, 2, 1, 1]);
  expect(points(steal(g, g.options.find((w) => w !== g.word)!))).toEqual([1, 0, 1, 1]);
  expect(steal(g, 'not a choice').phase).toBe('steal');
});
it('two Grinches: two tries, and the free one scores', () => {
  let g = accuse(voting(5, ['p0', 'p1']), 'p0');
  expect(g.last).toBe(false);
  g = carryOn(g);
  expect(accuse(g, 'p0').phase).toBe('vote'); // that head is already off
  g = steal(carryOn(accuse(g, 'p4')), '');
  expect(points(g)).toEqual([0, 3, 1, 1, 1]);
});
it('votes: most votes loses a head, a tie saves everyone, and a good eye earns a point', () => {
  let g = voting(4, ['p1']);
  expect(vote(g, 'p0', 'p0')).toBe(g);
  for (const [a, b] of [['p0', 'p1'], ['p1', 'p0'], ['p2', 'p1'], ['p3', 'p0']]) g = vote(g, a, b);
  const tie = count(g);
  expect(tie.latest).toEqual([]);
  expect(points(carryOn(tie))).toEqual([1, 3, 1, 0]);
  const hit = count(vote(g, 'p3', 'p1'));
  expect(hit.latest).toEqual(['p1']);
  expect(points(steal(carryOn(hit), ''))).toEqual([2, 0, 2, 2]);
});
it('throws a damaged save away', () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } };
  save(store, voting(4, ['p1']));
  expect(load(store)?.phase).toBe('vote');
  for (const broken of ['{', 'null', '{"phase":"vote","players":null}', '{"phase":"vote","players":[{"id":"a","name":"A","points":0,"scarf":0}]}', '[]']) {
    kept.set('find-the-grinch', broken);
    expect(load(store)).toBeNull();
    expect(kept.size).toBe(0);
  }
});
it('seals cards that only their owner can read, all the same length', () => {
  const pad = newPad(), a = { grinch: false, word: 'Grandmother’s house', hint: 'A place or a journey' }, b = { grinch: true, word: '', hint: 'A place or a journey' };
  expect(unseal(seal(a, pad, 14), pad, 14)).toEqual(a);
  expect(unseal(seal(b, pad, 3), pad, 3)).toEqual(b);
  expect(seal(a, pad, 1)).toHaveLength(seal(b, pad, 1).length);
  expect(unseal(seal(a, pad, 1), newPad(), 1)).not.toEqual(a);
});

/** Real messages through the real relay: a host and some guests. */
async function room(names: string[]) {
  const relay = memoryRelay(), pads = new Map<string, string>(), heard = new Map<string, Extract<HostMessage, { type: 'state' }>>(), cards = new Map<string, Record<string, string>>(), chat: string[] = [];
  let host: Table, biggest = 0;
  const post = async (to: string, data: string) => {
    const m = JSON.parse(data);
    if (m.type === 'state') heard.set(to, m);
    if (m.type === 'cards') cards.set(to, m.cards);
    if (m.type === 'chat' && m.id) chat.push(`${to}<${m.id}:${m.text}`);
    if (to === names[0] && m.type === 'arrived') host.arrive(m.id, m.name);
    else if (to === names[0] && m.type === 'left') host.leave(m.id);
    else if (to === names[0] && m.from) host.receive(m.from, m);
    return true;
  };
  let code = '';
  await relay.receive(names[0], '{"type":"join","name":"x"}', async (_, d) => { code = JSON.parse(d).room; return true; });
  const queue: Promise<unknown>[] = [];
  host = new Table(names[0], names[0], (m) => { const raw = JSON.stringify(m); biggest = Math.max(biggest, raw.length); queue.push(relay.receive(names[0], raw, post)); });
  const send = async (from: string, m: object) => { await relay.receive(from, JSON.stringify(m), post); while (queue.length) await queue.shift(); };
  const flush = async () => { while (queue.length) await queue.shift(); };
  const join = async (name: string) => { pads.set(name, newPad()); await send(name, { type: 'join', room: code, name }); await send(name, { type: 'hello', pad: pads.get(name) }); };
  for (const name of names.slice(1)) await join(name);
  return { host, relay, post, send, flush, pads, heard, cards, chat, code, join, size: () => biggest };
}
const LONG = Array.from({ length: 8 }, (_, i) => `connection-${i}-ab=`);

it('own phones: a whole round with eight, small enough for the relay', async () => {
  const t = await room(LONG);
  t.host.settings(2, 3, false); t.host.start(); await t.flush();
  const { culprits, word, round } = t.host.game;
  for (const id of LONG.slice(1)) {
    const card = unseal(t.cards.get(id)![id], t.pads.get(id)!, round);
    expect(card.grinch).toBe(culprits.includes(id));
    expect(card.word).toBe(card.grinch ? '' : word);
    await t.send(id, { type: 'looked', round });
  }
  expect(t.host.game.phase).toBe('look');
  t.host.looked(); expect(t.host.game.phase).toBe('talk');
  t.host.vote(); await t.flush();
  for (const id of LONG.slice(1)) await t.send(id, { type: 'vote', round, suspect: culprits[culprits[0] === id ? 1 : 0] });
  t.host.ballot(LONG[0], culprits[culprits[0] === LONG[0] ? 1 : 0]);
  expect(t.host.game).toMatchObject({ phase: 'verdict' });
  t.host.carryOn(); t.host.steal(''); await t.flush();
  expect(t.heard.get(LONG[1])!.view.word).toBe(word);
  expect(t.size()).toBeLessThan(MAX_MESSAGE);
  t.host.stop();
});
it('own phones: a lost phone does not hold up the table, and comes back to its own card', async () => {
  const t = await room(['Anu', 'Ben', 'Cia', 'Dev']);
  t.host.settings(1, 3, false); t.host.start(); await t.flush();
  const round = t.host.game.round, was = cardOf(t.host.game, 'Ben');
  t.host.looked(); for (const id of ['Cia', 'Dev']) await t.send(id, { type: 'looked', round });
  expect(t.host.game.phase).toBe('look');
  await t.relay.leave('Ben', t.post); await t.flush();
  expect(t.host.game.phase).toBe('talk');
  // Somebody else cannot take the seat without Ben's numbers.
  await t.send('Cia', { type: 'back', was: 'Ben', pad: newPad() });
  expect(t.host.game.players.map((p) => p.id)).toContain('Ben');
  await t.send('Ben2', { type: 'join', room: t.code, name: 'Ben' });
  await t.send('Ben2', { type: 'back', was: 'Ben', pad: t.pads.get('Ben') });
  expect(t.host.game.players.map((p) => [p.id, p.name, p.away])).toEqual([['Anu', 'Anu', false], ['Ben2', 'Ben', false], ['Cia', 'Cia', false], ['Dev', 'Dev', false]]);
  expect(unseal(t.cards.get('Ben2')!.Ben2, t.pads.get('Ben')!, round)).toEqual(was);
  t.host.stop();
});
it('own phones: guests cannot vote twice, vote late, or steal for someone else', async () => {
  const t = await room(['Anu', 'Ben', 'Cia', 'Dev']);
  t.host.settings(1, 3, false); t.host.start(); t.host.hurry(); t.host.vote(); await t.flush();
  t.host.game = { ...t.host.game, culprits: ['Cia'] };
  const round = t.host.game.round;
  await t.send('Ben', { type: 'vote', round: round - 1, suspect: 'Anu' });
  expect(t.host.game.votes).toEqual({});
  await t.send('Ben', { type: 'vote', round, suspect: 'Cia' });
  await t.send('Ben', { type: 'vote', round, suspect: 'Dev' });
  expect(t.host.game.votes).toEqual({ Ben: 'Cia' });
  t.host.count(); t.host.carryOn();
  await t.send('Ben', { type: 'steal', round, pick: t.host.game.word });
  expect(t.host.game.phase).toBe('steal');
  await t.send('Cia', { type: 'steal', round, pick: t.host.game.word });
  expect(t.host.game.phase).toBe('scores');
  await t.join('Late');
  expect(t.host.game.players.find((p) => p.id === 'Late')!.dealt).toBe(false);
  t.host.stop();
});

it('knows when a clue gives the word away', () => {
  for (const [text, word] of [['an ELF!', 'An elf'], ['elves elfs', 'An elf'], ['snow globe', 'Snow globe'], ['snowglobe', 'Snow globe'], ['my Grandmothers house', 'Grandmother’s house']]) expect(tells(text, word), text).toBe(true);
  for (const [text, word] of [['myself', 'An elf'], ['globe', 'Snow globe'], ['anything', '']]) expect(tells(text, word), text).toBe(false);
});
it('online: clues go round twice in turn, then the chat and the vote', async () => {
  const t = await room(LONG);
  t.host.start(); t.host.hurry(); await t.flush();
  const { round, first, word, culprits } = t.host.game;
  expect(t.host.game.phase).toBe('clue');
  expect(turnOf(t.host.game)).toBe(first);
  const snowman = LONG.slice(1).find((id) => !culprits.includes(id) && id !== first)!;
  await t.send(snowman, { type: 'clue', round, text: 'out of turn' });
  expect(t.host.game.clues).toEqual([]);
  for (let i = 0; i < 16; i++) {
    const id = turnOf(t.host.game), say = (text: string) => (id === LONG[0] ? t.host.clue(id, text) : t.send(id, { type: 'clue', round, text }));
    if (!culprits.includes(id)) { await say(`the ${word}`); expect(t.host.game.clues).toHaveLength(i); }
    if (i === 3) t.host.timeUp(); else await say('  twenty four letters long and more ');
    await t.flush();
  }
  expect(t.host.game.phase).toBe('talk');
  expect(t.host.game.clues[3].text).toBe('');
  expect(t.host.game.clues[4].text).toBe('twenty four letters long');
  await t.send(snowman, { type: 'chat', text: `it is ${word}` });
  await t.send(snowman, { type: 'chat', text: 'hmm' });
  expect(new Set(t.chat.map((c) => c.split(':').pop()))).toEqual(new Set(['hmm']));
  t.host.vote(); for (const id of LONG.slice(1)) await t.send(id, { type: 'vote', round, suspect: LONG[0] });
  expect(t.size()).toBeLessThan(MAX_MESSAGE);
  expect(t.heard.get(LONG[1])!.view.phase).toBe('vote');
  t.host.stop();
});
it('online: somebody who drops out is passed over', () => {
  let g: Game = { ...deal({ ...table(4), typed: true }), first: 'p0' };
  g = { ...g, players: g.players.map((p) => (p.id === 'p1' ? { ...p, away: true } : p)) };
  for (const id of ['p0', 'p2', 'p3']) g = look(g, id, 0);
  g = clue(g, 'p0', 'one', 0);
  expect(turnOf(g)).toBe('p2');
  expect(g.clues[1]).toEqual({ id: 'p1', text: '' });
});
