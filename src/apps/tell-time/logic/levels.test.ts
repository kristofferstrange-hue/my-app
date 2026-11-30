import { describe, expect, it } from 'vitest';
import {
  GOOD_AT,
  HARD_AT_MOST,
  isPlausible,
  isRushed,
  MAX_LEVEL,
  MIN_PLAUSIBLE_MS,
  nextLevelState,
  ROUNDS_TO_CHANGE,
  RUSHED_MS,
  TRICKY_MAX,
  TRICKY_PER_ROUND,
  type LevelState,
} from './levels';
import { seededRng } from './questions';

const fresh = (level: number): LevelState => ({ level, goodRounds: 0, hardRounds: 0 });

/** Levels (and notes) after each score, from `start`. */
function run(start: LevelState, scores: number[]) {
  let s = start;
  return scores.map((score) => {
    const step = nextLevelState(s, score);
    s = step.state;
    return { level: s.level, note: step.note, change: step.change, state: s };
  });
}

describe('level constants (ENH-0032)', () => {
  it('are the agreed numbers', () => {
    expect({
      GOOD_AT,
      HARD_AT_MOST,
      ROUNDS_TO_CHANGE,
      MIN_PLAUSIBLE_MS,
      RUSHED_MS,
      TRICKY_MAX,
      TRICKY_PER_ROUND,
      MAX_LEVEL,
    }).toEqual({
      GOOD_AT: 9,
      HARD_AT_MOST: 5,
      ROUNDS_TO_CHANGE: 2,
      MIN_PLAUSIBLE_MS: 300,
      RUSHED_MS: 2000,
      TRICKY_MAX: 20,
      TRICKY_PER_ROUND: 3,
      MAX_LEVEL: 5,
    });
  });

  it('plausible from 300 ms, rushed under 2 s', () => {
    expect([0, 299, 300, 5000].map(isPlausible)).toEqual([false, false, true, true]);
    expect([0, 1999, 2000].map(isRushed)).toEqual([true, true, false]);
  });
});

describe('nextLevelState', () => {
  it('9 then 9 -> up one level', () => {
    expect(run(fresh(2), [9, 9]).map((r) => [r.level, r.note])).toEqual([
      [2, 'oneMore'],
      [3, 'up'],
    ]);
  });

  it('9, 8, 9 -> no level-up', () => {
    expect(run(fresh(2), [9, 8, 9]).map((r) => r.level)).toEqual([2, 2, 2]);
  });

  it('10 then 10 on level 5 -> stays 5 ("top")', () => {
    expect(run(fresh(5), [10, 10]).map((r) => [r.level, r.note, r.change])).toEqual([
      [5, 'top', null],
      [5, 'top', null],
    ]);
  });

  it('5, 5 -> down one level', () => {
    expect(run(fresh(3), [5, 5]).map((r) => [r.level, r.note, r.change])).toEqual([
      [3, 'stay', null],
      [2, 'down', 'down'],
    ]);
  });

  it('5, 7, 5 -> no drop', () => {
    expect(run(fresh(3), [5, 7, 5]).map((r) => r.level)).toEqual([3, 3, 3]);
  });

  it('level 1 with 0, 0 -> stays 1 with the encouraging note', () => {
    expect(run(fresh(1), [0, 0]).map((r) => [r.level, r.note])).toEqual([
      [1, 'stay'],
      [1, 'floor'],
    ]);
  });

  it('6-8 right is the right level: stays, both counters back to 0', () => {
    for (const score of [6, 7, 8]) {
      const step = nextLevelState({ level: 3, goodRounds: 1, hardRounds: 0 }, score);
      expect(step).toEqual({
        state: { level: 3, goodRounds: 0, hardRounds: 0 },
        change: null,
        note: 'stay',
      });
    }
  });

  it('a good round resets the hard count and the other way round', () => {
    expect(nextLevelState({ level: 3, goodRounds: 0, hardRounds: 1 }, 9).state).toEqual({
      level: 3,
      goodRounds: 1,
      hardRounds: 0,
    });
    expect(nextLevelState({ level: 3, goodRounds: 1, hardRounds: 0 }, 2).state).toEqual({
      level: 3,
      goodRounds: 0,
      hardRounds: 1,
    });
  });

  it('counters reset on every level change', () => {
    for (const r of run(fresh(1), [9, 9, 9, 9, 0, 0, 0, 0])) {
      if (r.change) expect(r.state).toMatchObject({ goodRounds: 0, hardRounds: 0 });
    }
  });

  it('clamps stored junk (level 9, counters 7 or -1) instead of failing', () => {
    expect(nextLevelState({ level: 9, goodRounds: 7, hardRounds: -1 }, 9).state.level).toBe(5);
    expect(nextLevelState({ level: Number.NaN, goodRounds: 0, hardRounds: 0 }, 0).state.level).toBe(
      1,
    );
  });

  it('property: levels stay 1..5, move at most one step, and only after 2 rounds in a row', () => {
    const rng = seededRng(2026);
    let s = fresh(1);
    let prevScore = -1;
    for (let i = 0; i < 5000; i++) {
      const score = Math.floor(rng() * 11);
      const step = nextLevelState(s, score);
      const diff = step.state.level - s.level;
      expect(Math.abs(diff)).toBeLessThanOrEqual(1);
      expect(step.state.level).toBeGreaterThanOrEqual(1);
      expect(step.state.level).toBeLessThanOrEqual(5);
      if (diff === 1) expect(score >= 9 && prevScore >= 9).toBe(true);
      if (diff === -1) expect(score <= 5 && prevScore <= 5).toBe(true);
      s = step.state;
      // A level change starts a new "in a row".
      prevScore = diff !== 0 ? -1 : score;
    }
  });

  it('guessing (2-3 right of 10) never levels up and drops back after two rounds', () => {
    expect(run(fresh(4), [3, 2, 3, 2]).map((r) => r.level)).toEqual([4, 3, 3, 2]);
  });
});
