/**
 * Fraction bakery questions (ENH-0044). Pure, no DOM; used by the client (to make a round and
 * show it) and by the server (to check a result).
 *
 * A question is a few compact parameters; nothing else is ever sent or trusted:
 *
 * | kind      | shown                            | answers                        | right          |
 * |-----------|----------------------------------|--------------------------------|----------------|
 * | `name`    | a pizza/bar, n of d coloured     | 4 fractions                    | exactly n/d    |
 * | `pick`    | the fraction n/d                 | 4 pictures (fractions)         | exactly n/d    |
 * | `half`    | a pizza/bar, n of d coloured     | more / less / exactly half     | n/d vs 1/2     |
 * | `compare` | n/d and n2/d2                    | the first / the second / same  | n/d vs n2/d2   |
 * | `equiv`   | n/d = nk/dk, one number hidden,  | 4 numbers (as the fraction     | nk/dk (n), n/d |
 * |           | or n/d and 4 pictures            | they complete) or 4 pictures   | (d), nk/dk     |
 * | `simplify`| the fraction n/d (gcd > 1)       | 4 fractions                    | n/d in lowest  |
 * |           |                                  |                                | terms          |
 *
 * `equiv` (ENH-0048) has a factor `k` (2..4) and `blank`: `'n'` hides the top of the right
 * fraction ("2/4 = ?/8"), `'d'` the bottom of the left one ("3/? = 9/12"), `'pic'` hides nothing
 * and asks "Which picture shows the same amount?" (4 pictures). The chosen answer is always a
 * fraction: the hidden side completed with the number on the button, or the picture.
 *
 * A half or compare answer is `'gt' | 'lt' | 'eq'`: `gt` = more than half / the first is bigger,
 * `lt` = less than half / the second is bigger, `eq` = exactly half / they are the same.
 *
 * ENH-0049 adds four kinds on the 100-square chocolate bar, all drawn as `bar`, with n/d in its
 * simplest form and d from 2, 4, 5, 10, 100 (so it is a whole number h of hundredths):
 *
 * | kind          | shown                | answers                 | right                      |
 * |---------------|----------------------|-------------------------|----------------------------|
 * | `toPercent`   | n/d = ? %            | 4 percents (h, 1..99)   | h = 100 n / d              |
 * | `fromPercent` | h %                  | 4 fractions             | the same amount as h/100   |
 * | `toDecimal`   | n/d, "as a decimal"  | 4 decimals (h, 1..99)   | h = 100 n / d              |
 * | `fromDecimal` | 0,h                  | 4 fractions             | the same amount as h/100   |
 *
 * Percents and decimals travel as whole hundredths (75 for 75 % and for 0.75), never floats;
 * the client only formats them for the locale.
 *
 * Fractions are compared with whole numbers only (cross-multiplication), never floats.
 * "Name it" needs the exact n/d: 2 of 4 slices is 2/4, not 1/2. "Simplest form" needs a fraction
 * of the same size (cross-multiplication) whose top and bottom share no factor (gcd = 1).
 */

export const KINDS = [
  'name',
  'pick',
  'half',
  'compare',
  'equiv',
  'simplify',
  'toPercent',
  'fromPercent',
  'toDecimal',
  'fromDecimal',
] as const;
export type Kind = (typeof KINDS)[number];

/** ENH-0049: the kinds asked on the 100-square bar (levels 6-7). */
export const HUNDRED_KINDS = ['toPercent', 'fromPercent', 'toDecimal', 'fromDecimal'] as const;
export type HundredKind = (typeof HUNDRED_KINDS)[number];
export const isHundredKind = (k: unknown): k is HundredKind =>
  (HUNDRED_KINDS as readonly unknown[]).includes(k);
/** The answer is a percent or a decimal (whole hundredths), not a fraction. */
export const answersInHundredths = (k: Kind): boolean => k === 'toPercent' || k === 'toDecimal';
/** Decimals rather than percents. */
export const isDecimalKind = (k: Kind): boolean => k === 'toDecimal' || k === 'fromDecimal';

/** ENH-0049: bottom numbers that go evenly into 100 (halves, quarters, fifths, tenths, hundredths). */
export const HUNDRED_DENOMS = [2, 4, 5, 10, 100] as const;
/** Level 6 has no hundredths yet. */
export const PERCENT_DENOMS = [2, 4, 5, 10] as const;

