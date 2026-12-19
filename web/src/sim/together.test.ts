import { describe, expect, it } from 'vitest';
import { MAX_MESSAGE } from '../../../shared/protocol';
import { createMirror, readInput, snapshot } from '../net/mirror';
import { type Cousin, type Game, type GuestInput, STILL, addCousin, answerExcuse, createGame, removeCousin, stepGame } from './game';
import { PLAYER_START, at } from './grid';

const DT = 1 / 60;
const party = (...names: string[]) => {
  const g = createGame(3, 'easy');
  g.me.name = 'Anu';
  g.objects = [];
  names.forEach((n) => addCousin(g, n, n));
  return g;
};
const from = (c: Cousin, more: Partial<GuestInput> = {}): GuestInput =>
  ({ ...STILL, pos: { ...c.pos }, facing: 0, moving: false, warp: c.warp, lamp: c.lamp, ...more });
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += DT) stepGame(g, STILL, DT); };
/** Puts Appachan, awake, right next to a cousin in his room. */
const corner = (g: Game, c: Cousin) => {
  c.pos = at(1, 4.5, 3.5);
  Object.assign(g.adults[0], { state: 'search', wake: 1, path: [], pos: at(1, 4, 3.5), facing: 0 });
};
const giveCake = (g: Game, c: Cousin) => { c.hasCake = true; g.tins.find((t) => t.hasCake)!.opened = true; };

describe('playing together', () => {
  it('follows a guest, but puts them back after an impossible move', () => {
    const g = party('Ben');
    const ben = g.cousins[1];
    const near = { x: PLAYER_START.x + 0.3, y: PLAYER_START.y };
    stepGame(g, STILL, DT, { Ben: from(ben, { pos: near, moving: true }) });
    expect(ben.pos).toEqual(near);
    expect(ben.loudness).toBeGreaterThan(0);
    stepGame(g, STILL, DT, { Ben: from(ben, { pos: at(1, 4.5, 3.5) }) });
    expect(ben.pos).toEqual(near);
    expect(ben.warp).toBe(1);
  });

  it('questions one cousin while the night goes on for the others', () => {
    const g = party('Ben');
    corner(g, g.cousins[1]);
    run(g, 0.1);
    expect(g.cousins[1].questioning).not.toBeNull();
    const before = g.time;
    run(g, 1);
    expect(g.time).toBeGreaterThan(before + 0.9);
    expect(g.me.questioning).toBeNull();
    answerExcuse(g, g.cousins[1], true);
    expect(g.cousins[1].pos).toEqual(PLAYER_START);
    expect(g.over).toBeNull();
  });

  it('sends a liar to bed, returns their cake, and is lost only when everyone is out', () => {
    const g = party('Ben');
    const ben = g.cousins[1];
    giveCake(g, ben);
    corner(g, ben);
    run(g, 0.1);
    answerExcuse(g, ben, false);
    expect(ben.out).toBe(true);
    expect(ben.hasCake).toBe(false);
    expect(g.tins.find((t) => t.hasCake)!.opened).toBe(false);
    expect(g.over).toBeNull();
    corner(g, g.me);
    run(g, 0.1);
    answerExcuse(g, g.me, false);
    expect(g.over?.win).toBe(false);
  });

  it('does not wait for ever for an answer', () => {
    const g = party('Ben');
    corner(g, g.cousins[1]);
    run(g, 0.1);
    g.cousins[1].questioning!.left = 0.01;
    run(g, 0.1);
    expect(g.cousins[1].out).toBe(true);
  });

  it('wins for everyone when any cousin brings the cake out', () => {
    const g = party('Ben', 'Cat');
    giveCake(g, g.cousins[2]);
    run(g, 0.05);
    expect(g.over).toMatchObject({ win: true });
    expect(g.over!.reason).toContain('Cat');
  });

  it('keeps the cake in the game when its carrier leaves', () => {
    const g = party('Ben');
    g.me.pos = at(0, 13.5, 15);
    const ben = g.cousins[1];
    ben.pos = at(0, 12.5, 15);
    giveCake(g, ben);
    removeCousin(g, 'Ben');
    expect(g.cousins).toHaveLength(1);
    expect(g.tins.find((t) => t.hasCake)!.opened).toBe(false);
  });
});

describe('the guest mirror', () => {
  const receive = (g: Game, tick = 1, night = 1) => JSON.parse(snapshot(g, 'easy', night, tick, g.cues.splice(0)));

  it('rebuilds the night from a small message', () => {
    const g = party('Ben', 'Cat', 'Dev');
    g.hasKey = true;
    giveCake(g, g.cousins[2]);
    corner(g, g.me);
    run(g, 0.1);
    const raw = snapshot(g, 'easy', 1, 1, g.cues);
    expect(raw.length).toBeLessThan(MAX_MESSAGE / 2);
    const m = createMirror('Ben').apply(JSON.parse(raw));
    expect(m.me.name).toBe('Ben');
    expect(m.me.pos).toEqual(PLAYER_START);
    expect(m.hasKey).toBe(true);
    expect(m.cousins.map((c) => [c.name, c.hasCake, !!c.questioning])).toEqual([['Anu', false, true], ['Ben', false, false], ['Cat', true, false], ['Dev', false, false]]);
    expect(m.tins.map((t) => t.spot.id)).toEqual(g.tins.map((t) => t.spot.id));
    expect(m.adults.map((a) => a.state)).toEqual(g.adults.map((a) => a.state));
  });

  it('leaves your own steps alone until the host moves you', () => {
    const g = party('Ben');
    const mirror = createMirror('Ben');
    const m = mirror.apply(receive(g));
    m.me.pos = { x: 20, y: 29 };
    mirror.apply(receive(g, 2));
    expect(m.me.pos).toEqual({ x: 20, y: 29 });
    g.cousins[1].warp++;
    mirror.apply(receive(g, 3));
    expect(m.me.pos).toEqual(PLAYER_START);
  });

  it('ignores late snapshots and earlier nights, but not their sounds', () => {
    const g = party('Ben');
    const mirror = createMirror('Ben');
    g.cues.push({ name: 'bark', pos: PLAYER_START });
    const old = receive(g, 1);
    g.time = 50;
    const m = mirror.apply(receive(g, 2));
    mirror.apply(old);
    expect(m.time).toBe(50);
    expect(m.cues.map((c) => c.name)).toContain('bark');
    const next = mirror.apply(receive(party('Ben'), 1, 2));
    expect(next).not.toBe(m);
    expect(mirror.apply(old)).toBe(next);
  });

  it('refuses nonsense from a guest', () => {
    const good = { seq: 1, pos: { x: 1, y: 1 }, facing: 0, voice: 9, aim: 0, warp: 0 };
    expect(readInput(good)?.voice).toBe(1);
    expect(readInput({ ...good, pos: { x: 'a', y: 1 } })).toBeNull();
    expect(readInput({ ...good, voice: null })).toBeNull();
    expect(readInput({})).toBeNull();
  });
});
