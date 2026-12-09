import { describe, expect, it } from 'vitest';
import {
  answerOf,
  choiceKey,
  compareFractions,
  compareTypeOf,
  DENOMS,
  isRightChoice,
  isSwapped,
  isValidChoice,
  isValidQuestion,
  makeRound,
  MAX_LEVEL,
  nameOptions,
  OPTION_COUNT,
  pickOptions,
  questionKey,
  ROUND_LENGTH,
  sameValue,
  seededRng,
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

  it('every level: 10 different valid questions, options with exactly one right', () => {
    for (let level = 1; level <= MAX_LEVEL; level++)
      for (const seed of SEEDS) {
        const round = makeRound(level, seededRng(seed));
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(new Set(round.map(questionKey)).size).toBe(ROUND_LENGTH);
        for (const q of round) {
          expect(isValidQuestion(q), JSON.stringify(q)).toBe(true);
          const want = q.kind === 'name' || q.kind === 'pick' ? OPTION_COUNT : 3;
          expect(q.options).toHaveLength(want);
          expect(new Set(q.options.map(choiceKey)).size).toBe(want);
          expect(q.options.filter((o) => isRightChoice(q, o))).toHaveLength(1);
          for (const o of q.options) expect(isValidChoice(q, o)).toBe(true);
        }
      }
  });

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

  it('the same seed gives the same round; a stored level above 3 plays level 3', () => {
    expect(makeRound(2, seededRng(5))).toEqual(makeRound(2, seededRng(5)));
    expect(makeRound(9, seededRng(5))).toEqual(makeRound(3, seededRng(5)));
  });
});
