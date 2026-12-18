import { describe, expect, it } from 'vitest';
import { judgeExcuse, writeDiary } from './excuse';
import { at } from './grid';
import { answerExcuse, createGame, stepGame } from './game';

const caughtGame = () => {
  const g = createGame(3, 'easy');
  g.me.hasCake = true;
  g.me.pos = at(1, 4.5, 3.5);
  g.objects = [];
  Object.assign(g.adults[0], { state: 'search', wake: 1, pos: at(1, 4, 3.5), facing: 0 });
  stepGame(g, { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 }, 1 / 60);
  return g;
};

describe('talking your way out', () => {
  it('pauses the game on the first catch', () => {
    const g = caughtGame();
    expect(g.me.questioning).not.toBeNull();
    expect(g.over).toBeNull();
  });

  it('sends a believed cousin to bed without the cake, without winning', () => {
    const g = caughtGame();
    answerExcuse(g, g.me, true);
    stepGame(g, { dx: 0, dy: 0, sneak: false, interact: false, voice: 0 }, 1 / 60);
    expect(g.over).toBeNull();
    expect(g.me.hasCake).toBe(false);
    expect(g.adults.every((a) => a.state === 'sleep')).toBe(true);
    expect(g.me.pos.y).toBeGreaterThan(25);
  });

  it('ends the night if not believed', () => {
    const g = caughtGame();
    answerExcuse(g, g.me, false);
    expect(g.over?.win).toBe(false);
  });

  it('judges excuses', () => {
    expect(judgeExcuse('I came for water', false).believed).toBe(true);
    expect(judgeExcuse('I came for water', true).believed).toBe(false);
    expect(judgeExcuse('', false).believed).toBe(false);
  });

  it('names the players in the diary', () => {
    const { diary } = writeDiary({ names: ['Anu'], result: 'win', score: 1, seconds: 60, events: [] });
    expect(diary).toContain('Anu');
  });
});
