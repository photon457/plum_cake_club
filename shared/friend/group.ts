// Christmas Friend: the rules of one group. Plain functions on plain data. `viewFor` decides what each person may know.
import type { Random } from '../roulette/game';
import { freshDraw, isValid, mend, type Draw, type Pair } from './draw';
import { CURRENCIES, MAX_ADDRESS, MAX_AMOUNT, MAX_NAME, MAX_PEOPLE, MAX_TITLE, MAX_WISH, MIN_PEOPLE, type Plan, type Progress, type View } from './protocol';

export interface Person {
  id: string; name: string; token: string; wish: string; address: string;
  /** Came after the draw and has not been let in. */
  waiting: boolean;
  progress: Progress;
  /** Their own present is here. */
  arrived: boolean;
  /** The repair of a draw gave them someone else. */
  isNew: boolean;
}
export interface Group extends Plan {
  code: string; organiser: string; people: Person[]; apart: Pair[];
  drawn: boolean;
  /** Kept when a repair is impossible, so that the next draw still changes as little as it can. */
  gives: Draw;
  lately: View['lately'];
  next: number;
}

/** What a rule says when it refuses. */
export class Refused extends Error {}
const refuse = (reason: string): never => { throw new Refused(reason); };

const line = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/[<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');
const lines = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max).trim() : '');

const INDIA = 5.5 * 3_600_000;
/** Today in India, as YYYY-MM-DD. */
export const today = (now: number) => new Date(now + INDIA).toISOString().slice(0, 10);
/** When a day begins in India. */
export const startOf = (day: string) => Date.parse(`${day}T00:00:00+05:30`);

export function readPlan(m: Record<string, unknown>, now: number): Plan {
  const title = line(m.title, MAX_TITLE) || refuse('Give the group a name, so people know what they’re joining.');
  const amount = typeof m.amount === 'number' && Number.isFinite(m.amount) ? Math.round(m.amount) : 0;
  if (amount < 1 || amount > MAX_AMOUNT) refuse('Set a budget of 1 or more.');
  const currency = (CURRENCIES as readonly unknown[]).includes(m.currency) ? m.currency as string : refuse('Pick a currency from the list.');
  const day = typeof m.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(m.day) && !Number.isNaN(startOf(m.day)) ? m.day : refuse('Pick a gift day.');
  if (day <= today(now)) refuse('Pick a gift day after today.');
  if (startOf(day) > now + 366 * 86_400_000) refuse('Pick a gift day within a year.');
  return { title, amount, currency, day };
}

/** The gift day has come and the names are out. */
export const isOpen = (g: Group, now: number) => g.drawn && now >= startOf(g.day);
const stillSecret = (g: Group, now: number) => { if (isOpen(g, now)) refuse('The names are out, so the group stays as it is.'); };

export const members = (g: Group) => g.people.filter((p) => !p.waiting);
const idsOf = (g: Group) => members(g).map((p) => p.id);

export function enter(g: Group, typed: unknown, token: string): Person {
  const name = line(typed, MAX_NAME) || refuse('Type your name first.');
  if (g.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) refuse(`There’s already a ${name} in this group. If that’s you, open your own link. If not, add an initial.`);
  if (g.people.length >= MAX_PEOPLE) refuse(`This group is full. It takes ${MAX_PEOPLE} people.`);
  const me: Person = { id: `p${g.next++}`, name, token, wish: '', address: '', waiting: g.drawn, progress: 'none', arrived: false, isNew: false };
  g.people.push(me);
  return me;
}

export function newGroup(code: string, plan: Plan, name: unknown, token: string): Group {
  const g: Group = { ...plan, code, organiser: '', people: [], apart: [], drawn: false, gives: {}, lately: null, next: 1 };
  g.organiser = enter(g, name, token).id;
  return g;
}

const spent = (g: Group) => (id: string) => ({ none: 0, bought: 1, posted: 2 })[g.people.find((p) => p.id === id)!.progress];

function take(g: Group, draw: Draw) {
  if (!isValid(draw, idsOf(g), g.apart)) throw new Error('That is not a draw');
  for (const p of members(g)) {
    if (g.gives[p.id] === draw[p.id]) continue;
    p.isNew = p.id in g.gives;
    p.progress = 'none';
    g.people.find((x) => x.id === draw[p.id])!.arrived = false;
  }
  g.gives = draw;
  g.drawn = true;
}

/** Changes as little as possible for everyone who is staying. False if the pairs kept apart make that impossible. */
function repair(g: Group, random: Random): boolean {
  const ids = idsOf(g), draw = ids.length < MIN_PEOPLE ? null : mend(g.gives, ids, g.apart, spent(g), random);
  if (draw) take(g, draw);
  return Boolean(draw);
}

