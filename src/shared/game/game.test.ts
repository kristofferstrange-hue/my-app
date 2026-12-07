import { describe, expect, it } from 'vitest';
import { clampLevel, MIN_PLAUSIBLE_MS, nextGoal, nextLevelState } from './levels';
import { currentRun, scoreRound, starsFor, type GameAnswer } from './scoring';

/** 'R' right, 'W' wrong, 'F' right but faster than MIN_PLAUSIBLE_MS. */
const answers = (pattern: string): GameAnswer[] =>
  [...pattern].map((c) => ({ right: c !== 'W', ms: c === 'F' ? MIN_PLAUSIBLE_MS - 1 : 2500 }));

describe('shared game scoring over {right, ms} (ENH-0015)', () => {
  it('a perfect round is 116 XP and 3 stars', () => {
    expect(scoreRound(answers('RRRRRRRRRR'))).toEqual({
      correct: 10,
      counted: 10,
      base: 100,
      bonus: 16,
      xp: 116,
      stars: 3,
      bestRun: 10,
    });
  });

  it('too fast earns nothing and breaks the run; wrong resets the run', () => {
    expect(scoreRound(answers('RRRRFRRRRR'))).toMatchObject({ correct: 10, counted: 9, xp: 100 });
    expect(scoreRound(answers('RRWRRRWRRR'))).toMatchObject({ xp: 84, stars: 2 });
    expect(currentRun(answers('RRRF'))).toBe(0);
    expect(currentRun(answers('WRRR'))).toBe(3);
    expect([4, 5, 8, 10].map(starsFor)).toEqual([0, 1, 2, 3]);
  });
});

describe('shared level rules (ENH-0015)', () => {
  it('two good rounds level up, two hard rounds level down, with a custom top', () => {
    const s = { level: 2, goodRounds: 1, hardRounds: 0 };
    expect(nextLevelState(s, 9).state.level).toBe(3);
    expect(nextLevelState({ ...s, level: 3 }, 9, 3).note).toBe('top');
    expect(nextLevelState({ level: 2, goodRounds: 0, hardRounds: 1 }, 5).change).toBe('down');
    expect(clampLevel(9, 3)).toBe(3);
    expect(nextGoal(3, 0, 3)).toEqual({ kind: 'top' });
    expect(nextGoal(1, 1)).toEqual({ kind: 'oneMore', level: 2, good: 9 });
  });
});
