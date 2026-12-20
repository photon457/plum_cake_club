// Christmas Friend: groups and who may do what in them. It runs on Lambda (infra/lambda/friend.ts) and in the dev server
// (web/tools/friend-dev.ts). A group lives for weeks and nobody keeps the page open, so this is plain question and answer.
import type { Random } from '../roulette/game';
import { fairRandom, secret, type Store } from '../roulette/server';
import { admit, changePlan, drawNames, enter, isOpen, keepApart, leave, members, newGroup, readPlan, Refused, setProgress, startOf, viewFor, writeWish, type Group, type Person } from './group';
import { KEEP_DAYS, type Answer } from './protocol';

export interface Deps { store: Store; now?: () => number; random?: Random }

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ROOM = /^[A-HJ-NP-Z]{4}$/;
const MAX_RAW = 6000;
const keyOf = (code: string) => `FRIEND#${code}`;
const GONE: Answer = { ok: false, gone: true, reason: 'You’re not in this group any more.' };

export function createFriend({ store, now = Date.now, random = fairRandom }: Deps) {
  const keep = (g: Group) => Math.max(startOf(g.day) - now(), 0) + KEEP_DAYS * 86_400_000;

  async function start(m: Record<string, unknown>): Promise<Answer> {
    const plan = readPlan(m, now()), token = secret();
    for (let tries = 0; tries < 8; tries++) {
      const g = newGroup(Array.from({ length: 4 }, () => LETTERS[random(LETTERS.length)]).join(''), plan, m.name, token);
      if (await store.put(keyOf(g.code), g, 0, keep(g))) return { ok: true, token, view: viewFor(g, g.organiser, now()) };
    }
    return { ok: false, reason: 'No code is free right now. Try again.' };
  }

  /** Does one thing for one person. Returns false if there is nothing to save. */
  function act(g: Group, me: Person, m: Record<string, unknown>): boolean {
    const organiser = () => { if (g.organiser !== me.id) throw new Refused('Only the organiser can do that.'); };
    switch (m.do) {
      case 'look': return false;
      case 'wish': writeWish(me, m.wish, m.address); return true;
      case 'progress': setProgress(g, me, m.progress); return true;
      case 'arrived': if (!g.drawn || me.waiting) throw new Refused('The draw isn’t done yet.'); me.arrived = m.on === true; return true;
      case 'leave': leave(g, me.id, now(), random); return true;
      case 'plan': organiser(); changePlan(g, readPlan(m, now()), now()); return true;
      case 'apart': organiser(); keepApart(g, m.a, m.b, m.on); return true;
      case 'draw': organiser(); drawNames(g, random); return true;
      case 'admit': organiser(); admit(g, String(m.id), now(), random); return true;
      case 'remove': organiser(); if (m.id === me.id) throw new Refused('To go yourself, use “I can’t take part any more”.'); leave(g, String(m.id), now(), random); return true;
      default: throw new Refused('This page is out of date. Reload it.');
    }
  }

  async function answer(m: Record<string, unknown>): Promise<Answer> {
    if (m.do === 'start') return start(m);
    const code = typeof m.room === 'string' ? m.room.toUpperCase() : '';
    for (let tries = 0; tries < 12; tries++) {
      const saved = ROOM.test(code) ? await store.get<Group>(keyOf(code)) : null;
      if (!saved) return { ok: false, gone: true, reason: 'There’s no group with that code. It may have been deleted, which happens a month after the gift day.' };
      const g = structuredClone(saved.value);
      if (m.do === 'peek') return { ok: true, peek: { title: g.title, people: members(g).length, drawn: g.drawn } };
      const token = m.do === 'join' ? secret() : '';
      let me: Person | undefined, changed = true;
      if (token) {
        if (isOpen(g, now())) return { ok: false, reason: 'This group has already had its gift day. Start a new one.' };
        me = enter(g, m.name, token);
      }
      else {
        me = typeof m.token === 'string' ? g.people.find((p) => p.token === m.token) : undefined;
        if (!me) return GONE;
        changed = act(g, me, m);
      }
      if (changed) {
        if (!(await store.put(keyOf(code), g, saved.version, keep(g)))) { // someone was faster: read it again
          await new Promise((r) => setTimeout(r, 10 + Math.random() * 40 * (tries + 1)));
          continue;
        }
        if (!g.people.length) await store.del(keyOf(code));
      }
      if (!g.people.includes(me)) return GONE;
      return { ok: true, view: viewFor(g, me.id, now()), ...(token && { token }) };
    }
    return { ok: false, reason: 'Too many people are changing this group at once. Try again.' };
  }

  return async function ask(raw: string): Promise<Answer> {
    if (raw.length > MAX_RAW) return { ok: false, reason: 'That’s too long. Make it shorter.' };
    let m: unknown;
    try { m = JSON.parse(raw); } catch { m = null; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return { ok: false, reason: 'This page is out of date. Reload it.' };
    try { return await answer(m as Record<string, unknown>); } catch (error) {
      if (error instanceof Refused) return { ok: false, reason: error.message };
      throw error;
    }
  };
}
