import {
  jumpsOf,
  nextOf,
  SHAPE_BLOCKS,
  SHOWN,
  sequenceOf,
  termsOf,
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
  /** All 6 terms; the last one is the answer. */
  terms: number[];
  /** The label under each of the 5 gaps; the last is the missing jump. */
  jumps: string[];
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

export type Explanation = NumberExplanation | ShapeExplanation;

/** "+3", "−2" (never "+−2"). */
export const signed = (n: number) => (n < 0 ? `${MINUS}${-n}` : `+${n}`);

/** The label of every gap and the rule, per kind. */
function ruleOf(q: Pattern): { jumps: string[]; rule: NumberExplanation['rule']; eq: string } {
  const s = sequenceOf(q);
  const last = s[SHOWN - 1]!;
  const answer = s[SHOWN]!;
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
      const n = q.a + SHOWN;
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
        eq: `${last} + ${q.b} = ${answer}`,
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
        eq: `${s[SHOWN - 2]} + ${last} = ${answer}`,
      };
    case 'dbl1':
      return {
        jumps: all(`${TIMES}2 +1`),
        rule: { key: 'dbl1', params: {} },
        eq: `${last} ${TIMES} 2 + 1 = ${answer}`,
      };
    case 'shape':
      throw new Error('shape patterns have no number rule');
  }
}

/**
 * The explanation for `q`. With `chosen` (the kid's wrong pick) it adds the "wrong rule" line
 * when that pick is exactly what the common wrong rule gives.
 */
export function explain(q: Pattern, chosen?: number): Explanation {
  if (q.kind === 'shape') {
    const s = sequenceOf(q);
    const blocks: number[][] = [];
    for (let i = 0; i < s.length; i += q.a) blocks.push(s.slice(i, i + q.a));
    return { type: 'shapes', blocks, rule: { key: 'repeats', params: { n: q.a } } };
  }
  const { jumps, rule, eq } = ruleOf(q);
  const wrong = wrongRuleValue(q);
  const terms = termsOf(q);
  const lastJump = terms[SHOWN - 1]! - terms[SHOWN - 2]!;
  const mistake =
    wrong && chosen !== undefined && chosen === wrong.value && chosen !== nextOf(q)
      ? { key: wrong.kind, params: { d: Math.abs(lastJump) } }
      : null;
  return { type: 'numbers', terms: sequenceOf(q), jumps, rule, eq, mistake };
}

/** The repeating block of a shape question (for tests and the boxed drawing). */
export const blockOf = (q: Pattern): readonly number[] => SHAPE_BLOCKS[q.a]?.[q.b] ?? [];
