import { describe, expect, it } from 'vitest';
import { MIN_PLAUSIBLE_MS } from './levels';
import {
  countsAsRight,
  currentRun,
  MAX_ROUND_XP,
  MAX_STARS,
  scoreRound,
  starsFor,
  STREAK_BONUS,
  STREAK_FROM,
  XP_PER_CORRECT,
  type ScoredAnswer,
} from './scoring';

/** 'R' right, 'W' wrong, 'F' right but faster than MIN_PLAUSIBLE_MS. */
function answers(pattern: string): ScoredAnswer[] {
  return [...pattern].map((c, i) => {
    const h = (i % 12) + 1;
    const m = Math.floor(i / 12);
    const chosen = c === 'W' ? { h: (h % 12) + 1, m } : { h, m };
    return { h, m, chosen, ms: c === 'F' ? MIN_PLAUSIBLE_MS - 1 : 2500 };
  });
}

describe('scoring constants (ENH-0012)', () => {
  it('match the acceptance criteria', () => {
    expect(XP_PER_CORRECT).toBe(10);
    expect(STREAK_FROM).toBe(3);
    expect(STREAK_BONUS).toBe(2);
    expect(MAX_ROUND_XP).toBe(150);
    expect(MAX_STARS).toBe(3);
  });
});

describe('scoreRound', () => {
  it('a perfect round is 100 + 16 = 116 XP, 3 stars', () => {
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

  it('gives +2 from the 3rd right in a row; a wrong answer resets the run', () => {
    // Runs of 2, 3 and 3: bonus only for the two 3rd answers.
    expect(scoreRound(answers('RRWRRRWRRR'))).toMatchObject({ base: 80, bonus: 4, xp: 84 });
    // Alternating: never 3 in a row.
    expect(scoreRound(answers('RWRWRWRWRW'))).toMatchObject({ base: 50, bonus: 0, bestRun: 1 });
    // 9 in a row after a wrong start: 7 bonus answers.
    expect(scoreRound(answers('WRRRRRRRRR'))).toMatchObject({ xp: 104, bonus: 14, bestRun: 9 });
  });

  it('an answer under 300 ms earns 0 XP, breaks the run and does not count for stars', () => {
    const s = scoreRound(answers('RRRRFRRRRR'));
    // Runs of 4 and 5: bonus 2 + 3 answers.
    expect(s).toMatchObject({ correct: 10, counted: 9, base: 90, bonus: 10, xp: 100 });
    expect(s.stars).toBe(2);
    expect(scoreRound(answers('FFFFFFFFFF'))).toMatchObject({
      correct: 10,
      counted: 0,
      xp: 0,
      stars: 0,
    });
    // Exactly 300 ms counts.
    const a = answers('R')[0]!;
    expect(countsAsRight({ ...a, ms: MIN_PLAUSIBLE_MS })).toBe(true);
    expect(countsAsRight({ ...a, ms: MIN_PLAUSIBLE_MS - 1 })).toBe(false);
  });

  it('caps the XP at 150 as a guard', () => {
    // Longer than a real round (the schema allows 10): 200 + 36 would be 236.
    const s = scoreRound(answers('R'.repeat(20)));
    expect(s.base + s.bonus).toBe(236);
    expect(s.xp).toBe(MAX_ROUND_XP);
  });

  it('never returns a level (levels are ENH-0032, logic/levels.ts)', () => {
    expect(Object.keys(scoreRound(answers('RRRRRRRRRR')))).not.toContain('level');
  });

  it('an empty round scores nothing', () => {
    expect(scoreRound([])).toEqual({
      correct: 0,
      counted: 0,
      base: 0,
      bonus: 0,
      xp: 0,
      stars: 0,
      bestRun: 0,
    });
  });
});

describe('starsFor', () => {
  it.each([
    [0, 0],
    [4, 0],
    [5, 1],
    [7, 1],
    [8, 2],
    [9, 2],
    [10, 3],
  ])('%i right -> %i stars', (right, stars) => {
    expect(starsFor(right)).toBe(stars);
  });
});

describe('currentRun (the streak counter while playing)', () => {
  it('counts right answers at the end, reset by a wrong or too-fast answer', () => {
    expect(currentRun([])).toBe(0);
    expect(currentRun(answers('RR'))).toBe(2);
    expect(currentRun(answers('RRR'))).toBe(3);
    expect(currentRun(answers('RRRW'))).toBe(0);
    expect(currentRun(answers('RRRWRRRR'))).toBe(4);
    expect(currentRun(answers('RRRF'))).toBe(0);
  });
});