export const SHAPES = ['pizza', 'bar'] as const;
export type Shape = (typeof SHAPES)[number];

/** Every pizza or bar is cut into one of these numbers of equal slices. */
export const DENOMS = [2, 3, 4, 5, 6, 8, 10, 12] as const;
/** Level 1 cuts only into 2 to 6 slices. */
export const SMALL_DENOMS = [2, 3, 4, 5, 6] as const;
/** The biggest number in any fraction the game shows (a swapped 12/1 included). */
export const MAX_PART = 12;
/** The biggest number in a chosen answer (a "12/16" or "24/32" trap on simplify). */
export const MAX_CHOICE = 48;
/** An equivalent-fraction question cuts every slice into 2, 3 or 4. */
export const MIN_FACTOR = 2;
export const MAX_FACTOR = 4;

export const BLANKS = ['n', 'd', 'pic'] as const;
export type Blank = (typeof BLANKS)[number];

export const RELATIONS = ['gt', 'lt', 'eq'] as const;
export type Relation = (typeof RELATIONS)[number];

export interface Fraction {
  n: number;
  d: number;
}

/** The parameters of one question. `n2`/`d2` only for `compare`, `k`/`blank` only for `equiv`. */
export interface Question {
  kind: Kind;
  shape: Shape;
  n: number;
  d: number;
  n2?: number;
  d2?: number;
  k?: number;
  blank?: Blank;
}

/**
 * A fraction, a relation (half/compare) or, for toPercent/toDecimal (ENH-0049), a whole number
 * of hundredths 1..99 (75 = 75 % = 0.75).
 */
export type Choice = Fraction | Relation | number;

export interface AskedQuestion extends Question {
  /**
   * name/pick/equiv/simplify/fromPercent/fromDecimal: 4 different fractions; half/compare: the 3
   * relations in a fixed order; toPercent/toDecimal: 4 different numbers of hundredths.
   */
  options: Choice[];
}

/** Questions in a round. */
export const ROUND_LENGTH = 10;
/** Answer buttons on a name or pick question. */
export const OPTION_COUNT = 4;
/**
 * Level 4 (equal fractions) and 5 (simplest form) are ENH-0048; 6 (percent) and 7 (decimals and
 * percent) are ENH-0049. Older builds clamp a stored higher level down to their own MAX_LEVEL.
 */
export const MAX_LEVEL = 7;

// ---- whole-number fraction maths ----

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
const between = (n: unknown, lo: number, hi: number): n is number => isInt(n) && n >= lo && n <= hi;

/** How `a` compares to `b`, by cross-multiplication (whole numbers only). */
export function compareFractions(a: Fraction, b: Fraction): Relation {
  const left = a.n * b.d;
  const right = b.n * a.d;
  if (left > right) return 'gt';
  if (left < right) return 'lt';
  return 'eq';
}

export const HALF: Fraction = { n: 1, d: 2 };

/** Same fraction written the same way (3/6 and 1/2 are not the same here). */
export const sameFraction = (a: Fraction, b: Fraction) => a.n === b.n && a.d === b.d;
/** Same size (3/6 and 1/2 are). */
export const sameValue = (a: Fraction, b: Fraction) => compareFractions(a, b) === 'eq';

export const isRelation = (c: unknown): c is Relation =>
  typeof c === 'string' && (RELATIONS as readonly string[]).includes(c);

/** A fraction that can be drawn: d from DENOMS and 1 to d - 1 coloured. */
export const isDrawable = (f: Fraction): boolean =>
  (DENOMS as readonly number[]).includes(f.d) && between(f.n, 1, f.d - 1);

/** The first fraction of a question. */
export const firstOf = (q: Question): Fraction => ({ n: q.n, d: q.d });
/** The second fraction of a compare question. */
export const secondOf = (q: Question): Fraction => ({ n: q.n2 ?? 0, d: q.d2 ?? 1 });

/** Greatest common divisor of two positive whole numbers. */
export function gcd(a: number, b: number): number {
  let [x, y] = [Math.abs(a), Math.abs(b)];
  while (y) [x, y] = [y, x % y];
  return x;
}

/** `f` in its simplest form (6/8 -> 3/4). */
export function simplest(f: Fraction): Fraction {
  const g = gcd(f.n, f.d);
  return { n: f.n / g, d: f.d / g };
}

/** ENH-0049: n/d as whole hundredths (3/4 -> 75). Only for d that goes into 100. */
export const hundredthsOf = (f: Fraction): number => (f.n * 100) / f.d;

