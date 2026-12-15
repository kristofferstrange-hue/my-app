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
 *
 * A half or compare answer is `'gt' | 'lt' | 'eq'`: `gt` = more than half / the first is bigger,
 * `lt` = less than half / the second is bigger, `eq` = exactly half / they are the same.
 *
 * Fractions are compared with whole numbers only (cross-multiplication), never floats.
 * "Name it" needs the exact n/d: 2 of 4 slices is 2/4, not 1/2 (equivalence is ENH-0048).
 */

export const KINDS = ['name', 'pick', 'half', 'compare'] as const;
export type Kind = (typeof KINDS)[number];

export const SHAPES = ['pizza', 'bar'] as const;
export type Shape = (typeof SHAPES)[number];

/** Every pizza or bar is cut into one of these numbers of equal slices. */
export const DENOMS = [2, 3, 4, 5, 6, 8, 10, 12] as const;
/** Level 1 cuts only into 2 to 6 slices. */
export const SMALL_DENOMS = [2, 3, 4, 5, 6] as const;
/** The biggest number in any fraction the game shows (a swapped 12/1 included). */
export const MAX_PART = 12;

export const RELATIONS = ['gt', 'lt', 'eq'] as const;
export type Relation = (typeof RELATIONS)[number];

export interface Fraction {
  n: number;
  d: number;
}

/** The parameters of one question. `n2`/`d2` only for `compare`. */
export interface Question {
  kind: Kind;
  shape: Shape;
  n: number;
  d: number;
  n2?: number;
  d2?: number;
}

export type Choice = Fraction | Relation;

export interface AskedQuestion extends Question {
  /** name/pick: 4 different fractions; half/compare: the 3 relations in a fixed order. */
  options: Choice[];
}

/** Questions in a round. */
export const ROUND_LENGTH = 10;
/** Answer buttons on a name or pick question. */
export const OPTION_COUNT = 4;
/** Level 3 (compare) is the top of slice 1; ENH-0048/0049 add levels 4-7. */
export const MAX_LEVEL = 3;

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

/** The right answer of `q`. */
export function answerOf(q: Question): Choice {
  switch (q.kind) {
    case 'name':
    case 'pick':
      return firstOf(q);
    case 'half':
      return compareFractions(firstOf(q), HALF);
    case 'compare':
      return compareFractions(firstOf(q), secondOf(q));
  }
}

/** Is `chosen` the right answer of `q`? Exact n/d for name and pick. */
export function isRightChoice(q: Question, chosen: Choice): boolean {
  const answer = answerOf(q);
  if (typeof answer === 'string' || typeof chosen === 'string') return answer === chosen;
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
  if (!isDrawable(firstOf(q))) return false;
  if (q.kind !== 'compare') return q.n2 === undefined && q.d2 === undefined;
  if (q.shape !== 'bar') return false;
  const b = { n: q.n2 as number, d: q.d2 as number };
  if (!isDrawable(b) || sameFraction(firstOf(q), b)) return false;
  return compareTypeOf(q) !== null;
}

/**
 * A possible answer for `q`: a relation for half/compare; for name a fraction with whole
 * numbers 1..MAX_PART (a swapped 8/3 or 4/1 is a real option); for pick a drawable picture.
 */
export function isValidChoice(q: Question, chosen: unknown): chosen is Choice {
  if (q.kind === 'half' || q.kind === 'compare') return isRelation(chosen);
  if (!chosen || typeof chosen !== 'object') return false;
  const f = chosen as Fraction;
  if (q.kind === 'pick') return isDrawable(f);
  return between(f.n, 1, MAX_PART) && between(f.d, 1, MAX_PART);
}

/** Identity of a question in a round: no question twice. */
export const questionKey = (q: Question): string =>
  `${q.kind}:${q.shape}:${q.n}/${q.d}${q.kind === 'compare' ? `:${q.n2}/${q.d2}` : ''}`;

/** Identity of an option (a fraction or a relation). */
export const choiceKey = (c: Choice): string => (typeof c === 'string' ? c : `${c.n}/${c.d}`);

/** The fraction the kid gets by swapping top and bottom (8/3 for 3/8). */
export const swapped = (f: Fraction): Fraction => ({ n: f.d, d: f.n });

export const isSwapped = (q: Question, chosen: Choice): boolean =>
  q.kind === 'name' && typeof chosen !== 'string' && sameFraction(chosen, swapped(firstOf(q)));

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

/** The options of `q` as the game shows them. */
export function makeOptions(q: Question, rng: Rng, denoms: readonly number[] = DENOMS): Choice[] {
  if (q.kind === 'half') return ['gt', 'lt', 'eq'];
  if (q.kind === 'compare') return ['gt', 'lt', 'eq'];
  if (q.kind === 'name') return nameOptions(firstOf(q), rng);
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
};

export function clampFractionLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/**
 * Identity of a question in a round, used by `makeRound` and by the server's duplicate check
 * (BUG-0039): a compare question and its mirror (5/8 vs 3/8) count as the same question.
 */
export const roundKey = (q: Question): string => {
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
