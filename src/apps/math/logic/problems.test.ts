import { describe, expect, it } from 'vitest';
import { explain, formatProblem } from './explain';
import {
  answerOf,
  crossesTenAdd,
  crossesTenSub,
  isValidProblem,
  makeRound,
  OPTION_COUNT,
  problemKey,
  resultOf,
  ROUND_LENGTH,
  seededRng,
  type Problem,
} from './problems';

const rounds = (level: number, n = 300) => {
  const rng = seededRng(level * 7919);
  return Array.from({ length: n }, () => makeRound(level, rng));
};

describe('makeRound (ENH-0015)', () => {
  it.each([1, 2, 3, 4, 5])(
    'level %i: 10 different questions, 0..20, no negatives, 4 unique options with the answer',
    (level) => {
      for (const round of rounds(level)) {
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(new Set(round.map(problemKey)).size).toBe(ROUND_LENGTH);
        for (const q of round) {
          expect(isValidProblem(q)).toBe(true);
          expect(resultOf(q)).toBeGreaterThanOrEqual(0);
          expect(resultOf(q)).toBeLessThanOrEqual(20);
          expect(q.options).toHaveLength(OPTION_COUNT);
          expect(new Set(q.options).size).toBe(OPTION_COUNT);
          expect(q.options).toContain(answerOf(q));
          for (const o of q.options) expect(o >= 0 && o <= 20 && Number.isInteger(o)).toBe(true);
        }
      }
    },
  );

  it('each level asks its own kind of problem', () => {
    for (const q of rounds(1).flat()) expect(q.op === '+' && resultOf(q) <= 10).toBe(true);
    for (const q of rounds(2).flat()) expect(q.op === '-' && q.a <= 10).toBe(true);
    for (const q of rounds(3).flat()) expect(q.op === '+' && crossesTenAdd(q.a, q.b)).toBe(true);
    for (const q of rounds(4).flat()) expect(q.op === '-' && crossesTenSub(q.a, q.b)).toBe(true);
    for (const q of [...rounds(1), ...rounds(2), ...rounds(3), ...rounds(4)].flat())
      expect(q.blank).toBe('c');
  });

  it('level 5 mixes + and - and has missing numbers in every round', () => {
    for (const round of rounds(5)) {
      expect(round.filter((q) => q.blank !== 'c').length).toBeGreaterThanOrEqual(3);
      expect(new Set(round.map((q) => q.op)).size).toBe(2);
    }
  });

  it('clamps a junk level', () => {
    expect(makeRound(Number.NaN, seededRng(1))[0]!.op).toBe('+');
    expect(makeRound(99, seededRng(1)).some((q) => q.blank !== 'c')).toBe(true);
  });
});

describe('explain ("make ten")', () => {
  const p = (a: number, op: '+' | '-', b: number, blank: Problem['blank'] = 'c'): Problem => ({
    a,
    op,
    b,
    blank,
  });

  it('8 + 5 = 8 + 2 + 3 = 13', () => {
    expect(explain(p(8, '+', 5))).toEqual([
      {
        key: 'makeTenAdd',
        eq: '8 + 5 = 8 + 2 + 3 = 13',
        params: { a: 8, need: 2, rest: 3, c: 13 },
      },
    ]);
  });

  it('13 − 5 = 13 − 3 − 2 = 8', () => {
    expect(explain(p(13, '-', 5))[0]).toMatchObject({
      key: 'makeTenSub',
      eq: '13 − 5 = 13 − 3 − 2 = 8',
      params: { down: 3, rest: 2, c: 8 },
    });
  });

  it('within ten: count on from the bigger number, count back', () => {
    expect(explain(p(2, '+', 5))[0]).toMatchObject({
      key: 'countOn',
      params: { from: 5, steps: 2, seq: '6, 7' },
    });
    expect(explain(p(9, '-', 3))[0]).toMatchObject({
      key: 'countBack',
      params: { seq: '8, 7, 6', c: 6 },
    });
  });

  it('a missing number is turned round first, and the turned problem gives the answer', () => {
    const q = p(7, '+', 5, 'a'); // ? + 5 = 12
    expect(formatProblem(q)).toBe('? + 5 = 12');
    const steps = explain(q);
    expect(steps[0]).toMatchObject({ key: 'missingSub', eq: '12 − 5 = 7' });
    expect(steps[1]!.key).toBe('makeTenSub');
    expect(explain(p(13, '-', 5, 'a'))[0]).toMatchObject({ key: 'missingAdd', eq: '8 + 5 = 13' });
    expect(explain(p(13, '-', 5, 'b'))[0]!.eq).toBe('13 − 8 = 5');
    expect(explain(p(8, '+', 5, 'b'))[0]!.eq).toBe('13 − 8 = 5');
  });

  it('every explanation ends in the right answer, for every question any level asks', () => {
    for (const level of [1, 2, 3, 4, 5]) {
      for (const q of rounds(level, 50).flat()) {
        const steps = explain(q);
        expect(steps[0]!.eq.endsWith(`= ${answerOf(q)}`)).toBe(true);
      }
    }
  });
});
