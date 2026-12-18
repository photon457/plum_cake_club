import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { HIDE_SPOTS, KEY_SPOTS, PICKUPS, TIN_SPOTS, type Game, type Input, type Spot, choiceAt, createGame, scoreOf, stepGame } from './game';
import { PLAYER_START, findPath } from './grid';

const still: Input = { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 };
const press = (g: Game) => stepGame(g, { ...still, interact: true }, 1 / 60);
const run = (g: Game, seconds: number, input: Input = still) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepGame(g, input, 1 / 60);
};
/** The open floor position a player would stand on to use a spot. */
const beside = (spot: Spot) => {
  const path = findPath(PLAYER_START, spot.pos, CONFIG.player.radius);
  return { ...path[path.length - 1] };
};

describe('cake hunt', () => {
  it('can reach every spot', () => {
    for (const spot of [...HIDE_SPOTS, ...TIN_SPOTS, ...KEY_SPOTS]) {
      const p = beside(spot);
      expect(Math.hypot(p.x - spot.pos.x, p.y - spot.pos.y), spot.id).toBeLessThanOrEqual(CONFIG.interact.reach);
    }
  });

  it('places one cake in distinct tins, the same way for the same seed', () => {
    for (let seed = 0; seed < 50; seed++) {
      const g = createGame(seed);
      expect(new Set(g.tins.map((t) => t.spot.id)).size).toBe(CONFIG.interact.tins);
      expect(g.tins.filter((t) => t.hasCake)).toHaveLength(1);
    }
    expect(createGame(7).tins).toEqual(createGame(7).tins);
  });

  it('needs the key, then wins back at the gate', () => {
    const g = createGame(3);
    const tin = g.tins.find((t) => t.hasCake)!;
    g.player = beside(tin.spot);
    press(g);
    expect(g.hasCake).toBe(false);
    g.player = beside(g.key);
    press(g);
    expect(g.hasKey).toBe(true);
    g.player = beside(tin.spot);
    press(g);
    expect(g.hasCake).toBe(true);
    g.player = { x: PLAYER_START.x, y: PLAYER_START.y - 1 };
    run(g, 0.1);
    expect(g.over?.win).toBe(true);
  });

  it('always keeps the cake upstairs', () => {
    for (let seed = 0; seed < 60; seed++) expect(createGame(seed).tins.find((t) => t.hasCake)!.spot.upstairs).toBe(true);
  });

  it('is lost at dawn', () => {
    const g = createGame(1);
    g.time = CONFIG.round.seconds - 0.05;
    run(g, 0.2);
    expect(g.over?.win).toBe(false);
  });
});

describe('hiding', () => {
  const spot = HIDE_SPOTS.find((s) => s.id === 'table-hall')!;
  const setup = () => {
    const g = createGame(1);
    g.player = beside(spot);
    press(g);
    expect(g.hiding?.id).toBe(spot.id);
    // Appachan searching right beside the hiding place.
    Object.assign(g.adults[0], { state: 'search', wake: 1, pos: { x: g.player.x - 1, y: g.player.y }, path: [], facing: 0 });
    return g;
  };

  it('keeps a silent player safe even in front of him', () => {
    const g = setup();
    run(g, 3);
    expect(g.over).toBeNull();
    expect(g.holding).toBe(true);
  });

  it('gives away a player who makes a sound', () => {
    const g = setup();
    run(g, 0.5, { ...still, voice: 0.4 });
    expect(g.questioning).not.toBeNull();
  });

  it('does not save a player he watched get in', () => {
    const g = createGame(1);
    g.player = beside(spot);
    Object.assign(g.adults[0], { state: 'chase', wake: 1, pos: { x: g.player.x - 2, y: g.player.y }, facing: 0 });
    expect(choiceAt(g)?.label).toContain('hide');
    press(g);
    run(g, 3);
    expect(g.questioning).not.toBeNull();
  });
});

describe('helpful things', () => {
  it('can reach every pickup', () => {
    for (const p of PICKUPS) {
      const spot = beside({ id: p.id, name: p.name, pos: p.pos });
      expect(Math.hypot(spot.x - p.pos.x, spot.y - p.pos.y), p.id).toBeLessThanOrEqual(CONFIG.interact.reach);
    }
  });

  it('oil silences a creaky door', () => {
    const g = createGame(5);
    const door = g.objects.find((o) => o.kind === 'door')!;
    g.oil = 1;
    g.player = { ...door.pos };
    g.player.x += 0.4;
    press(g);
    expect(door.oiled).toBe(true);
    expect(g.oil).toBe(0);
    g.player = { x: door.pos.x - 3, y: door.pos.y };
    run(g, 0.05);
    g.clanks = [];
    g.player = { ...door.pos };
    run(g, 0.05);
    expect(g.clanks).toHaveLength(0);
  });

  it('a bone keeps Kuttan quiet through a loud noise', () => {
    const g = createGame(5);
    g.bone = 1;
    g.player = { x: g.dog.pos.x + 0.6, y: g.dog.pos.y };
    press(g);
    expect(g.dog.chewing).toBeGreaterThan(0);
    run(g, 5, { ...still, voice: 1 });
    expect(g.dog.barking).toBe(0);
  });

  it('snacks score extra but make a crunch', () => {
    const g = createGame(5);
    const jar = g.pickups.find((p) => p.kind === 'snack' && p.pos.x < 48)!;
    g.player = beside({ id: jar.id, name: jar.name, pos: jar.pos });
    press(g);
    expect(g.snacks).toBe(1);
    expect(g.clanks.length).toBeGreaterThan(0);
    g.over = { win: true, reason: '', stars: 1 };
    g.time = 0;
    expect(scoreOf(g)).toBe(1000 + 200 + 75 + CONFIG.round.seconds);
  });
});

describe('hiding with someone close', () => {
  const hideWithAdult = () => {
    const g = createGame(2);
    const spot = HIDE_SPOTS[1];
    g.player = beside(spot);
    press(g);
    const ammachi = g.adults[2]; // Uncle: Ammachi would stop to check the cake tin first
    ammachi.state = 'search';
    ammachi.pos = { x: spot.pos.x + 1.2, y: spot.pos.y };
    ammachi.path = [];
    return { g, ammachi };
  };

  it('a loud sound while holding your breath gives you away', () => {
    const { g } = hideWithAdult();
    run(g, 0.3, { ...still, voice: 0.6 });
    expect(g.questioning).not.toBeNull();
  });

  it('a steady soft snore sends the adult back to bed', () => {
    const { g, ammachi } = hideWithAdult();
    run(g, 2.2, { ...still, voice: 0.25 });
    expect(g.questioning).toBeNull();
    expect(ammachi.state).toBe('return');
  });
});
