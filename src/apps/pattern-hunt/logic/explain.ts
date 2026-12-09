import {
  colourOfToken,
  fillsOf,
  gapOf,
  jumpsOf,
  NEXT_GAP,
  nextOf,
  SHAPE_BLOCKS,
  shapeOfToken,
  SHOWN,
  sequenceOf,
  wrongRuleValue,
  type Pattern,
} from './patterns';

/**
 * "How to think" after a wrong answer (ENH-0046). Pure: returns i18n keys (namespace
 * `app.pattern-hunt`, under `why.`) with their values, and lines made only of digits and the
 * signs + − × :, so they read the same in every language. The client draws it:
 *
 * - numbers: the 6 terms with the jump under each gap (`+3 +3 +3 +3 +3`, the last, missing
 *   one highlighted), one rule sentence, one equation line (`14 + 3 = 17`), and when the kid's
 *   pick follows a common wrong rule one more line ("You added 24. Here each number is
 *   multiplied.");
 * - shapes: the repeating block boxed (`▲●● | ▲●● | ▲?`) and "The pattern repeats every 3
 *   shapes".
 * - shape and colour (ENH-0047): two rows, the shapes boxed every `a` and the colours (with
 *   their fills) boxed every `b`, and "Shape and colour each repeat on their own."
 * - a missing term (ENH-0047): as numbers, with the hidden term in the middle, both jumps next
 *   to it highlighted, and "The jump on both sides of the gap must fit the rule."
 */

/** The minus sign (U+2212) reads better than a hyphen for kids. */
export const MINUS = '−';
/** The multiplication sign (U+00D7). */
export const TIMES = '×';

export type RuleKey =
  'more' | 'less' | 'times' | 'half' | 'square' | 'alt' | 'grow' | 'fib' | 'dbl1' | 'repeats';

export type MistakeKey = 'added' | 'repeated';

export interface NumberExplanation {
  type: 'numbers';
  /** All 6 terms; the one at `answerAt` is the answer. */
  terms: number[];
  /** Index of the answer in `terms` (5 = the next term, 1..3 = a missing term). */
  answerAt: number;
  /** The label under each of the 5 gaps between terms. */
  jumps: string[];
  /** The gaps (0..4) whose jump leads into or out of the answer: highlighted. */
  missing: number[];
  /** A missing term: add "The jump on both sides of the gap must fit the rule." */
  bothSides: boolean;
  rule: { key: RuleKey; params: Record<string, number> };
  /** "14 + 3 = 17": how the answer is made from the terms before it. */
  eq: string;
  mistake: { key: MistakeKey; params: Record<string, number> } | null;
}

export interface ShapeExplanation {
  type: 'shapes';
  /** The 6 shapes (the last is the answer) cut into blocks of `period`. */
  blocks: number[][];
  rule: { key: 'repeats'; params: { n: number } };
}

export interface Shape2Explanation {
  type: 'shapes2';
  /** The 6 shape indexes (the last is the answer's shape) cut into blocks of `a`. */
  shapeBlocks: number[][];
  /** The 6 colour indexes (the last is the answer's colour) cut into blocks of `b`. */
  colourBlocks: number[][];
  /** The fill of each colour (index = colour; -1 = not in this question). */
  fills: number[];
  shapePeriod: number;
  colourPeriod: number;
  rule: { key: 'own'; params: Record<string, never> };
}

export type Explanation = NumberExplanation | ShapeExplanation | Shape2Explanation;

/** "+3", "−2" (never "+−2"). */
export const signed = (n: number) => (n < 0 ? `${MINUS}${-n}` : `+${n}`);

/**
 * The label of every gap, the rule and how the answer is made from the term(s) before it, per
 * kind. The answer is term `at` (1..5); `fib` is only asked from term 2 on.
 */
