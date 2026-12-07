import { describe, expect, it } from 'vitest';
import { explain, formatProblem, ottoWrongLine } from './explain';
import {
  answerOf,
  clampMathLevel,
  crossesTenAdd,
  crossesTenSub,
  isValidProblem,
  makeRound,
  MAX_LEVEL,
  optionBounds,
  poolForLevel,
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

  it('clamps a junk level (top is now level 8, division: ENH-0038)', () => {
    expect(makeRound(Number.NaN, seededRng(1))[0]!.op).toBe('+');
    expect(makeRound(99, seededRng(1)).every((q) => q.op === ':')).toBe(true);
    expect(clampMathLevel(99)).toBe(MAX_LEVEL);
    expect(MAX_LEVEL).toBe(8);
  });
});

describe('makeRound: times tables and division (ENH-0038)', () => {
  it.each([6, 7, 8])(
    'level %i: 10 different valid questions, 4 unique whole options with the answer',
    (level) => {
      for (const round of rounds(level)) {
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(new Set(round.map(problemKey)).size).toBe(ROUND_LENGTH);
        for (const q of round) {
          expect(isValidProblem(q)).toBe(true);
          expect(q.blank).toBe('c');
          expect(q.options).toHaveLength(OPTION_COUNT);
          expect(new Set(q.options).size).toBe(OPTION_COUNT);
          expect(q.options).toContain(answerOf(q));
          const [lo, hi] = optionBounds(q);
          for (const o of q.options) expect(Number.isInteger(o) && o >= lo && o <= hi).toBe(true);
        }
      }
    },
  );

  it('level 6 is the 2, 5 and 10 tables; level 7 all tables 1-10', () => {
    for (const q of rounds(6).flat()) {
      expect(q.op).toBe('x');
      expect([2, 5, 10].includes(q.a) || [2, 5, 10].includes(q.b)).toBe(true);
    }
    const seen = new Set<string>();
    for (const q of rounds(7).flat()) {
      expect(q.op).toBe('x');
      expect(q.a >= 1 && q.a <= 10 && q.b >= 1 && q.b <= 10).toBe(true);
      seen.add(problemKey(q));
    }
    expect(seen.size).toBe(100); // every fact of the 10 x 10 table comes up
    expect(poolForLevel(7)).toHaveLength(100);
  });

  it('level 8 divides within the 10 x 10 table: never by 0, always a whole answer 1..10', () => {
    expect(poolForLevel(8)).toHaveLength(100);
    for (const q of rounds(8).flat()) {
      expect(q.op).toBe(':');
      expect(q.b).toBeGreaterThanOrEqual(1);
      expect(q.b).toBeLessThanOrEqual(10);
      expect(q.a % q.b).toBe(0);
      expect(Number.isInteger(answerOf(q))).toBe(true);
      expect(answerOf(q) >= 1 && answerOf(q) <= 10).toBe(true);
    }
  });

  it('isValidProblem refuses what the game never asks', () => {
    const v = (a: number, op: Problem['op'], b: number, blank: Problem['blank'] = 'c') =>
      isValidProblem({ a, op, b, blank });
    expect(v(7, 'x', 8)).toBe(true);
    expect(v(56, ':', 8)).toBe(true);
    expect(v(5, ':', 0)).toBe(false); // by 0
    expect(v(0, ':', 0)).toBe(false);
    expect(v(57, ':', 8)).toBe(false); // not whole
    expect(v(0, ':', 8)).toBe(false); // answer 0 is not in the table
    expect(v(100, ':', 5)).toBe(false); // answer 20 is beyond the table
    expect(v(11, 'x', 2)).toBe(false);
    expect(v(0, 'x', 5)).toBe(false);
    expect(v(7, 'x', 8, 'a')).toBe(false); // no missing-number times questions
    expect(v(56, ':', 8, 'b')).toBe(false);
    expect(v(15, '+', 9)).toBe(false); // slice 1 limits are unchanged
    expect(v(21, '-', 1)).toBe(false);
    expect(v(3, '-', 8)).toBe(false);
  });
});

describe('Otto after a wrong answer (BUG-0018)', () => {
  const p = (a: number, op: Problem['op'], b: number, blank: Problem['blank'] = 'c'): Problem => ({
    a,
    op,
    b,
    blank,
  });

  it('says "make ten" (line 2) only when the explanation makes ten', () => {
    for (let i = 0; i < 10; i++) {
      expect(ottoWrongLine(p(8, '+', 5), i)).toBe('2');
      expect(ottoWrongLine(p(13, '-', 5), i)).toBe('2');
      expect(ottoWrongLine(p(7, '+', 5, 'a'), i)).toBe('2'); // turned round: 12 - 5 makes ten
      for (const q of [p(5, '+', 3), p(9, '-', 5), p(7, 'x', 8), p(56, ':', 8)])
        expect(ottoWrongLine(q, i)).not.toBe('2');
    }
  });

  it('for every question any level asks', () => {
    for (let level = 1; level <= 8; level++) {
      for (const q of rounds(level, 30).flat()) {
        const makesTen = explain(q).some((s) => s.key.startsWith('makeTen'));
        expect(ottoWrongLine(q, 1) === '2').toBe(makesTen);
      }
    }
  });
});

describe('explain ("make ten")', () => {
  const p = (a: number, op: Problem['op'], b: number, blank: Problem['blank'] = 'c'): Problem => ({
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

  it('times: repeated addition, 4 × 3 = 3 + 3 + 3 + 3 = 12 (ENH-0038)', () => {
    expect(explain(p(4, 'x', 3))).toEqual([
      { key: 'timesAdd', eq: '4 × 3 = 3 + 3 + 3 + 3 = 12', params: { a: 4, b: 3, c: 12 } },
    ]);
    expect(explain(p(1, 'x', 7))).toEqual([{ key: 'timesOne', eq: '1 × 7 = 7', params: { b: 7 } }]);
    expect(formatProblem(p(7, 'x', 8))).toBe('7 × 8 = ?');
  });

  it('division: the table it undoes, 56 : 8 = 7 and 7 × 8 = 8 + ... = 56', () => {
    expect(formatProblem(p(56, ':', 8))).toBe('56 : 8 = ?');
    const steps = explain(p(56, ':', 8));
    expect(steps[0]).toEqual({ key: 'divide', eq: '56 : 8 = 7', params: { a: 56, b: 8, q: 7 } });
    expect(steps[1]).toMatchObject({
      key: 'timesAdd',
      eq: '7 × 8 = 8 + 8 + 8 + 8 + 8 + 8 + 8 = 56',
    });
  });

  it('every explanation ends in the right answer, for every question any level asks', () => {
    for (const level of [1, 2, 3, 4, 5, 6, 7, 8]) {
      for (const q of rounds(level, 50).flat()) {
        const steps = explain(q);
        expect(steps[0]!.eq.endsWith(`= ${answerOf(q)}`)).toBe(true);
      }
    }
  });
});
