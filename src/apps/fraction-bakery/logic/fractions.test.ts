import { describe, expect, it } from 'vitest';
import {
  answerOf,
  choiceKey,
  compareFractions,
  compareTypeOf,
  DENOMS,
  EQUIV_BASES,
  equivOptions,
  gcd,
  hundredOptions,
  HUNDRED_DENOMS,
  HUNDREDTHS,
  hundredthsOf,
  isRightChoice,
  isSwapped,
  isValidChoice,
  isValidQuestion,
  makeRound,
  MAX_LEVEL,
  nameOptions,
  OPTION_COUNT,
  PERCENT_BASES,
  pickOptions,
  questionKey,
  ROUND_LENGTH,
  roundKey,
  sameValue,
  seededRng,
  SIMPLIFIABLE,
  simplest,
  simplifyOptions,
  slipOf,
  SMALL_DENOMS,
  type AskedQuestion,
  type Fraction,
  type Question,
} from './fractions';

const SEEDS = Array.from({ length: 300 }, (_, i) => 1_000 + i * 7919);

describe('compareFractions: whole numbers only (cross-multiplication)', () => {
  it('compares every pair of drawable fractions like exact maths does', () => {
    const all: Fraction[] = DENOMS.flatMap((d) =>
      Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d })),
    );
    for (const a of all)
      for (const b of all) {
        const want = a.n * b.d - b.n * a.d;
        expect(compareFractions(a, b)).toBe(want > 0 ? 'gt' : want < 0 ? 'lt' : 'eq');
      }
    expect(compareFractions({ n: 1, d: 3 }, { n: 1, d: 4 })).toBe('gt');
    expect(compareFractions({ n: 2, d: 4 }, { n: 3, d: 6 })).toBe('eq');
    expect(compareFractions({ n: 3, d: 8 }, { n: 5, d: 8 })).toBe('lt');
  });

  it('"name it" needs the exact n/d: 2/4 is right, 1/2 is not', () => {
    const q: Question = { kind: 'name', shape: 'pizza', n: 2, d: 4 };
    expect(isRightChoice(q, { n: 2, d: 4 })).toBe(true);
    expect(isRightChoice(q, { n: 1, d: 2 })).toBe(false);
    expect(isRightChoice(q, 'eq')).toBe(false);
  });

  it('half and compare answers', () => {
    expect(answerOf({ kind: 'half', shape: 'bar', n: 5, d: 8 })).toBe('gt');
    expect(answerOf({ kind: 'half', shape: 'bar', n: 2, d: 5 })).toBe('lt');
    expect(answerOf({ kind: 'half', shape: 'pizza', n: 3, d: 6 })).toBe('eq');
    expect(answerOf({ kind: 'compare', shape: 'bar', n: 1, d: 8, n2: 1, d2: 4 })).toBe('lt');
    expect(answerOf({ kind: 'compare', shape: 'bar', n: 2, d: 4, n2: 3, d2: 6 })).toBe('eq');
  });
});

