import {
  answerOf,
  bigLevelOf,
  crossesTenAdd,
  crossesTenSub,
  resultOf,
  type Op,
  type Problem,
} from './problems';

/**
 * "How to think" after a wrong answer (ENH-0015): a short "make ten" explanation such as
 * "8 + 5 = 8 + 2 + 3 = 13"; for times tables repeated addition ("4 × 3 = 3 + 3 + 3 + 3 = 12")
 * and for division the table it undoes (ENH-0038); within 100 and 1000 (ENH-0039) split into
 * hundreds, tens and ones ("47 + 28 = 40 + 20 + 7 + 8 = 60 + 15 = 75",
 * "72 − 38 = 72 − 30 − 8 = 42 − 8 = 34"). Pure: returns i18n keys (namespace
 * `app.math`, under `why.`) and their values; the client translates them. Equations are
 * written with numbers and the signs + − × : only, so they read the same in every language.
 */
export interface ExplainStep {
  key:
    | 'makeTenAdd'
    | 'makeTenSub'
    | 'countOn'
    | 'countBack'
    | 'missingAdd'
    | 'missingSub'
    | 'timesAdd'
    | 'timesOne'
    | 'divide'
    | 'splitAdd'
    | 'splitAdd3'
    | 'splitSub'
    | 'splitSub3';
  /** An equation line shown under the sentence, e.g. "8 + 5 = 8 + 2 + 3 = 13". */
  eq: string;
  params: Record<string, number | string>;
}

/** The minus sign (U+2212) reads better than a hyphen for kids. */
export const MINUS = '−';
/** The multiplication sign (U+00D7). */
export const TIMES = '×';
const SIGNS: Record<Op, string> = { '+': '+', '-': MINUS, x: TIMES, ':': ':' };
export const sign = (op: Op) => SIGNS[op];

/** "8 + 5 = ?", "? + 5 = 12": the problem as shown, with `blankText` in the blank. */
export function formatProblem(p: Problem, blankText = '?'): string {
  const show = (part: 'a' | 'b' | 'c', n: number) => (p.blank === part ? blankText : String(n));
  return `${show('a', p.a)} ${sign(p.op)} ${show('b', p.b)} = ${show('c', resultOf(p))}`;
}

const eq = (a: number, op: Op, b: number) => `${a} ${sign(op)} ${b} = ${resultOf({ a, op, b })}`;

/** "6, 7, 8": the numbers you say when counting on (or back) `steps` from `from`. */
function counting(from: number, steps: number, dir: 1 | -1): string {
  return Array.from({ length: steps }, (_, i) => from + dir * (i + 1)).join(', ');
}

/** `a × b` as repeated addition: `b` added `a` times ("4 × 3 = 3 + 3 + 3 + 3 = 12"). */
function times(a: number, b: number): ExplainStep {
  const c = a * b;
  if (a === 1) return { key: 'timesOne', eq: `1 ${TIMES} ${b} = ${b}`, params: { b } };
  const sum = Array.from({ length: a }, () => String(b)).join(' + ');
  return { key: 'timesAdd', eq: `${a} ${TIMES} ${b} = ${sum} = ${c}`, params: { a, b, c } };
}

/** 347 -> [300, 40, 7]: the hundreds, tens and ones of `n` (hundreds only when there are any). */
function places(n: number, width: number): number[] {
  return Array.from({ length: width }, (_, i) => {
    const unit = 10 ** (width - 1 - i);
    return (Math.floor(n / unit) % 10) * unit;
  });
}

/** "a = b = c" without saying the same thing twice in a row. */
const chain = (parts: string[]) => parts.filter((x, i) => x !== parts[i - 1]).join(' = ');

/**
 * Within 100 and 1000 (ENH-0039). Adding: add hundreds, tens and ones on their own, then put
 * them together ("47 + 28 = 40 + 20 + 7 + 8 = 60 + 15 = 75"). Taking away: take away the
 * hundreds, then the tens, then the ones of the second number ("72 − 38 = 72 − 30 − 8 =
 * 42 − 8 = 34"); every step stays above 0. Zero parts are left out.
 */