/**
 * ENH-0049: the "tenths or hundredths" slip on a decimal: 0.4 is 40 hundredths, not 4 (h 40 ->
 * 4); 0.07 is 7 hundredths, not 70 (h 7 -> 70). None for 0.75.
 */
export function slipOf(h: number): number | null {
  if (h % 10 === 0) return h / 10;
  if (h < 10) return h * 10;
  return null;
}

/** The bigger fraction of an equiv question: every slice of n/d cut into k (2/4 -> 4/8). */
export const scaledOf = (q: Question): Fraction => ({ n: q.n * (q.k ?? 1), d: q.d * (q.k ?? 1) });

/** The right answer of `q`. */
export function answerOf(q: Question): Choice {
  switch (q.kind) {
    case 'toPercent':
    case 'toDecimal':
      return hundredthsOf(firstOf(q));
    case 'fromPercent':
    case 'fromDecimal':
      return firstOf(q);
    case 'name':
    case 'pick':
      return firstOf(q);
    case 'equiv':
      // "3/? = 9/12" completes the left fraction; "2/4 = ?/8" and the picture the right one.
      return q.blank === 'd' ? firstOf(q) : scaledOf(q);
    case 'simplify':
      return simplest(firstOf(q));
    case 'half':
      return compareFractions(firstOf(q), HALF);
    case 'compare':
      return compareFractions(firstOf(q), secondOf(q));
  }
}

/**
 * Is `chosen` the right answer of `q`? Exact n/d for name, pick and equiv (the other number of
 * the completed fraction is fixed, so exact = same size there); simplest form: the same size by
 * cross-multiplication and nothing left to divide by (gcd = 1). Percent and decimal (ENH-0049):
 * exactly the same number of hundredths.
 */
export function isRightChoice(q: Question, chosen: Choice): boolean {
  const answer = answerOf(q);
  if (typeof answer !== 'object' || typeof chosen !== 'object') return answer === chosen;
  if (q.kind === 'simplify') return sameValue(chosen, firstOf(q)) && gcd(chosen.n, chosen.d) === 1;
  // ENH-0049: any fraction of exactly h hundredths (n * 100 = h * d, whole numbers only).
  if (q.kind === 'fromPercent' || q.kind === 'fromDecimal') {
    return chosen.n * 100 === hundredthsOf(firstOf(q)) * chosen.d;
  }
  return sameFraction(answer, chosen);
}

/**
 * The kinds of compare question (all asked on level 3):
 * - `sameD`: same bottom number (3/8 vs 5/8);
 * - `sameN`: same top number, not 1 (2/5 vs 2/3);
 * - `unit`: the unit fraction trap (1/8 vs 1/4: "8 is bigger, but the pieces are smaller");
 * - `halves`: both exactly half, cut differently (2/4 vs 3/6): "they are the same" is right.
 */
export type CompareType = 'sameD' | 'sameN' | 'unit' | 'halves';

export function compareTypeOf(q: Question): CompareType | null {
  if (q.kind !== 'compare') return null;
  const a = firstOf(q);
  const b = secondOf(q);
  if (a.d === b.d) return 'sameD';
  if (a.n === b.n) return a.n === 1 ? 'unit' : 'sameN';
  if (sameValue(a, HALF) && sameValue(b, HALF)) return 'halves';
  return null;
}

/**
 * A question the game can ask: a shape, d from DENOMS, 1 to d - 1 coloured. `compare` also has
 * a different second fraction of one of the 4 compare types, and is drawn as bars; the other
 * kinds have no second fraction, so one question has exactly one form.
 */
export function isValidQuestion(q: Question): boolean {
  if (!(KINDS as readonly string[]).includes(q.kind)) return false;
  if (!(SHAPES as readonly string[]).includes(q.shape)) return false;
  if (isHundredKind(q.kind)) return isHundredQuestion(q);
  if (!isDrawable(firstOf(q))) return false;
  if (q.kind === 'equiv') {
    // Both fractions drawable (d * k is a cut we draw, so at most 12), a known blank.
    return (
      q.n2 === undefined &&
      q.d2 === undefined &&
      between(q.k, MIN_FACTOR, MAX_FACTOR) &&
      (BLANKS as readonly string[]).includes(q.blank as string) &&
      isDrawable(scaledOf(q))
    );
  }
  if (q.k !== undefined || q.blank !== undefined) return false;
  // Simplest form: there must be something to divide by (6/8, not 3/4).
  if (q.kind === 'simplify') {
    return q.n2 === undefined && q.d2 === undefined && gcd(q.n, q.d) > 1;
  }
  if (q.kind !== 'compare') return q.n2 === undefined && q.d2 === undefined;
  if (q.shape !== 'bar') return false;
  const b = { n: q.n2 as number, d: q.d2 as number };
  if (!isDrawable(b) || sameFraction(firstOf(q), b)) return false;
  return compareTypeOf(q) !== null;
}