describe('isValidQuestion / isValidChoice (what the server accepts)', () => {
  it('accepts questions the game asks', () => {
    expect(isValidQuestion({ kind: 'name', shape: 'pizza', n: 3, d: 8 })).toBe(true);
    expect(isValidQuestion({ kind: 'pick', shape: 'bar', n: 11, d: 12 })).toBe(true);
    expect(isValidQuestion({ kind: 'compare', shape: 'bar', n: 3, d: 8, n2: 5, d2: 8 })).toBe(true);
  });

  it('refuses cuts, counts, shapes and pairs the game never asks', () => {
    const bad: Question[] = [
      { kind: 'name', shape: 'pizza', n: 3, d: 7 }, // 7 slices
      { kind: 'name', shape: 'pizza', n: 0, d: 8 }, // nothing coloured
      { kind: 'name', shape: 'pizza', n: 8, d: 8 }, // all coloured
      { kind: 'name', shape: 'cake' as never, n: 1, d: 2 },
      { kind: 'name', shape: 'bar', n: 1, d: 2, n2: 1, d2: 3 }, // stray second fraction
      { kind: 'compare', shape: 'pizza', n: 1, d: 8, n2: 1, d2: 4 }, // compare is drawn as bars
      { kind: 'compare', shape: 'bar', n: 3, d: 8, n2: 3, d2: 8 }, // the same fraction
      { kind: 'compare', shape: 'bar', n: 2, d: 3, n2: 3, d2: 4 }, // no shared number
      { kind: 'compare', shape: 'bar', n: 1, d: 8 }, // no second fraction
      { kind: 'cube' as never, shape: 'bar', n: 1, d: 2 },
    ];
    for (const q of bad) expect(isValidQuestion(q), JSON.stringify(q)).toBe(false);
  });

  it('a choice must fit the kind', () => {
    const name: Question = { kind: 'name', shape: 'pizza', n: 3, d: 8 };
    const pick: Question = { ...name, kind: 'pick' };
    const half: Question = { ...name, kind: 'half' };
    expect(isValidChoice(name, { n: 8, d: 3 })).toBe(true);
    expect(isValidChoice(name, { n: 13, d: 3 })).toBe(false);
    expect(isValidChoice(name, { n: 3, d: 0 })).toBe(false);
    expect(isValidChoice(name, 'gt')).toBe(false);
    expect(isValidChoice(pick, { n: 8, d: 3 })).toBe(false); // cannot be drawn
    expect(isValidChoice(pick, { n: 3, d: 4 })).toBe(true);
    expect(isValidChoice(half, 'eq')).toBe(true);
    expect(isValidChoice(half, { n: 1, d: 2 })).toBe(false);
    expect(isValidChoice(half, 'bigger')).toBe(false);
  });

  it('compare types: same bottom, same top, unit trap, both half', () => {
    const c = (n: number, d: number, n2: number, d2: number) =>
      compareTypeOf({ kind: 'compare', shape: 'bar', n, d, n2, d2 });
    expect(c(3, 8, 5, 8)).toBe('sameD');
    expect(c(2, 5, 2, 3)).toBe('sameN');
    expect(c(1, 8, 1, 4)).toBe('unit');
    expect(c(2, 4, 3, 6)).toBe('halves');
    expect(c(2, 3, 3, 4)).toBeNull();
  });
});

describe('options (distractors)', () => {
  it('name: 4 different fractions, one right, the swapped one always there, none the same size', () => {
    for (const d of DENOMS)
      for (let n = 1; n < d; n++)
        for (const seed of SEEDS.slice(0, 5)) {
          const f = { n, d };
          const options = nameOptions(f, seededRng(seed));
          expect(options).toHaveLength(OPTION_COUNT);
          expect(new Set(options.map(choiceKey)).size).toBe(OPTION_COUNT);
          expect(options.filter((o) => o.n === n && o.d === d)).toHaveLength(1);
          expect(options).toContainEqual({ n: d, d: n });
          for (const [i, a] of options.entries())
            for (const b of options.slice(i + 1)) expect(sameValue(a, b)).toBe(false);
          const q: Question = { kind: 'name', shape: 'pizza', ...f };
          for (const o of options) expect(isValidChoice(q, o)).toBe(true);
        }
  });

  it('pick: 4 different drawable pictures with cuts of the level, one right, none the same size', () => {
    for (const denoms of [SMALL_DENOMS, DENOMS])
      for (const d of denoms)
        for (let n = 1; n < d; n++) {
          const options = pickOptions({ n, d }, denoms, seededRng(n * 100 + d));
          expect(options).toHaveLength(OPTION_COUNT);
          expect(options.filter((o) => o.n === n && o.d === d)).toHaveLength(1);
          for (const o of options) {
            expect((denoms as readonly number[]).includes(o.d)).toBe(true);
            expect(isValidChoice({ kind: 'pick', shape: 'bar', n, d }, o)).toBe(true);
          }
          for (const [i, a] of options.entries())
            for (const b of options.slice(i + 1)) expect(sameValue(a, b)).toBe(false);
        }
  });

  it('the swapped pick is recognised (8/3 for 3/8), only on name questions', () => {
    const q: Question = { kind: 'name', shape: 'pizza', n: 3, d: 8 };
    expect(isSwapped(q, { n: 8, d: 3 })).toBe(true);
    expect(isSwapped(q, { n: 5, d: 8 })).toBe(false);
    expect(isSwapped({ ...q, kind: 'half' }, 'gt')).toBe(false);
  });
});