export function drawNames(g: Group, random: Random) {
  if (g.drawn) refuse('The draw is already done.');
  const ids = idsOf(g);
  if (ids.length < MIN_PEOPLE) refuse(`You need at least ${MIN_PEOPLE} people.`);
  const draw = Object.keys(g.gives).length ? mend(g.gives, ids, g.apart, spent(g), random) : freshDraw(ids, g.apart, random);
  if (!draw) return refuse('Too many people are kept apart for a draw to work. Take one pair off the list.');
  take(g, draw);
  g.lately = null;
}

/** Someone leaves. After a draw the gap is closed without telling anyone else what changed. */
export function leave(g: Group, id: string, now: number, random: Random) {
  stillSecret(g, now);
  const gone = g.people.find((p) => p.id === id) ?? refuse('They’re not in this group any more.');
  g.people = g.people.filter((p) => p !== gone);
  g.apart = g.apart.filter((pair) => !pair.includes(id));
  if (g.organiser === id) g.organiser = members(g)[0]?.id ?? g.people[0]?.id ?? '';
  if (gone.waiting) return;
  delete g.gives[id];
  if (!g.drawn) return;
  g.drawn = repair(g, random);
  if (!g.drawn) for (const p of g.people) p.waiting = false;
  g.lately = { name: gone.name, at: now, redraw: !g.drawn };
}

export function admit(g: Group, id: string, now: number, random: Random) {
  stillSecret(g, now);
  const p = g.people.find((x) => x.id === id && x.waiting) ?? refuse('They’re not waiting any more.');
  p.waiting = false;
  if (g.drawn && !repair(g, random)) { p.waiting = true; refuse(`The pairs you kept apart leave nobody for ${p.name}.`); }
}

/** Only before a draw: afterwards, watching what a new pair changes would give the draw away. */
export function keepApart(g: Group, a: unknown, b: unknown, on: unknown) {
  if (g.drawn) refuse('The draw is done, so pairs can’t change.');
  const ids = idsOf(g);
  if (typeof a !== 'string' || typeof b !== 'string' || a === b || !ids.includes(a) || !ids.includes(b)) return refuse('Pick two different people.');
  g.apart = g.apart.filter((pair) => !(pair.includes(a) && pair.includes(b)));
  if (on) g.apart.push([a, b]);
}

export function changePlan(g: Group, plan: Plan, now: number) {
  stillSecret(g, now);
  // Names come out on the gift day, so after the draw it may only move later.
  if (g.drawn && plan.day < g.day) refuse('The names come out on the gift day, so now it can only move later.');
  Object.assign(g, plan);
}

export function writeWish(p: Person, wish: unknown, address: unknown) {
  p.wish = lines(wish, MAX_WISH);
  p.address = lines(address, MAX_ADDRESS);
}

export function setProgress(g: Group, p: Person, progress: unknown) {
  if (!g.drawn || p.waiting) refuse('The draw isn’t done yet.');
  if (progress !== 'none' && progress !== 'bought' && progress !== 'posted') return refuse('Pick bought or posted.');
  p.progress = progress;
  p.isNew = false;
}

export function viewFor(g: Group, id: string, now: number): View {
  const me = g.people.find((p) => p.id === id)!, all = members(g);
  const open = isOpen(g, now);
  const view: View = {
    title: g.title, amount: g.amount, currency: g.currency, day: g.day, room: g.code, you: id, organiser: g.organiser,
    stage: open ? 'open' : g.drawn ? 'drawn' : 'gather',
    people: all.map((p) => ({ id: p.id, name: p.name, hasWish: Boolean(p.wish) })),
    waiting: g.people.filter((p) => p.waiting).map(({ id, name }) => ({ id, name })),
    wish: me.wish, address: me.address, lately: g.lately,
  };
  if (g.organiser === id) view.apart = g.apart;
  if (!g.drawn || me.waiting) return view;
  const named = (x: string) => g.people.find((p) => p.id === x)!;
  const friend = named(g.gives[id]), santa = all.find((p) => g.gives[p.id] === id)!;
  view.friend = { name: friend.name, wish: friend.wish, address: friend.address, arrived: friend.arrived, isNew: me.isNew };
  view.progress = me.progress;
  view.parcel = { posted: santa.progress === 'posted', arrived: me.arrived };
  view.tally = { bought: all.filter((p) => p.progress !== 'none').length, posted: all.filter((p) => p.progress === 'posted').length };
  if (open) view.list = all.map((p) => ({ from: p.name, to: named(g.gives[p.id]).name }));
  return view;
}