/**
 * ENH-0049: always the bar, one fraction n/d in its simplest form with d from HUNDRED_DENOMS and
 * 1 to d - 1 (so 1..99 hundredths); one question has one form (75 % is only ever 3/4).
 */
function isHundredQuestion(q: Question): boolean {
  return (
    q.shape === 'bar' &&
    q.n2 === undefined &&
    q.d2 === undefined &&
    q.k === undefined &&
    q.blank === undefined &&
    (HUNDRED_DENOMS as readonly number[]).includes(q.d) &&
    between(q.n, 1, q.d - 1) &&
    gcd(q.n, q.d) === 1
  );
}

/** ENH-0049: a fraction the game offers for a percent or decimal (d goes into 100, 1..d - 1). */
export const isHundredFraction = (f: Fraction): boolean =>
  (HUNDRED_DENOMS as readonly number[]).includes(f.d) && between(f.n, 1, f.d - 1);

/**
 * A possible answer for `q`: a relation for half/compare; whole hundredths 1..99 for
 * toPercent/toDecimal; a fraction whose bottom goes into 100 for fromPercent/fromDecimal; for name a fraction with whole
 * numbers 1..MAX_PART (a swapped 8/3 or 4/1 is a real option); for pick a drawable picture.
 */
export function isValidChoice(q: Question, chosen: unknown): chosen is Choice {
  if (q.kind === 'half' || q.kind === 'compare') return isRelation(chosen);
  // ENH-0049: a percent or decimal is a whole number of hundredths, 1..99.
  if (answersInHundredths(q.kind)) return between(chosen, 1, 99);
  if (!chosen || typeof chosen !== 'object') return false;
  const f = chosen as Fraction;
  if (q.kind === 'pick') return isDrawable(f);
  if (q.kind === 'fromPercent' || q.kind === 'fromDecimal') return isHundredFraction(f);
  if (q.kind === 'equiv') {
    // A picture, or the hidden side completed: only the hidden number may differ.
    if (q.blank === 'pic') return isDrawable(f);
    if (q.blank === 'n') return between(f.n, 1, MAX_CHOICE) && f.d === scaledOf(q).d;
    return f.n === q.n && between(f.d, 1, MAX_CHOICE);
  }
  if (q.kind === 'simplify') return between(f.n, 1, MAX_CHOICE) && between(f.d, 1, MAX_CHOICE);
  return between(f.n, 1, MAX_PART) && between(f.d, 1, MAX_PART);
}

/**
 * Identity of a question on screen (`data-question`): `compare:bar:3/8:5/8`,
 * `equiv:pizza:2/4:k2:n`, `simplify:bar:6/8`.
 */
export function questionKey(q: Question): string {
  const base = `${q.kind}:${q.shape}:${q.n}/${q.d}`;
  if (q.kind === 'compare') return `${base}:${q.n2}/${q.d2}`;
  if (q.kind === 'equiv') return `${base}:k${q.k}:${q.blank}`;
  return base;
}

/** Identity of an option: a relation, `3/8`, or whole hundredths (`75`). */
export const choiceKey = (c: Choice): string =>
  typeof c === 'object' ? `${c.n}/${c.d}` : String(c);

/** The fraction the kid gets by swapping top and bottom (8/3 for 3/8). */
export const swapped = (f: Fraction): Fraction => ({ n: f.d, d: f.n });

export const isSwapped = (q: Question, chosen: Choice): boolean =>
  q.kind === 'name' && typeof chosen === 'object' && sameFraction(chosen, swapped(firstOf(q)));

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

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]!;

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ---- options ----

/**
 * 4 different fractions for a name question, exactly one right, none the same size as the
 * right one or as each other (2/4 is never offered for 1/2): the swapped fraction (8/3), the slices that are
 * not coloured (5/8), coloured to not coloured (3/5), one slice more or less, then the same
 * count over another cut. All in a shuffled order.
 */