describe('makeRound (property test over many seeds)', () => {
  const kinds = (round: AskedQuestion[]) => round.map((q) => `${q.kind}:${q.shape}`);

  // Plain checks and one `expect` per level: making a round takes about 0.03 ms, but an `expect`
  // per option of 21 000 questions took seconds (TASK-0068).
  const problemsIn = (round: AskedQuestion[]): string[] => {
    const problems: string[] = [];
    if (round.length !== ROUND_LENGTH) problems.push(`${round.length} questions`);
    if (new Set(round.map(questionKey)).size !== ROUND_LENGTH) problems.push('a question twice');
    for (const q of round) {
      const bad = (what: string) => problems.push(`${what}: ${JSON.stringify(q)}`);
      const want = q.kind === 'half' || q.kind === 'compare' ? 3 : OPTION_COUNT;
      if (!isValidQuestion(q)) bad('not a valid question');
      if (q.options.length !== want) bad(`not ${want} options`);
      if (new Set(q.options.map(choiceKey)).size !== want) bad(`not ${want} different options`);
      if (q.options.filter((o) => isRightChoice(q, o)).length !== 1) bad('not one right option');
      if (!q.options.every((o) => isValidChoice(q, o))) bad('an option that is not valid');
    }
    return problems;
  };

  for (let level = 1; level <= MAX_LEVEL; level++) {
    it(`level ${level}: 10 different valid questions, options with exactly one right`, () => {
      const problems = SEEDS.flatMap((seed) =>
        problemsIn(makeRound(level, seededRng(seed))).map((p) => `seed ${seed}: ${p}`),
      );
      expect(problems).toEqual([]);
    });
  }

  it('level 1: name and pick with pizzas and bars cut in 2 to 6', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const round = makeRound(1, seededRng(seed));
      expect(new Set(kinds(round))).toEqual(
        new Set(['name:pizza', 'name:bar', 'pick:pizza', 'pick:bar']),
      );
      for (const q of round) expect(q.d).toBeLessThanOrEqual(6);
    }
  });

  it('level 2: finer cuts up to 12 and "more or less than half" with both shapes', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const round = makeRound(2, seededRng(seed));
      expect(new Set(kinds(round))).toEqual(
        new Set(['name:pizza', 'name:bar', 'pick:pizza', 'pick:bar', 'half:pizza', 'half:bar']),
      );
      expect(Math.max(...round.map((q) => q.d))).toBeGreaterThan(6);
    }
  });

  it('level 3: compare with same bottom, same top, the unit trap and "they are the same"', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const round = makeRound(3, seededRng(seed));
      const types = round.map(compareTypeOf);
      expect(types.filter((t) => t === 'sameD')).toHaveLength(3);
      expect(types.filter((t) => t === 'sameN')).toHaveLength(3);
      expect(types.filter((t) => t === 'unit')).toHaveLength(3);
      expect(types.filter((t) => t === 'halves')).toHaveLength(1);
      const answers = new Set(round.map((q) => answerOf(q)));
      expect(answers.has('eq')).toBe(true);
      // A pair and its mirror (5/8 vs 3/8) are never both in a round.
      const pairs = round.map((q) => [`${q.n}/${q.d}`, `${q.n2}/${q.d2}`].sort().join());
      expect(new Set(pairs).size).toBe(ROUND_LENGTH);
    }
  });

  it('the same seed gives the same round; a stored level above 7 plays level 7', () => {
    expect(MAX_LEVEL).toBe(7);
    expect(makeRound(2, seededRng(5))).toEqual(makeRound(2, seededRng(5)));
    expect(makeRound(9, seededRng(5))).toEqual(makeRound(7, seededRng(5)));
  });

  it('level 4 (ENH-0048): equal fractions, 4 "?/8", 3 "3/?", 3 pictures, both shapes, no pair twice', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const round = makeRound(4, seededRng(seed));
      expect(round.every((q) => q.kind === 'equiv')).toBe(true);
      expect(round.filter((q) => q.blank === 'n')).toHaveLength(4);
      expect(round.filter((q) => q.blank === 'd')).toHaveLength(3);
      expect(round.filter((q) => q.blank === 'pic')).toHaveLength(3);
      expect(new Set(round.map((q) => q.shape))).toEqual(new Set(['pizza', 'bar']));
      expect(new Set(round.map(roundKey)).size).toBe(ROUND_LENGTH);
    }
  });

  it('level 5 (ENH-0048): 7 simplest form and one of each equal-fraction question', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const round = makeRound(5, seededRng(seed));
      expect(round.filter((q) => q.kind === 'simplify')).toHaveLength(7);
      expect(
        round
          .filter((q) => q.kind === 'equiv')
          .map((q) => q.blank)
          .sort(),
      ).toEqual(['d', 'n', 'pic']);
      expect(new Set(round.map(roundKey)).size).toBe(ROUND_LENGTH);
    }
  });
});

