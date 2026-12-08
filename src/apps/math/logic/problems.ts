/**
 * Math questions. Pure, no DOM; used by the client (to make a round) and the server (to check a
 * result).
 *
 * Slice 1 (ENH-0015), levels 1-5: add and subtract within 20. A problem is `a op b = c` with one
 * blank: `c` ("8 + 5 = ?") or, on level 5, a missing number `a` or `b` ("? + 5 = 12"). Every
 * number, the blank and the result, is a whole number 0..20.
 *
 * Slice 2 (ENH-0038), levels 6-8: times tables and division within the 10 x 10 table.
 * `x` is "a times b" with a and b 1..10 ("7 × 8 = ?"); `:` is "a divided by b" with b 1..10 and
 * a whole answer 1..10 ("56 : 8 = ?"), so nothing is divided by 0. Always blank `c`.
 *
 * Slice 3 (ENH-0039), levels 9-11: add and subtract bigger numbers, always blank `c`, never
 * negative. Level 9: two two-digit numbers within 100 without carrying or borrowing
 * ("43 + 25", "68 - 23"); level 10: the same with carrying or borrowing ("47 + 28", "72 - 38");
 * level 11: a three-digit number and a two- or three-digit number within 1000 ("347 + 285",
 * "532 - 285"). These pools are too big to list, so rounds are drawn at random (`bigLevelOf`
 * says which level, if any, a problem belongs to; the server uses it to refuse forged ones).
 */

/** `x` = times, `:` = divided by (the wire values; shown as × and :). */
export type Op = '+' | '-' | 'x' | ':';
export type Blank = 'a' | 'b' | 'c';

export interface Problem {
  a: number;
  op: Op;
  b: number;
  blank: Blank;
}

export interface Question extends Problem {
  /** 4 different numbers within `optionBounds`, ascending, one of them the answer. */
  options: number[];
}

/** Questions in a round. */
export const ROUND_LENGTH = 10;
/** Answer buttons per question. */
export const OPTION_COUNT = 4;
/** Adding and taking away stay within 0..20. */
export const MAX_SUM = 20;
/** Times tables and division use factors 1..10. */
export const MAX_FACTOR = 10;
/** The biggest product in the times tables (10 x 10). */
export const TABLE_MAX = MAX_FACTOR * MAX_FACTOR;
/** Levels 9 and 10 stay within 100. */
export const MAX_HUNDRED = 100;
/** The biggest number any question has (level 11: within 1000). Nothing is below 0. */
export const MAX_NUMBER = 1000;
/** Level 5 (mixed + and -, with missing numbers) is the top of slice 1. */
export const MIXED_LEVEL = 5;
/** Level 8 (division) is the top of slice 2. */
export const DIVISION_LEVEL = 8;
/**
 * Level 11 (within 1000) is the top (ENH-0039; it was 8). A release from before ENH-0039 clamps
 * a stored level 9-11 to 8, so a rollback keeps working (see docs/runbook.md).
 */
export const MAX_LEVEL = 11;
/** Missing-number questions in a level-5 round. */
export const MISSING_PER_ROUND = 4;

/** The result of `a op b`. Division by 0 is NaN (never valid, never asked). */
export function resultOf(p: Pick<Problem, 'a' | 'op' | 'b'>): number {
  switch (p.op) {
    case '+':
      return p.a + p.b;
    case '-':
      return p.a - p.b;
    case 'x':
      return p.a * p.b;
    case ':':
      return p.b === 0 ? Number.NaN : p.a / p.b;
  }
}

/** The number that goes in the blank. */
export function answerOf(p: Problem): number {
  if (p.blank === 'a') return p.a;
  if (p.blank === 'b') return p.b;
  return resultOf(p);
}

const between = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
const isFactor = (n: number) => between(n, 1, MAX_FACTOR);

/**
 * A question the game can ask. `+` and `-`: whole numbers 0..20 everywhere, the result included
 * (never negative, never above 20). `x`: both factors 1..10. `:`: divisor 1..10 (never 0) and a
 * whole answer 1..10. Times and division are never missing-number questions.
 */
export function isValidProblem(p: Problem): boolean {
  switch (p.op) {
    case '+':
    case '-':
      return (
        (between(p.a, 0, MAX_SUM) &&
          between(p.b, 0, MAX_SUM) &&
          between(resultOf(p), 0, MAX_SUM)) ||
        bigLevelOf(p) !== null
      );
    case 'x':
      return p.blank === 'c' && isFactor(p.a) && isFactor(p.b);
    case ':':
      return p.blank === 'c' && isFactor(p.b) && isFactor(resultOf(p));
    default:
      return false;
  }
}

/** Identity of a question in a round: no question twice. */
export const problemKey = (p: Problem): string => `${p.a}${p.op}${p.b}=${p.blank}`;

/** Adding that goes past 10 with two one-digit numbers (8 + 5). */
export const crossesTenAdd = (a: number, b: number) => a < 10 && b < 10 && a + b > 10;
/** Taking away that goes below 10 from a teen number (13 - 5). */
export const crossesTenSub = (a: number, b: number) => a > 10 && a < 20 && b < 10 && a - 10 < b;