export function nameOptions(f: Fraction, rng: Rng): Fraction[] {
  const candidates: Fraction[] = [
    swapped(f),
    ...shuffle(
      [
        { n: f.d - f.n, d: f.d },
        { n: f.n, d: f.d - f.n },
        { n: f.n + 1, d: f.d },
        { n: f.n - 1, d: f.d },
      ],
      rng,
    ),
    ...shuffle(
      DENOMS.map((d) => ({ n: f.n, d })),
      rng,
    ),
  ];
  return fill(f, candidates, rng, (c) => between(c.n, 1, MAX_PART) && between(c.d, 1, MAX_PART));
}

/**
 * 4 different pictures for a pick question, exactly one right, none the same size as the right
 * one: the slices not coloured (5/8), the same count cut differently (3/4, 3/10), one slice more
 * or less, all drawable with d from `denoms`.
 */
export function pickOptions(f: Fraction, denoms: readonly number[], rng: Rng): Fraction[] {
  const candidates: Fraction[] = [
    { n: f.d - f.n, d: f.d },
    ...shuffle(
      denoms.map((d) => ({ n: f.n, d })),
      rng,
    ).slice(0, 2),
    ...shuffle(
      [
        { n: f.n + 1, d: f.d },
        { n: f.n - 1, d: f.d },
      ],
      rng,
    ),
    ...shuffle(
      denoms.flatMap((d) => Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d }))),
      rng,
    ),
  ];
  return fill(f, candidates, rng, (c) => isDrawable(c) && denoms.includes(c.d));
}

function fill(
  right: Fraction,
  candidates: Fraction[],
  rng: Rng,
  ok: (f: Fraction) => boolean,
): Fraction[] {
  const out: Fraction[] = [right];
  for (const c of candidates) {
    if (out.length === OPTION_COUNT) break;
    // No two options the same size: 1/1 and 2/2 together, or 2/4 for 1/2, would confuse.
    if (!ok(c) || out.some((o) => sameValue(o, c))) continue;
    out.push(c);
  }
  return shuffle(out, rng);
}

/** The right one and up to 3 different wrong numbers (1..MAX_CHOICE), shuffled. */
function numberOptions(right: number, traps: number[], extras: number[], rng: Rng): number[] {
  const out = [right];
  for (const x of [...traps, ...shuffle(extras, rng)]) {
    if (out.length === OPTION_COUNT) break;
    if (between(x, 1, MAX_CHOICE) && !out.includes(x)) out.push(x);
  }
  return shuffle(out, rng);
}

/**
 * 4 answers for an equivalent-fraction question, exactly one right, each the hidden fraction
 * completed with a number (or a picture):
 * - "2/4 = ?/8": 4 (right), 6 (added 4 to the top as to the bottom), 2 (kept the top), 3, 5 ...;
 * - "3/? = 9/12": 4 (right), 6 (took 6 from the bottom as from the top), 12 (kept the bottom) ...;
 * - picture for 2/3: 4/6 (right), 2/6 (same top, finer cut), one slice more or less, the
 *   uncoloured slices, then any other drawable picture; none the same size as another.
 */
export function equivOptions(q: Question, rng: Rng): Fraction[] {
  const k = q.k ?? 1;
  const big = scaledOf(q);
  if (q.blank === 'n') {
    const xs = numberOptions(
      big.n,
      [q.n + (big.d - q.d), q.n],
      [big.n + 1, big.n - 1, big.n + k, big.d - big.n, q.n * (k + 1), big.n + 2],
      rng,
    );
    return xs.map((n) => ({ n, d: big.d }));
  }
  if (q.blank === 'd') {
    const xs = numberOptions(
      q.d,
      [big.d - (big.n - q.n), big.d],
      [q.d + 1, q.d - 1, q.d + 2, q.d * (k + 1), big.d - q.d],
      rng,
    );
    return xs.map((d) => ({ n: q.n, d }));
  }
  const candidates: Fraction[] = [
    { n: q.n, d: big.d },
    ...shuffle(
      [
        { n: big.n + 1, d: big.d },
        { n: big.n - 1, d: big.d },
        { n: big.d - big.n, d: big.d },
      ],
      rng,
    ),
    ...shuffle(
      DENOMS.flatMap((d) => Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d }))),
      rng,
    ),
  ];
  return fill(big, candidates, rng, isDrawable);
}