function split(a: number, op: '+' | '-', b: number): ExplainStep {
  const c = resultOf({ a, op, b });
  const nonZero = (xs: number[]) => xs.filter((x) => x !== 0);
  if (op === '+') {
    const width = Math.max(a, b) >= 100 ? 3 : 2;
    const pa = places(a, width);
    const pb = places(b, width);
    const terms = pa.flatMap((x, i) => nonZero([x, pb[i]!]));
    const sums = nonZero(pa.map((x, i) => x + pb[i]!));
    return {
      key: width === 3 ? 'splitAdd3' : 'splitAdd',
      eq: chain([`${a} + ${b}`, terms.join(' + '), sums.join(' + '), String(c)]),
      params: { a, b, c },
    };
  }
  const width = b >= 100 ? 3 : 2;
  const parts = nonZero(places(b, width));
  const lines = [`${a} ${MINUS} ${b}`];
  let left = a;
  for (let i = 0; i < parts.length; i++) {
    lines.push([left, ...parts.slice(i)].join(` ${MINUS} `));
    left -= parts[i]!;
  }
  lines.push(String(c));
  return { key: width === 3 ? 'splitSub3' : 'splitSub', eq: chain(lines), params: { a, b, c } };
}

/** The steps for a plain `a op b = ?`. */
function solve(a: number, op: Op, b: number): ExplainStep[] {
  const c = resultOf({ a, op, b });
  if ((op === '+' || op === '-') && bigLevelOf({ a, op, b, blank: 'c' }) !== null) {
    return [split(a, op, b)];
  }
  if (op === 'x') return [times(a, b)];
  if (op === ':') {
    // 56 : 8 = 7 because 7 × 8 = 8 + 8 + ... = 56.
    return [{ key: 'divide', eq: `${a} : ${b} = ${c}`, params: { a, b, q: c } }, times(c, b)];
  }
  if (op === '+' && crossesTenAdd(a, b)) {
    const need = 10 - a;
    const rest = b - need;
    return [
      {
        key: 'makeTenAdd',
        eq: `${a} + ${b} = ${a} + ${need} + ${rest} = ${c}`,
        params: { a, need, rest, c },
      },
    ];
  }
  if (op === '-' && crossesTenSub(a, b)) {
    const down = a - 10;
    const rest = b - down;
    return [
      {
        key: 'makeTenSub',
        eq: `${a} ${MINUS} ${b} = ${a} ${MINUS} ${down} ${MINUS} ${rest} = ${c}`,
        params: { a, down, rest, c },
      },
    ];
  }
  if (op === '+') {
    // Count on from the bigger number: fewer steps.
    const [from, steps] = a >= b ? [a, b] : [b, a];
    return [
      {
        key: 'countOn',
        eq: eq(a, op, b),
        params: { from, steps, seq: counting(from, steps, 1), c },
      },
    ];
  }
  return [
    {
      key: 'countBack',
      eq: eq(a, op, b),
      params: { from: a, steps: b, seq: counting(a, b, -1), c },
    },
  ];
}

/** Every step for `p`: a missing number first turns the problem round, then solves that. */
export function explain(p: Problem): ExplainStep[] {
  if (p.blank === 'c') return solve(p.a, p.op, p.b);
  const c = resultOf(p);
  const answer = answerOf(p);
  // ? + b = c and a + ? = c: take away.  ? - b = c: add back.  a - ? = c: a - c.
  let inverse: [number, Op, number];
  if (p.op === '+') inverse = p.blank === 'a' ? [c, '-', p.b] : [c, '-', p.a];
  else inverse = p.blank === 'a' ? [c, '+', p.b] : [p.a, '-', c];
  const turned: ExplainStep = {
    key: inverse[1] === '+' ? 'missingAdd' : 'missingSub',
    eq: eq(...inverse),
    params: { shown: formatProblem(p), answer },
  };
  return [turned, ...solve(...inverse)];
}

/**
 * Which of Otto's gentle lines (`otto.wrong.1..3`) goes with a wrong answer on `p`. Line 2
 * ("Let's make ten") only when the explanation below really makes ten (BUG-0018); otherwise
 * the two general lines take turns by question number.
 */
export function ottoWrongLine(p: Problem, questionIndex: number): '1' | '2' | '3' {
  if (explain(p).some((s) => s.key === 'makeTenAdd' || s.key === 'makeTenSub')) return '2';
  return questionIndex % 2 === 0 ? '1' : '3';
}