describe('equal fractions and simplest form (ENH-0048)', () => {
  const eq = (n: number, d: number, k: number, blank: 'n' | 'd' | 'pic'): Question => ({
    kind: 'equiv',
    shape: 'pizza',
    n,
    d,
    k,
    blank,
  });
  const simp = (n: number, d: number): Question => ({ kind: 'simplify', shape: 'bar', n, d });

  it('gcd and simplest form use whole numbers', () => {
    expect(gcd(6, 8)).toBe(2);
    expect(gcd(12, 16)).toBe(4);
    expect(gcd(3, 4)).toBe(1);
    expect(simplest({ n: 9, d: 12 })).toEqual({ n: 3, d: 4 });
  });

  it('"2/4 = ?/8" is 4/8, "3/? = 9/12" is 3/4, the picture for 2/3 (k 2) is 4/6', () => {
    expect(answerOf(eq(2, 4, 2, 'n'))).toEqual({ n: 4, d: 8 });
    expect(isRightChoice(eq(2, 4, 2, 'n'), { n: 4, d: 8 })).toBe(true);
    expect(isRightChoice(eq(2, 4, 2, 'n'), { n: 6, d: 8 })).toBe(false);
    expect(answerOf(eq(3, 4, 3, 'd'))).toEqual({ n: 3, d: 4 });
    expect(isRightChoice(eq(3, 4, 3, 'd'), { n: 3, d: 6 })).toBe(false);
    expect(isRightChoice(eq(2, 3, 2, 'pic'), { n: 4, d: 6 })).toBe(true);
    expect(isRightChoice(eq(2, 3, 2, 'pic'), { n: 2, d: 6 })).toBe(false);
  });

  it('simplest form: only the fully simplified fraction is right (6/8 -> 3/4, not 12/16)', () => {
    expect(answerOf(simp(6, 8))).toEqual({ n: 3, d: 4 });
    expect(isRightChoice(simp(6, 8), { n: 3, d: 4 })).toBe(true);
    expect(isRightChoice(simp(6, 8), { n: 12, d: 16 })).toBe(false);
    expect(isRightChoice(simp(6, 8), { n: 6, d: 8 })).toBe(false);
    expect(isRightChoice(simp(6, 8), { n: 3, d: 8 })).toBe(false);
    expect(isRightChoice(simp(8, 12), { n: 4, d: 6 })).toBe(false);
    expect(isRightChoice(simp(8, 12), { n: 2, d: 3 })).toBe(true);
    expect(isRightChoice(simp(6, 8), 'eq')).toBe(false);
  });

  it('accepts only questions the game can ask', () => {
    expect(isValidQuestion(eq(2, 4, 2, 'n'))).toBe(true);
    expect(isValidQuestion(eq(5, 6, 2, 'd'))).toBe(true);
    expect(isValidQuestion(simp(9, 12))).toBe(true);
    const bad: Question[] = [
      eq(5, 6, 3, 'n'), // 15/18: not a cut we draw
      eq(1, 2, 5, 'n'), // factor 5
      eq(1, 2, 1, 'n'), // factor 1
      { ...eq(1, 2, 2, 'n'), blank: 'x' as never },
      { kind: 'equiv', shape: 'bar', n: 1, d: 2, blank: 'n' }, // no k
      { kind: 'equiv', shape: 'bar', n: 1, d: 2, k: 2 }, // no blank
      { ...eq(1, 2, 2, 'n'), n2: 2, d2: 4 },
      eq(3, 7, 2, 'n'), // 7 slices
      simp(3, 4), // already simplest
      { ...simp(6, 8), k: 2 },
      { kind: 'name', shape: 'bar', n: 1, d: 2, k: 2 },
      { kind: 'name', shape: 'bar', n: 1, d: 2, blank: 'n' },
    ];
    for (const q of bad) expect(isValidQuestion(q), JSON.stringify(q)).toBe(false);
  });

  it('a choice must complete the hidden side (only the hidden number may change)', () => {
    expect(isValidChoice(eq(2, 4, 2, 'n'), { n: 6, d: 8 })).toBe(true);
    expect(isValidChoice(eq(2, 4, 2, 'n'), { n: 4, d: 4 })).toBe(false);
    expect(isValidChoice(eq(3, 4, 3, 'd'), { n: 3, d: 6 })).toBe(true);
    expect(isValidChoice(eq(3, 4, 3, 'd'), { n: 9, d: 4 })).toBe(false);
    expect(isValidChoice(eq(3, 4, 3, 'd'), { n: 3, d: 49 })).toBe(false);
    expect(isValidChoice(eq(2, 3, 2, 'pic'), { n: 4, d: 6 })).toBe(true);
    expect(isValidChoice(eq(2, 3, 2, 'pic'), { n: 4, d: 7 })).toBe(false);
    expect(isValidChoice(eq(2, 3, 2, 'pic'), 'eq')).toBe(false);
    expect(isValidChoice(simp(6, 8), { n: 12, d: 16 })).toBe(true);
    expect(isValidChoice(simp(6, 8), { n: 0, d: 16 })).toBe(false);
  });

  it('roundKey: the forms of one pair are one question; a compare and its mirror too', () => {
    expect(roundKey(eq(2, 4, 2, 'n'))).toBe(roundKey({ ...eq(2, 4, 2, 'd'), shape: 'bar' }));
    expect(roundKey(eq(2, 4, 2, 'n'))).toBe(roundKey(eq(2, 4, 2, 'pic')));
    expect(roundKey(eq(2, 4, 2, 'n'))).not.toBe(roundKey(eq(1, 2, 2, 'n')));
    expect(roundKey(simp(6, 8))).toBe(roundKey({ ...simp(6, 8), shape: 'pizza' }));
    expect(roundKey({ kind: 'compare', shape: 'bar', n: 3, d: 8, n2: 5, d2: 8 })).toBe(
      roundKey({ kind: 'compare', shape: 'bar', n: 5, d: 8, n2: 3, d2: 8 }),
    );
  });

  it('equiv options: 4 different, one right, the traps, all valid, for every pair and blank', () => {
    expect(EQUIV_BASES).toHaveLength(22);
    for (const b of EQUIV_BASES)
      for (const blank of ['n', 'd', 'pic'] as const)
        for (const seed of SEEDS.slice(0, 5)) {
          const q = eq(b.n, b.d, b.k, blank);
          expect(isValidQuestion(q)).toBe(true);
          const options = equivOptions(q, seededRng(seed));
          expect(options).toHaveLength(OPTION_COUNT);
          expect(new Set(options.map(choiceKey)).size).toBe(OPTION_COUNT);
          expect(options.filter((o) => isRightChoice(q, o))).toHaveLength(1);
          for (const o of options) expect(isValidChoice(q, o), JSON.stringify(o)).toBe(true);
          if (blank === 'n') {
            // "Added the same to the top" and "kept the top".
            expect(options).toContainEqual({ n: b.n + b.d * (b.k - 1), d: b.d * b.k });
            expect(options).toContainEqual({ n: b.n, d: b.d * b.k });
          }
          if (blank === 'd') expect(options).toContainEqual({ n: b.n, d: b.d * b.k });
          if (blank === 'pic') {
            for (const [i, a] of options.entries())
              for (const c of options.slice(i + 1)) expect(sameValue(a, c)).toBe(false);
          }
        }
  });

  it('simplify options: the simplest, a not-simplest equal one, top only, bottom only', () => {
    expect(SIMPLIFIABLE).toHaveLength(19);
    for (const f of SIMPLIFIABLE) {
      const q = simp(f.n, f.d);
      expect(isValidQuestion(q)).toBe(true);
      const g = gcd(f.n, f.d);
      const options = simplifyOptions(f, seededRng(f.n * 100 + f.d));
      expect(options).toHaveLength(OPTION_COUNT);
      expect(new Set(options.map(choiceKey)).size).toBe(OPTION_COUNT);
      expect(options.filter((o) => isRightChoice(q, o))).toEqual([simplest(f)]);
      expect(options.filter((o) => sameValue(o, f) && gcd(o.n, o.d) > 1)).toHaveLength(1);
      expect(options).toContainEqual({ n: f.n / g, d: f.d });
      expect(options).toContainEqual({ n: f.n, d: f.d / g });
      for (const o of options) expect(isValidChoice(q, o)).toBe(true);
    }
    expect(simplifyOptions({ n: 6, d: 8 }, seededRng(1))).toContainEqual({ n: 12, d: 16 });
    expect(simplifyOptions({ n: 8, d: 12 }, seededRng(1))).toContainEqual({ n: 4, d: 6 });
  });
});