/** The digits of `n`, ones first: 347 -> [7, 4, 3]. */
const digitsOf = (n: number): number[] => {
  const out: number[] = [];
  for (let x = n; x > 0; x = Math.floor(x / 10)) out.push(x % 10);
  return out;
};

/**
 * True when working `a op b` out column by column needs carrying (`+`: a column adds up to 10
 * or more) or borrowing (`-`: a column takes away more than it has). Whole numbers >= 0; for
 * `-` also a >= b.
 */
export function needsRegrouping(a: number, op: '+' | '-', b: number): boolean {
  const da = digitsOf(a);
  const db = digitsOf(b);
  // The first column that carries (or borrows) is enough, so no carry is ever passed on.
  for (let i = 0; i < Math.max(da.length, db.length); i++) {
    const x = da[i] ?? 0;
    const y = db[i] ?? 0;
    if (op === '+' ? x + y >= 10 : x < y) return true;
  }
  return false;
}

/** The levels of slice 3 (ENH-0039). */
export type BigLevel = 9 | 10 | 11;
export const BIG_LEVELS: readonly BigLevel[] = [9, 10, 11];

/**
 * Which level of slice 3 asks `p`, or null when none does. Every number is whole, both numbers
 * are 10 or more, the blank is the result, and taking away always leaves at least 1.
 * - 9: both 10..99, result at most 99, no carrying or borrowing;
 * - 10: both 10..99, result at most 100, with carrying or borrowing;
 * - 11: the first number 100..999, the second 10..999, result at most 1000.
 */
export function bigLevelOf(p: Problem): BigLevel | null {
  if (p.blank !== 'c' || (p.op !== '+' && p.op !== '-')) return null;
  const { a, b, op } = p;
  if (!between(a, 10, 999) || !between(b, 10, 999)) return null;
  const c = resultOf(p);
  if (op === '-' && b >= a) return null;
  if (a <= 99 && b <= 99) {
    if (needsRegrouping(a, op, b)) return c <= MAX_HUNDRED ? 10 : null;
    return c <= 99 ? 9 : null;
  }
  if (a >= 100 && c <= MAX_NUMBER) return 11;
  return null;
}

// ---- random numbers ----

/** A random number in [0, 1). */
export type Rng = () => number;

/** mulberry32: a tiny seeded PRNG, so tests get the same questions. */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ---- levels ----

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

/** Levels made of one pool of `a op b = ?` (all but the mixed level 5). */
export type PoolLevel = 1 | 2 | 3 | 4 | 6 | 7 | 8;

/** The tables on level 6. */
export const FIRST_TABLES = [2, 5, 10] as const;

/** Every `a op b = ?` a level asks (all levels but 5), before shuffling. */
export function poolForLevel(level: PoolLevel): Problem[] {
  const out: Problem[] = [];
  const add = (a: number, b: number) => out.push({ a, op: '+', b, blank: 'c' });
  const sub = (a: number, b: number) => out.push({ a, op: '-', b, blank: 'c' });
  const times = (a: number, b: number) => out.push({ a, op: 'x', b, blank: 'c' });
  const factors = range(1, MAX_FACTOR);
  switch (level) {
    case 1: // add within 10: 3 + 4
      for (const a of range(1, 9)) for (const b of range(1, 10 - a)) add(a, b);
      break;
    case 2: // subtract within 10: 9 - 4
      for (const a of range(2, 10)) for (const b of range(1, a - 1)) sub(a, b);
      break;
    case 3: // add within 20 across ten: 8 + 5
      for (const a of range(2, 9)) for (const b of range(2, 9)) if (crossesTenAdd(a, b)) add(a, b);
      break;
    case 4: // subtract within 20 across ten: 13 - 5
      for (const a of range(11, 18))
        for (const b of range(2, 9)) if (crossesTenSub(a, b)) sub(a, b);
      break;
    case 6: // the 2, 5 and 10 tables, both ways round: 4 x 5 and 5 x 4
      for (const a of factors)
        for (const b of factors) if (FIRST_TABLES.some((t) => t === a || t === b)) times(a, b);
      break;
    case 7: // all tables 1-10: 7 x 8
      for (const a of factors) for (const b of factors) times(a, b);
      break;
    case 8: // division that undoes a table: 56 : 8 (never by 0, always a whole answer)
      for (const b of factors)
        for (const q of factors) out.push({ a: b * q, op: ':', b, blank: 'c' });
      break;
  }
  return out;
}

/** Missing-number questions for level 5: "? + 5 = 12", "8 + ? = 13", "? - 5 = 8", "13 - ? = 8". */
export function missingPool(): Problem[] {
  return [...poolForLevel(3), ...poolForLevel(4)].flatMap((p) => [
    { ...p, blank: 'a' as const },
    { ...p, blank: 'b' as const },
  ]);
}

