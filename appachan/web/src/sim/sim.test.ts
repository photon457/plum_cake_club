import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { at, BEDS, DOG_MAT, FURNITURE, HOUSE_MAP, KUNJUMON_START, PLAYER_START, STAIRS, circleFits, climb, findPath, heightAt, inSight, isBlocked, levelOf, moveCircle, wallsBetween } from './grid';
import { heardAt } from './noise';
import { HIDE_SPOTS, KEY_SPOTS, TIN_SPOTS } from './spots';

const r = CONFIG.player.radius;

describe('the compound', () => {
  it('has rows of equal length', () => {
    expect(new Set(HOUSE_MAP.map((row) => row.length)).size).toBe(1);
  });

  it('starts the player outside the house, on open ground', () => {
    expect(circleFits(PLAYER_START, r)).toBe(true);
    expect(levelOf(PLAYER_START)).toBe(0);
  });

  it('has every bed, mat and start on open floor', () => {
    for (const bed of Object.values(BEDS)) expect(circleFits(bed.floor, CONFIG.adult.radius)).toBe(true);
    expect(circleFits(DOG_MAT, 0.3)).toBe(true);
    expect(circleFits(KUNJUMON_START, 0.3)).toBe(true);
    expect(FURNITURE.length).toBeGreaterThan(20);
  });

  it('keeps Appachan and Ammachi upstairs and the dog downstairs', () => {
    expect(levelOf(BEDS.appachan.floor)).toBe(1);
    expect(levelOf(BEDS.ammachi.floor)).toBe(1);
    expect(levelOf(DOG_MAT)).toBe(0);
  });

  it('lets a path run from the gate to every spot and bed, up the stairs', () => {
    for (const spot of [...HIDE_SPOTS, ...TIN_SPOTS, ...KEY_SPOTS]) {
      const path = findPath(PLAYER_START, spot.pos, r);
      expect(path.length, spot.id).toBeGreaterThan(0);
    }
    for (const bed of Object.values(BEDS)) expect(findPath(PLAYER_START, bed.floor, r).length).toBeGreaterThan(0);
  });
});

describe('the stairs', () => {
  const y = STAIRS.y + 0.5;
  it('rise gradually, then carry you to the first floor', () => {
    expect(heightAt({ x: STAIRS.x + 0.5, y })).toBeLessThan(heightAt({ x: STAIRS.x + 4.5, y }));
    let p = { x: STAIRS.x + 0.5, y };
    for (let i = 0; i < 80; i++) p = moveCircle(p, 0.1, 0, r);
    expect(levelOf(p)).toBe(1);
    for (let i = 0; i < 80 && levelOf(p) === 1; i++) p = moveCircle(p, -0.1, 0, r);
    expect(levelOf(p)).toBe(0);
  });

  it('does not bounce between floors', () => {
    const up = climb({ x: STAIRS.x + STAIRS.length - 0.3, y });
    expect(levelOf(up)).toBe(1);
    expect(climb(up)).toEqual(up);
  });
});

describe('sound', () => {
  const near = { x: 21.5, y: 15.5 };
  it('is muffled by walls and by a floor', () => {
    const loud = { pos: at(0, 17.5, 9.5), loudness: 1 };
    const sameRoom = heardAt(loud, at(0, 15.5, 9.5));
    expect(heardAt(loud, at(0, 21.5, 9.5))).toBeLessThan(sameRoom); // through a wall
    const above = heardAt({ pos: near, loudness: 1 }, { x: near.x + 48, y: near.y });
    expect(above).toBeGreaterThan(0);
    expect(above).toBeLessThan(heardAt({ pos: near, loudness: 1 }, { x: near.x, y: near.y }));
  });
  it('counts walls', () => {
    expect(wallsBetween(at(0, 17.5, 9.5), at(0, 21.5, 9.5))).toBeGreaterThanOrEqual(1);
    expect(isBlocked(0.5, 0.5)).toBe(true);
  });
});

describe('eyes', () => {
  const sees = (from: Vec2, p: Vec2, facing = 0) => inSight(from, facing, p, CONFIG.adult.sightRange, CONFIG.adult.sightHalfAngle);
  it('see over a table but not through a cupboard or a wall', () => {
    expect(sees(at(0, 5.5, 11), at(0, 8.5, 11))).toBe(true);
    expect(sees(at(1, 5.5, 15.5), at(1, 7.5, 15.5))).toBe(false);
    expect(sees(at(0, 17.5, 9.5), at(0, 21.5, 9.5))).toBe(false);
  });
  it('see only what is in front of them, near enough and on the same floor', () => {
    expect(sees(at(0, 9, 11.5), at(0, 11, 11.5))).toBe(true);
    expect(sees(at(0, 9, 11.5), at(0, 11, 11.5), Math.PI)).toBe(false);
    expect(sees(at(0, 8.5, 11.5), at(0, 13.8, 11.5))).toBe(false);
    expect(sees(at(0, 9, 11.5), at(1, 11, 11.5))).toBe(false);
  });
});