describe('percent and decimals on the 100-square bar (ENH-0049)', () => {
  const q = (kind: Question['kind'], n: number, d: number): Question => ({
    kind,
    shape: 'bar',
    n,
    d,
  });

  it('every question fraction is a whole number of hundredths (no floats)', () => {
    expect(PERCENT_BASES.map((f) => `${f.n}/${f.d}`)).toEqual([
      '1/2',
      '1/4',
      '3/4',
      '1/5',
      '2/5',
      '3/5',
      '4/5',
      '1/10',
      '3/10',
      '7/10',
      '9/10',
    ]);
    expect(HUNDREDTHS).toHaveLength(40);
    for (const f of [...PERCENT_BASES, ...HUNDREDTHS]) {
      const h = hundredthsOf(f);
      expect(Number.isInteger(h) && h >= 1 && h <= 99, `${f.n}/${f.d}`).toBe(true);
      expect(h * f.d).toBe(f.n * 100);
    }
  });

  it('right answers: 3/4 = 75 % = 0.75; 75 % and 0.4 are 3/4 and 2/5 (any equal fraction)', () => {
    expect(answerOf(q('toPercent', 3, 4))).toBe(75);
    expect(answerOf(q('toDecimal', 7, 100))).toBe(7);
    expect(isRightChoice(q('toPercent', 3, 4), 75)).toBe(true);
    expect(isRightChoice(q('toPercent', 3, 4), 34)).toBe(false);
    expect(isRightChoice(q('toDecimal', 2, 5), 40)).toBe(true);
    expect(isRightChoice(q('toDecimal', 2, 5), 4)).toBe(false);
    expect(isRightChoice(q('fromPercent', 3, 4), { n: 3, d: 4 })).toBe(true);
    expect(isRightChoice(q('fromPercent', 3, 4), { n: 75, d: 100 })).toBe(true);
    expect(isRightChoice(q('fromPercent', 3, 4), { n: 3, d: 5 })).toBe(false);
    expect(isRightChoice(q('fromDecimal', 2, 5), { n: 4, d: 10 })).toBe(true);
    expect(isRightChoice(q('fromDecimal', 2, 5), { n: 4, d: 100 })).toBe(false);
    expect(isRightChoice(q('fromDecimal', 2, 5), 40)).toBe(false);
  });

  it('accepts only questions the game can ask: the bar, simplest form, d goes into 100', () => {
    for (const kind of ['toPercent', 'fromPercent', 'toDecimal', 'fromDecimal'] as const) {
      expect(isValidQuestion(q(kind, 3, 4))).toBe(true);
      expect(isValidQuestion(q(kind, 7, 100))).toBe(true);
      expect(isValidQuestion({ ...q(kind, 3, 4), shape: 'pizza' })).toBe(false);
      expect(isValidQuestion(q(kind, 2, 4))).toBe(false); // not simplest: 1/2 is asked
      expect(isValidQuestion(q(kind, 25, 100))).toBe(false);
      expect(isValidQuestion(q(kind, 1, 3))).toBe(false); // 33.3 %: not whole hundredths
      expect(isValidQuestion(q(kind, 3, 8))).toBe(false);
      expect(isValidQuestion(q(kind, 1, 20))).toBe(false); // a cut we never ask
      expect(isValidQuestion(q(kind, 0, 10))).toBe(false);
      expect(isValidQuestion(q(kind, 10, 10))).toBe(false);
      expect(isValidQuestion(q(kind, 101, 100))).toBe(false);
      expect(isValidQuestion({ ...q(kind, 1, 2), k: 2 })).toBe(false);
      expect(isValidQuestion({ ...q(kind, 1, 2), blank: 'n' })).toBe(false);
      expect(isValidQuestion({ ...q(kind, 1, 2), n2: 1, d2: 4 })).toBe(false);
    }
  });

  it('a choice must fit the kind: whole hundredths 1..99, or a fraction of a d into 100', () => {
    const toP = q('toPercent', 3, 4);
    for (const ok of [1, 34, 75, 99]) expect(isValidChoice(toP, ok)).toBe(true);
    for (const bad of [0, 100, 75.5, -1, '75', 'eq', { n: 3, d: 4 }, null])
      expect(isValidChoice(toP, bad), JSON.stringify(bad)).toBe(false);
    const fromD = q('fromDecimal', 2, 5);
    for (const ok of [
      { n: 2, d: 5 },
      { n: 4, d: 100 },
      { n: 99, d: 100 },
    ])
      expect(isValidChoice(fromD, ok)).toBe(true);
    for (const bad of [40, { n: 1, d: 3 }, { n: 5, d: 5 }, { n: 1, d: 20 }, { n: 0, d: 4 }, 'gt'])
      expect(isValidChoice(fromD, bad), JSON.stringify(bad)).toBe(false);
  });

  it('slipOf: 0.4 is not 4 hundredths, 0.07 is not 70; none for 0.75', () => {
    expect(slipOf(40)).toBe(4);
    expect(slipOf(10)).toBe(1);
    expect(slipOf(7)).toBe(70);
    expect(slipOf(75)).toBeNull();
  });

  it('options: 4 different, one right, none the same size, the traps, for every fraction and kind', () => {
    const rng = seededRng(3);
    for (const f of [...PERCENT_BASES, ...HUNDREDTHS])
      for (const kind of ['toPercent', 'fromPercent', 'toDecimal', 'fromDecimal'] as const) {
        const question = q(kind, f.n, f.d);
        const opts = hundredOptions(question, rng, HUNDRED_DENOMS);
        const what = `${kind} ${f.n}/${f.d}`;
        expect(opts, what).toHaveLength(OPTION_COUNT);
        expect(new Set(opts.map(choiceKey)).size, what).toBe(OPTION_COUNT);
        expect(
          opts.filter((o) => isRightChoice(question, o)),
          what,
        ).toHaveLength(1);
        for (const o of opts) expect(isValidChoice(question, o), what).toBe(true);
        if (kind === 'fromPercent' || kind === 'fromDecimal') {
          const sizes = opts.map((o) => hundredthsOf(o as Fraction));
          expect(new Set(sizes).size, what).toBe(OPTION_COUNT);
          // The right one is shown in simplest form (the question's own n/d).
          expect(opts.map(choiceKey), what).toContain(`${f.n}/${f.d}`);
        }
      }
    const keys = (kind: Question['kind'], n: number, d: number) =>
      hundredOptions(q(kind, n, d), seededRng(1), HUNDRED_DENOMS).map(choiceKey);
    expect(keys('toPercent', 3, 4)).toEqual(expect.arrayContaining(['75', '34', '3', '25']));
    expect(keys('toDecimal', 2, 5)).toContain('4'); // 0.04 for 0.4
    expect(keys('toDecimal', 7, 100)).toContain('70'); // 0.7 for 0.07
    expect(keys('fromDecimal', 2, 5)).toContain('4/100');
    expect(keys('fromPercent', 3, 4)).toContain('1/4');
  });

  it('level 6: 5 "n/d = ? %" and 5 "h % = ?", halves to tenths, no fraction twice', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const round = makeRound(6, seededRng(seed));
      expect(round.filter((x) => x.kind === 'toPercent')).toHaveLength(5);
      expect(round.filter((x) => x.kind === 'fromPercent')).toHaveLength(5);
      expect(round.every((x) => x.shape === 'bar' && [2, 4, 5, 10].includes(x.d))).toBe(true);
      expect(new Set(round.map((x) => `${x.n}/${x.d}`)).size).toBe(ROUND_LENGTH);
      for (const x of round)
        for (const o of x.options) if (typeof o === 'object') expect(o.d).toBeLessThan(100);
    }
  });

  it('level 7: decimals and percent mixed, 4 in hundredths, no fraction twice', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const round = makeRound(7, seededRng(seed));
      const count = (k: string) => round.filter((x) => x.kind === k).length;
      expect([count('toDecimal'), count('fromDecimal')]).toEqual([3, 3]);
      expect([count('toPercent'), count('fromPercent')]).toEqual([2, 2]);
      expect(round.filter((x) => x.d === 100)).toHaveLength(4);
      expect(new Set(round.map((x) => `${x.n}/${x.d}`)).size).toBe(ROUND_LENGTH);
    }
  });

  it('roundKey: the 4 kinds of one fraction are one question', () => {
    const keys = (['toPercent', 'fromPercent', 'toDecimal', 'fromDecimal'] as const).map((k) =>
      roundKey(q(k, 3, 4)),
    );
    expect(new Set(keys).size).toBe(1);
    expect(roundKey(q('toPercent', 1, 4))).not.toBe(keys[0]);
  });
});