function ruleOf(q: Pattern): { jumps: string[]; rule: NumberExplanation['rule']; eq: string } {
  const s = sequenceOf(q);
  const at = gapOf(q);
  const last = s[at - 1]!;
  const answer = s[at]!;
  const diffs = jumpsOf(q).map(signed);
  const all = (label: string) => Array.from({ length: SHOWN }, () => label);
  switch (q.kind) {
    case 'add':
      return {
        jumps: diffs,
        rule: { key: 'more', params: { d: q.b } },
        eq: `${last} + ${q.b} = ${answer}`,
      };
    case 'sub':
      return {
        jumps: diffs,
        rule: { key: 'less', params: { d: q.b } },
        eq: `${last} ${MINUS} ${q.b} = ${answer}`,
      };
    case 'mul':
      return {
        jumps: all(`${TIMES}${q.b}`),
        rule: { key: 'times', params: { r: q.b } },
        eq: `${last} ${TIMES} ${q.b} = ${answer}`,
      };
    case 'half':
      return {
        jumps: all(': 2'),
        rule: { key: 'half', params: {} },
        eq: `${last} : 2 = ${answer}`,
      };
    case 'square': {
      const n = q.a + at;
      return {
        jumps: diffs,
        rule: { key: 'square', params: {} },
        eq: `${n} ${TIMES} ${n} = ${answer}`,
      };
    }
    case 'alt':
      return {
        jumps: diffs,
        rule: { key: 'alt', params: { a: q.b, b: q.c ?? 0 } },
        // Jumps 0, 2, 4 go up, 1 and 3 go down.
        eq:
          (at - 1) % 2 === 0
            ? `${last} + ${q.b} = ${answer}`
            : `${last} ${MINUS} ${q.c ?? 0} = ${answer}`,
      };
    case 'grow':
      return {
        jumps: diffs,
        rule: { key: 'grow', params: {} },
        eq: `${last} + ${answer - last} = ${answer}`,
      };
    case 'fib':
      return {
        jumps: diffs,
        rule: { key: 'fib', params: {} },
        eq: `${s[at - 2]} + ${last} = ${answer}`,
      };
    case 'dbl1':
      return {
        jumps: all(`${TIMES}2 +1`),
        rule: { key: 'dbl1', params: {} },
        eq: `${last} ${TIMES} 2 + 1 = ${answer}`,
      };
    case 'shape':
    case 'shape2':
      throw new Error('shape patterns have no number rule');
  }
}

/** `items` cut into blocks of `size`. */
function cut(items: number[], size: number): number[][] {
  const blocks: number[][] = [];
  for (let i = 0; i < items.length; i += size) blocks.push(items.slice(i, i + size));
  return blocks;
}

/**
 * The explanation for `q`. With `chosen` (the kid's wrong pick) it adds the "wrong rule" line
 * when that pick is exactly what the common wrong rule gives.
 */
export function explain(q: Pattern, chosen?: number): Explanation {
  if (q.kind === 'shape') {
    const blocks = cut(sequenceOf(q), q.a);
    return { type: 'shapes', blocks, rule: { key: 'repeats', params: { n: q.a } } };
  }
  if (q.kind === 'shape2') {
    const s = sequenceOf(q);
    return {
      type: 'shapes2',
      shapeBlocks: cut(s.map(shapeOfToken), q.a),
      colourBlocks: cut(s.map(colourOfToken), q.b),
      fills: fillsOf(q),
      shapePeriod: q.a,
      colourPeriod: q.b,
      rule: { key: 'own', params: {} },
    };
  }
  const { jumps, rule, eq } = ruleOf(q);
  const wrong = wrongRuleValue(q);
  const terms = sequenceOf(q);
  const at = gapOf(q);
  const lastJump = terms[SHOWN - 1]! - terms[SHOWN - 2]!;
  const mistake =
    wrong && chosen !== undefined && chosen === wrong.value && chosen !== nextOf(q)
      ? { key: wrong.kind, params: { d: Math.abs(lastJump) } }
      : null;
  return {
    type: 'numbers',
    terms,
    answerAt: at,
    jumps,
    missing: at === NEXT_GAP ? [SHOWN - 1] : [at - 1, at],
    bothSides: at !== NEXT_GAP,
    rule,
    eq,
    mistake,
  };
}

/** The repeating block of a shape question (for tests and the boxed drawing). */
export const blockOf = (q: Pattern): readonly number[] => SHAPE_BLOCKS[q.a]?.[q.b] ?? [];
