import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { HIDE_SPOTS, KEY_SPOTS, TIN_SPOTS, type Game, type Input, type Spot, choiceAt, createGame, stepGame } from './game';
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