export function clampMathLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/** The numbers an answer button can show for `p`. */
export function optionBounds(p: Problem): [number, number] {
  if (p.op === 'x') return [0, TABLE_MAX];
  if (p.op === ':') return [1, MAX_FACTOR];
  const big = bigLevelOf(p);
  if (big === 11) return [0, MAX_NUMBER];
  if (big !== null) return [0, MAX_HUNDRED];
  return [0, MAX_SUM];
}

/** 47 -> 74; 632 -> 623 and 362 (two digits next to each other swapped). */
export function swappedDigits(n: number): number[] {
  const d = String(n).split('');
  const out: number[] = [];
  for (let i = 0; i + 1 < d.length; i++) {
    const s = [...d];
    [s[i], s[i + 1]] = [s[i + 1]!, s[i]!];
    if (s[0] !== '0') out.push(Number(s.join('')));
  }
  return out.filter((x) => x !== n);
}

/**
 * Wrong options that look right, best first. Levels 9-11: one off, ten off (a forgotten or
 * extra carry), swapped digits, and on level 11 a hundred off. Other levels: one or two off,
 * ten off; for times also the next or previous row of the table.
 */
function nearMisses(p: Problem, answer: number, rng: Rng): number[] {
  if (bigLevelOf(p) !== null) {
    const first = [answer - 1, answer + 1, answer - 10, answer + 10, ...swappedDigits(answer)];
    if (bigLevelOf(p) === 11) first.push(answer - 100, answer + 100);
    return [
      ...shuffle(first, rng),
      ...shuffle([answer - 2, answer + 2, answer + 9, answer - 9, answer + 11, answer - 11], rng),
    ];
  }
  const tableNeighbours =
    p.op === 'x' ? [answer - p.b, answer + p.b, answer - p.a, answer + p.a] : [];
  return shuffle(
    [...tableNeighbours, answer - 1, answer + 1, answer - 2, answer + 2, answer + 10, answer - 10],
    rng,
  );
}

/**
 * 4 different numbers with the answer among them, ascending, all within `optionBounds`. Wrong
 * options are near misses first (`nearMisses`), then any other number.
 */
export function makeOptions(p: Problem, rng: Rng): number[] {
  const answer = answerOf(p);
  const [lo, hi] = optionBounds(p);
  const picked = new Set([answer]);
  const take = (candidates: number[]) => {
    for (const n of candidates) {
      if (picked.size === OPTION_COUNT) break;
      if (between(n, lo, hi)) picked.add(n);
    }
  };
  take(nearMisses(p, answer, rng));
  if (picked.size < OPTION_COUNT) take(shuffle(range(lo, hi), rng));
  return [...picked].sort((x, y) => x - y);
}

/** A random whole number lo..hi. */
const randomInt = (lo: number, hi: number, rng: Rng) => lo + Math.floor(rng() * (hi - lo + 1));

/**
 * ROUND_LENGTH different problems for a level of slice 3: half adding, half taking away, drawn
 * at random until `bigLevelOf` says they belong to `level`.
 */
export function bigRound(level: BigLevel, rng: Rng): Problem[] {
  const [loA, hiA] = level === 11 ? [100, 999] : [10, 99];
  const [loB, hiB] = level === 11 ? [10, 999] : [10, 99];
  const out = new Map<string, Problem>();
  for (let i = 0; out.size < ROUND_LENGTH && i < 100_000; i++) {
    const op = out.size < ROUND_LENGTH / 2 ? '+' : '-';
    const p: Problem = { a: randomInt(loA, hiA, rng), op, b: randomInt(loB, hiB, rng), blank: 'c' };
    if (bigLevelOf(p) === level && !out.has(problemKey(p))) out.set(problemKey(p), p);
  }
  return shuffle([...out.values()], rng);
}

/**
 * A round of ROUND_LENGTH different questions for `level`. Levels 9-11 are drawn at random
 * (`bigRound`); every other level but 5 uses its own pool; level 5 mixes levels 1-4 with MISSING_PER_ROUND missing-number questions.
 */
export function makeRound(level: number, rng: Rng): Question[] {
  const lvl = clampMathLevel(level);
  let problems: Problem[];
  if ((BIG_LEVELS as readonly number[]).includes(lvl)) {
    problems = bigRound(lvl as BigLevel, rng);
  } else if (lvl !== MIXED_LEVEL) {
    problems = shuffle(poolForLevel(lvl as PoolLevel), rng).slice(0, ROUND_LENGTH);
  } else {
    const missing = shuffle(missingPool(), rng).slice(0, MISSING_PER_ROUND);
    // Two or so from each earlier level, so the mix covers all four.
    const plain = ([1, 2, 3, 4] as const).flatMap((l) => shuffle(poolForLevel(l), rng).slice(0, 2));
    problems = shuffle(
      [...missing, ...shuffle(plain, rng).slice(0, ROUND_LENGTH - MISSING_PER_ROUND)],
      rng,
    );
  }
  return problems.map((p) => ({ ...p, options: makeOptions(p, rng) }));
}