/**
 * 4 answers for "Write 6/8 in its simplest form": 3/4 (right), a non-simplest equivalent (12/16,
 * or 4/6 for 8/12: divided, but not far enough), "divided only the top" (3/8) and "divided only
 * the bottom" (6/4). Always 4 different fractions, exactly one in its simplest form and the
 * same size.
 */
export function simplifyOptions(f: Fraction, rng: Rng): Fraction[] {
  const g = gcd(f.n, f.d);
  const part = Array.from({ length: g - 2 }, (_, i) => i + 2).find((p) => g % p === 0);
  return shuffle(
    [
      simplest(f),
      part ? { n: f.n / part, d: f.d / part } : { n: f.n * 2, d: f.d * 2 },
      { n: f.n / g, d: f.d },
      { n: f.n, d: f.d / g },
    ],
    rng,
  );
}

/** "3/4" read as one number (34): the "write both digits" slip. None past 99. */
const glued = (f: Fraction): number => Number(`${f.n}${f.d}`);

/** The right one and up to 3 different wrong numbers of hundredths (1..99), shuffled. */
function hundredthOptions(right: number, traps: (number | null)[], rng: Rng): number[] {
  const extras = [10, -10, 5, -5, 20, -20, 1, -1, 25, -25].map((x) => right + x);
  const out = [right];
  for (const x of [...traps, ...shuffle(extras, rng)]) {
    if (out.length === OPTION_COUNT) break;
    if (between(x, 1, 99) && !out.includes(x)) out.push(x);
  }
  return shuffle(out, rng);
}

/**
 * ENH-0049: 4 answers for a percent or decimal question, exactly one right.
 * - "3/4 = ? %": 75 (right), 34 % (both digits), 3 % (just the top), 25 % (the rest) ...;
 * - "3/4 as a decimal": 0.75 (right), 0.34, 0.3 (top as tenths), 0.25 ...; 0.4 vs 0.04 and 0.07
 *   vs 0.7 (`slipOf`) first;
 * - "75 % = ?" or "0.4 = ?": the fraction (simplest form), on decimals the slip as hundredths
 *   (4/100 for 0.4), the rest (1/4), the same top over another bottom (3/5, 3/10), then other
 *   fractions near it. No two of the same size (4/10 is never next to 2/5).
 */
export function hundredOptions(q: Question, rng: Rng, denoms: readonly number[]): Choice[] {
  const f = firstOf(q);
  const h = hundredthsOf(f);
  if (q.kind === 'toPercent') return hundredthOptions(h, [glued(f), f.n, 100 - h], rng);
  if (q.kind === 'toDecimal') {
    return hundredthOptions(h, [slipOf(h), glued(f), f.n * 10, 100 - h], rng);
  }
  const slip = q.kind === 'fromDecimal' ? slipOf(h) : null;
  const near = shuffle([1, -1, 5, -5, 10, -10], rng).map((x) => ({ n: h + x, d: 100 }));
  const candidates: Fraction[] = [
    ...(slip === null ? [] : [{ n: slip, d: 100 }]),
    { n: f.d - f.n, d: f.d },
    ...shuffle(
      denoms.filter((d) => d !== f.d && d < 100).map((d) => ({ n: f.n, d })),
      rng,
    ),
    ...(f.d === 100 ? near : []),
    ...shuffle(
      denoms
        .filter((d) => d < 100)
        .flatMap((d) => Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d }))),
      rng,
    ),
  ];
  return fill(f, candidates, rng, isHundredFraction);
}

/** The options of `q` as the game shows them. */
export function makeOptions(q: Question, rng: Rng, denoms: readonly number[] = DENOMS): Choice[] {
  if (q.kind === 'half') return ['gt', 'lt', 'eq'];
  if (q.kind === 'compare') return ['gt', 'lt', 'eq'];
  if (q.kind === 'name') return nameOptions(firstOf(q), rng);
  if (q.kind === 'equiv') return equivOptions(q, rng);
  if (q.kind === 'simplify') return simplifyOptions(firstOf(q), rng);
  if (isHundredKind(q.kind)) return hundredOptions(q, rng, denoms);
  return pickOptions(firstOf(q), denoms, rng);
}

// ---- levels ----

type Maker = (rng: Rng) => Question;

const fractionFrom = (rng: Rng, denoms: readonly number[]): Fraction => {
  const d = pick(rng, denoms);
  return { n: int(rng, 1, d - 1), d };
};

