/**
 * Math slice 1 (ENH-0015): add and subtract within 20. Pure, no DOM; used by the client (to
 * make a round) and the server (to check a result).
 *
 * A problem is `a op b = c` with one blank: `c` ("8 + 5 = ?") or, on level 5, a missing number
 * `a` or `b` ("? + 5 = 12"). Every number, the blank and the result, is a whole number 0..20.
 */

export type Op = '+' | '-';
export type Blank = 'a' | 'b' | 'c';

export interface Problem {
  a: number;
  op: Op;
  b: number;
  blank: Blank;
}

export interface Question extends Problem {
  /** 4 different numbers 0..20, ascending, one of them the answer. */
  options: number[];
}

/** Questions in a round. */
export const ROUND_LENGTH = 10;
/** Answer buttons per question. */
export const OPTION_COUNT = 4;
/** No number in this slice is above 20 (and none is below 0). */
export const MAX_NUMBER = 20;
/** Level 5 (mixed, with missing numbers) is the top. */
export const MAX_LEVEL = 5;
/** Missing-number questions in a level-5 round. */
export const MISSING_PER_ROUND = 4;

export const resultOf = (p: Pick<Problem, 'a' | 'op' | 'b'>): number =>
  p.op === '+' ? p.a + p.b : p.a - p.b;

/** The number that goes in the blank. */
export function answerOf(p: Problem): number {
  if (p.blank === 'a') return p.a;
  if (p.blank === 'b') return p.b;
  return resultOf(p);
}

const inRange = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_NUMBER;

/** Whole numbers 0..20 everywhere, the result included: never negative, never above 20. */
export function isValidProblem(p: Problem): boolean {
  return inRange(p.a) && inRange(p.b) && inRange(resultOf(p));
}

/** Identity of a question in a round: no question twice. */
export const problemKey = (p: Problem): string => `${p.a}${p.op}${p.b}=${p.blank}`;

/** Adding that goes past 10 with two one-digit numbers (8 + 5). */
export const crossesTenAdd = (a: number, b: number) => a < 10 && b < 10 && a + b > 10;
/** Taking away that goes below 10 from a teen number (13 - 5). */
export const crossesTenSub = (a: number, b: number) => a > 10 && a < 20 && b < 10 && a - 10 < b;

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

/** Every `a op b = ?` a level asks (levels 1-4), before shuffling. */
export function poolForLevel(level: 1 | 2 | 3 | 4): Problem[] {
  const out: Problem[] = [];
  const add = (a: number, b: number) => out.push({ a, op: '+', b, blank: 'c' });
  const sub = (a: number, b: number) => out.push({ a, op: '-', b, blank: 'c' });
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

/**
 * 4 different numbers 0..20 with the answer among them, ascending. Wrong options are near
 * misses first (one or two off, ten off), then any other number.
 */
export function makeOptions(p: Problem, rng: Rng): number[] {
  const answer = answerOf(p);
  const near = shuffle(
    [answer - 1, answer + 1, answer - 2, answer + 2, answer + 10, answer - 10],
    rng,
  );
  const rest = shuffle(range(0, MAX_NUMBER), rng);
  const picked = new Set([answer]);
  for (const n of [...near, ...rest]) {
    if (picked.size === OPTION_COUNT) break;
    if (inRange(n)) picked.add(n);
  }
  return [...picked].sort((x, y) => x - y);
}

/**
 * A round of ROUND_LENGTH different questions for `level`. Levels 1-4 use their own pool;
 * level 5 mixes all four with MISSING_PER_ROUND missing-number questions.
 */
export function makeRound(level: number, rng: Rng): Question[] {
  const lvl = clampMathLevel(level);
  let problems: Problem[];
  if (lvl < 5) {
    problems = shuffle(poolForLevel(lvl as 1 | 2 | 3 | 4), rng).slice(0, ROUND_LENGTH);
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