const shapeAt = (i: number): Shape => SHAPES[i % SHAPES.length]!;

/** name/pick/half question makers; the shape alternates, so a round shows both. */
const simple =
  (kind: 'name' | 'pick' | 'half', denoms: readonly number[], shape: Shape): Maker =>
  (rng) => ({ kind, shape, ...fractionFrom(rng, denoms) });

/** Level 2 favours the new, finer cuts (6, 8, 10, 12). */
const BIG_DENOMS = [6, 8, 10, 12] as const;

const compareMakers: Record<CompareType, Maker> = {
  sameD: (rng) => {
    const d = pick(
      rng,
      DENOMS.filter((x) => x >= 3),
    );
    const n = int(rng, 1, d - 1);
    let n2 = int(rng, 1, d - 2);
    if (n2 >= n) n2 += 1;
    return { kind: 'compare', shape: 'bar', n, d, n2, d2: d };
  },
  sameN: (rng) => {
    const n = int(rng, 2, 5);
    const ds = shuffle(
      DENOMS.filter((d) => d > n),
      rng,
    );
    return { kind: 'compare', shape: 'bar', n, d: ds[0]!, n2: n, d2: ds[1]! };
  },
  unit: (rng) => {
    const ds = shuffle(DENOMS, rng);
    return { kind: 'compare', shape: 'bar', n: 1, d: ds[0]!, n2: 1, d2: ds[1]! };
  },
  halves: (rng) => {
    const ds = shuffle(
      DENOMS.filter((d) => d % 2 === 0),
      rng,
    );
    return { kind: 'compare', shape: 'bar', n: ds[0]! / 2, d: ds[0]!, n2: ds[1]! / 2, d2: ds[1]! };
  },
};

/** Every n/d and k the game asks on equiv: both n/d and nk/dk drawable (2/4 = 4/8, 5/6 = 10/12). */
export const EQUIV_BASES: readonly { n: number; d: number; k: number }[] = DENOMS.flatMap((d) =>
  Array.from({ length: MAX_FACTOR - MIN_FACTOR + 1 }, (_, i) => i + MIN_FACTOR)
    .filter((k) => (DENOMS as readonly number[]).includes(d * k))
    .flatMap((k) => Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d, k }))),
);

/** Every drawable fraction that is not yet in its simplest form (2/4, 6/8, 9/12 ...). */
export const SIMPLIFIABLE: readonly Fraction[] = DENOMS.flatMap((d) =>
  Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d })),
).filter((f) => gcd(f.n, f.d) > 1);

const equiv =
  (blank: Blank, shape: Shape): Maker =>
  (rng) => ({ kind: 'equiv', shape, ...pick(rng, EQUIV_BASES), blank });

const simplify =
  (shape: Shape): Maker =>
  (rng) => ({ kind: 'simplify', shape, ...pick(rng, SIMPLIFIABLE) });

/** ENH-0049: halves, quarters, fifths and tenths in simplest form (1/2, 1/4, 3/4, 1/5 ... 9/10). */
export const PERCENT_BASES: readonly Fraction[] = PERCENT_DENOMS.flatMap((d) =>
  Array.from({ length: d - 1 }, (_, i) => ({ n: i + 1, d })),
).filter((f) => gcd(f.n, f.d) === 1);

/** ENH-0049: hundredths that do not simplify (1/100, 3/100, 7/100 ... 99/100). */
export const HUNDREDTHS: readonly Fraction[] = Array.from({ length: 99 }, (_, i) => ({
  n: i + 1,
  d: 100,
})).filter((f) => gcd(f.n, f.d) === 1);

const hundred =
  (kind: HundredKind, pool: readonly Fraction[]): Maker =>
  (rng) => ({ kind, shape: 'bar', ...pick(rng, pool) });

/** Which makers fill a round on each level (10 each), and the cuts its pictures use. */
const LEVELS: Record<number, { makers: Maker[]; denoms: readonly number[] }> = {
  1: {
    denoms: SMALL_DENOMS,
    makers: [
      ...Array.from({ length: 5 }, (_, i) => simple('name', SMALL_DENOMS, shapeAt(i))),
      ...Array.from({ length: 5 }, (_, i) => simple('pick', SMALL_DENOMS, shapeAt(i + 1))),
    ],
  },
  2: {
    denoms: DENOMS,
    makers: [
      ...Array.from({ length: 3 }, (_, i) => simple('name', BIG_DENOMS, shapeAt(i))),
      ...Array.from({ length: 3 }, (_, i) => simple('pick', BIG_DENOMS, shapeAt(i + 1))),
      ...Array.from({ length: 4 }, (_, i) => simple('half', DENOMS, shapeAt(i))),
    ],
  },
  3: {
    denoms: DENOMS,
    makers: [
      compareMakers.sameD,
      compareMakers.sameD,
      compareMakers.sameD,
      compareMakers.sameN,
      compareMakers.sameN,
      compareMakers.sameN,
      compareMakers.unit,
      compareMakers.unit,
      compareMakers.unit,
      compareMakers.halves,
    ],
  },
  // ENH-0048: equal fractions, both ways to fill in and the picture.
  4: {
    denoms: DENOMS,
    makers: [
      ...Array.from({ length: 4 }, (_, i) => equiv('n', shapeAt(i))),
      ...Array.from({ length: 3 }, (_, i) => equiv('d', shapeAt(i + 1))),
      ...Array.from({ length: 3 }, (_, i) => equiv('pic', shapeAt(i))),
    ],
  },
  // ENH-0048: simplest form, plus one of each equal-fraction question to keep them fresh.
  5: {
    denoms: DENOMS,
    makers: [
      ...Array.from({ length: 7 }, (_, i) => simplify(shapeAt(i))),
      equiv('n', 'bar'),
      equiv('d', 'pizza'),
      equiv('pic', 'bar'),
    ],
  },
  // ENH-0049: fraction <-> percent, both ways.
  6: {
    denoms: PERCENT_DENOMS,
    makers: [
      ...Array.from({ length: 5 }, () => hundred('toPercent', PERCENT_BASES)),
      ...Array.from({ length: 5 }, () => hundred('fromPercent', PERCENT_BASES)),
    ],
  },
  // ENH-0049: decimals and percent mixed, 4 of the 10 in hundredths (7/100 = 0.07 = 7 %).
  7: {
    denoms: HUNDRED_DENOMS,
    makers: [
      hundred('toDecimal', PERCENT_BASES),
      hundred('toDecimal', PERCENT_BASES),
      hundred('toDecimal', HUNDREDTHS),
      hundred('fromDecimal', PERCENT_BASES),
      hundred('fromDecimal', PERCENT_BASES),
      hundred('fromDecimal', HUNDREDTHS),
      hundred('toPercent', PERCENT_BASES),
      hundred('toPercent', HUNDREDTHS),
      hundred('fromPercent', PERCENT_BASES),
      hundred('fromPercent', HUNDREDTHS),
    ],
  },
};

export function clampFractionLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/**
 * Identity of a question in a round, used by `makeRound` and by the server's duplicate check
 * (BUG-0039): a compare question and its mirror (5/8 vs 3/8) count as the same question, and
 * so do the forms of one equal-fraction pair (ENH-0048) and the 4 percent/decimal kinds of one
 * fraction (ENH-0049).
 */
export const roundKey = (q: Question): string => {
  // ENH-0048: "2/4 = ?/8", "?/4 = 4/8" and the picture for 2/4 (any shape) are one question.
  if (q.kind === 'equiv') return `equiv:${q.n}/${q.d}:${q.k}`;
  if (q.kind === 'simplify') return `simplify:${q.n}/${q.d}`;
  // ENH-0049: "3/4 = ? %", "75 % = ?", "3/4 as a decimal" and "0.75 = ?" give each other away.
  if (isHundredKind(q.kind)) return `hundred:${q.n}/${q.d}`;
  if (q.kind !== 'compare') return questionKey(q);
  const [a, b] = [`${q.n}/${q.d}`, `${q.n2}/${q.d2}`].sort();
  return `compare:${a}:${b}`;
};

/** A round of ROUND_LENGTH different questions for `level`, in a shuffled order. */
export function makeRound(level: number, rng: Rng): AskedQuestion[] {
  const { makers, denoms } = LEVELS[clampFractionLevel(level)]!;
  const keys = new Set<string>();
  const out: Question[] = [];
  for (const make of makers) {
    for (let tries = 0; tries < 200; tries++) {
      const q = make(rng);
      if (keys.has(roundKey(q))) continue;
      keys.add(roundKey(q));
      out.push(q);
      break;
    }
  }
  return shuffle(out, rng).map((q) => ({ ...q, options: makeOptions(q, rng, denoms) }));
}
