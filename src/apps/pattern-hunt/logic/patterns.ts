/**
 * Pattern hunt questions (ENH-0046). Pure, no DOM; used by the client (to make a round and
 * show it) and by the server (to check a result).
 *
 * A question is a few compact parameters; `termsOf(q)` gives the 5 terms the kid sees and
 * `nextOf(q)` the 6th, the answer. Nothing else is ever sent or trusted:
 *
 * | kind     | a            | b                | c        | terms                         |
 * |----------|--------------|------------------|----------|-------------------------------|
 * | `add`    | start        | jump d (1..25)   | -        | 4, 7, 10, 13, 16 -> 19        |
 * | `sub`    | start        | jump d (1..25)   | -        | 50, 45, 40, 35, 30 -> 25      |
 * | `mul`    | start (>= 1) | factor (2 or 3)  | -        | 3, 6, 12, 24, 48 -> 96        |
 * | `half`   | start (k×32) | 0                | -        | 96, 48, 24, 12, 6 -> 3        |
 * | `square` | first n 1..6 | 0                | -        | 1, 4, 9, 16, 25 -> 36         |
 * | `alt`    | start        | up a (2..10)     | down < a | 10, 15, 13, 18, 16 -> 21      |
 * | `grow`   | start 1..20  | first jump 1..5  | -        | 3, 4, 6, 9, 13 -> 18          |
 * | `fib`    | first 1..5   | second 1..5      | -        | 2, 3, 5, 8, 13 -> 21          |
 * | `dbl1`   | start 0..30  | 0                | -        | 1, 3, 7, 15, 31 -> 63         |
 * | `shape`  | period 2..4  | block index      | -        | ▲●●▲● -> ●  (shape indexes)   |
 *
 * Every number the game shows or accepts is a whole number 0..MAX_TERM. Parameters a kind does
 * not use must be 0 (and `c` absent), so one question has exactly one form: "the same question
 * twice" cannot be hidden behind a junk parameter.
 *
 * Note: the item also listed "×10"; five terms of ×10 plus the answer cannot stay within 1000
 * (1, 10, 100, 1000, 10000), so slice 1 asks ×2 and ×3 only.
 */

export const KINDS = [
  'add',
  'sub',
  'mul',
  'half',
  'square',
  'alt',
  'grow',
  'fib',
  'dbl1',
  'shape',
] as const;
export type Kind = (typeof KINDS)[number];

export interface Pattern {
  kind: Kind;
  a: number;
  b: number;
  c?: number;
}

export interface Question extends Pattern {
  /** 4 different answers, one right: numbers ascending, or the shape indexes 0..3. */
  options: number[];
}

/** Questions in a round. */
export const ROUND_LENGTH = 10;
/** Answer buttons per question. */
export const OPTION_COUNT = 4;
/** Terms shown before the "?". */
export const SHOWN = 5;
/** Every number shown or chosen is 0..MAX_TERM (slice 1). */
export const MAX_TERM = 1000;
/** Level 5 (mixed and tricky) is the top of slice 1. */
export const MAX_LEVEL = 5;
/** The biggest jump of `add` and `sub`. */
export const MAX_STEP = 25;
/** The factors of `mul`. */
export const FACTORS = [2, 3] as const;
/** The biggest jump of `alt`. */
export const MAX_ALT = 10;

// ---- shapes ----

/** Shape indexes, also the answer the client sends for a shape question. */
export const SHAPES = ['circle', 'square', 'triangle', 'star'] as const;
export type ShapeName = (typeof SHAPES)[number];

/** The repeating part of `block` repeated over `length` places. */
const repeatBlock = (block: readonly number[], length: number) =>
  Array.from({ length }, (_, i) => block[i % block.length]!);

/**
 * Every allowed repeating block for a period (2..4), in a fixed order; a shape question sends
 * an index into this table, never shapes of its own. A block uses 2 or more shapes, and the
 * 5 shapes the kid sees fit no shorter period, so the next shape is never a matter of opinion
 * (a block such as ▲●▲● is left out: it is really "every 2").
 */
export const SHAPE_BLOCKS: Readonly<Record<number, readonly (readonly number[])[]>> = (() => {
  const table: Record<number, number[][]> = {};
  for (const period of [2, 3, 4]) {
    const blocks: number[][] = [];
    const total = SHAPES.length ** period;
    for (let n = 0; n < total; n++) {
      const block = Array.from(
        { length: period },
        (_, i) => Math.floor(n / SHAPES.length ** i) % SHAPES.length,
      );
      if (new Set(block).size < 2) continue;
      const shown = repeatBlock(block, SHOWN);
      const shorter = Array.from({ length: period - 1 }, (_, i) => i + 1).some((p) =>
        shown.every((s, i) => i < p || s === shown[i - p]),
      );
      if (!shorter) blocks.push(block);
    }
    table[period] = blocks;
  }
  return table;
})();

export const MIN_PERIOD = 2;
export const MAX_PERIOD = 4;

// ---- terms ----

/** The 6 terms of `q`: the 5 shown and the answer. */
export function sequenceOf(q: Pattern): number[] {
  const { a, b } = q;
  const c = q.c ?? 0;
  const n = SHOWN + 1;
  const out: number[] = [];
  switch (q.kind) {
    case 'add':
      for (let i = 0; i < n; i++) out.push(a + i * b);
      break;
    case 'sub':
      for (let i = 0; i < n; i++) out.push(a - i * b);
      break;
    case 'mul':
      for (let i = 0, t = a; i < n; i++, t *= b) out.push(t);
      break;
    case 'half':
      for (let i = 0, t = a; i < n; i++, t /= 2) out.push(t);
      break;
    case 'square':
      for (let i = 0; i < n; i++) out.push((a + i) * (a + i));
      break;
    case 'alt':
      for (let i = 0, t = a; i < n; i++) {
        out.push(t);
        t += i % 2 === 0 ? b : -c;
      }
      break;
    case 'grow':
      for (let i = 0, t = a; i < n; i++) {
        out.push(t);
        t += b + i;
      }
      break;
    case 'fib':
      out.push(a, b);
      while (out.length < n) out.push(out[out.length - 1]! + out[out.length - 2]!);
      break;
    case 'dbl1':
      for (let i = 0, t = a; i < n; i++, t = t * 2 + 1) out.push(t);
      break;
    case 'shape':
      return repeatBlock(SHAPE_BLOCKS[a]?.[b] ?? [], n);
  }
  return out;
}

/** The 5 terms the kid sees. */
export const termsOf = (q: Pattern): number[] => sequenceOf(q).slice(0, SHOWN);
/** What comes next: the right answer. */
export const nextOf = (q: Pattern): number => sequenceOf(q)[SHOWN]!;

const between = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;

/** The params this kind does not use are 0 (and `c` is only used by `alt`). */
function unusedAreZero(q: Pattern, usesB: boolean): boolean {
  if (q.kind !== 'alt' && q.c !== undefined) return false;
  return usesB || q.b === 0;
}

/**
 * A question the game can ask (slice 1). Bounds every parameter per kind, and every term and
 * the answer to whole numbers 0..MAX_TERM. Shapes: period 2..4 and a block from SHAPE_BLOCKS.
 */
export function isValidQuestion(q: Pattern): boolean {
  if (!KINDS.includes(q.kind)) return false;
  if (!between(q.a, 0, MAX_TERM) || !between(q.b, 0, MAX_TERM)) return false;
  if (q.c !== undefined && !between(q.c, 0, MAX_TERM)) return false;
  let ok: boolean;
  switch (q.kind) {
    case 'add':
    case 'sub':
      ok = between(q.b, 1, MAX_STEP) && unusedAreZero(q, true);
      break;
    case 'mul':
      ok = q.a >= 1 && FACTORS.some((f) => f === q.b) && unusedAreZero(q, true);
      break;
    case 'half':
      ok = q.a >= 32 && q.a % 32 === 0 && unusedAreZero(q, false);
      break;
    case 'square':
      ok = between(q.a, 1, 6) && unusedAreZero(q, false);
      break;
    case 'alt':
      ok = between(q.b, 2, MAX_ALT) && between(q.c, 1, q.b - 1);
      break;
    case 'grow':
      ok = between(q.a, 1, 20) && between(q.b, 1, 5) && unusedAreZero(q, true);
      break;
    case 'fib':
      ok = between(q.a, 1, 5) && between(q.b, 1, 5) && unusedAreZero(q, true);
      break;
    case 'dbl1':
      ok = between(q.a, 0, 30) && unusedAreZero(q, false);
      break;
    case 'shape':
      return (
        between(q.a, MIN_PERIOD, MAX_PERIOD) &&
        between(q.b, 0, (SHAPE_BLOCKS[q.a]?.length ?? 0) - 1) &&
        q.c === undefined
      );
    default:
      return false;
  }
  return ok && sequenceOf(q).every((t) => between(t, 0, MAX_TERM));
}

/** A valid answer for `q`: a shape index for shapes, else a number 0..MAX_TERM. */
export const isValidChoice = (q: Pattern, chosen: number): boolean =>
  between(chosen, 0, q.kind === 'shape' ? SHAPES.length - 1 : MAX_TERM);

/** Identity of a question in a round: no question twice. */
export const patternKey = (q: Pattern): string =>
  `${q.kind}:${q.a}:${q.b}${q.c === undefined ? '' : `:${q.c}`}`;

/** The jump from term i to term i + 1 (i = 0..4; 4 is the missing jump). */
export function jumpsOf(q: Pattern): number[] {
  const s = sequenceOf(q);
  return s.slice(1).map((t, i) => t - s[i]!);
}

/**
 * The value a kid gets with the most common wrong rule, or null:
 * - `mul`, `dbl1`: added the last jump instead of multiplying (48 + 24 instead of 48 × 2);
 * - `alt`, `grow`: did the last jump again (−2 again, +4 again).
 */
export function wrongRuleValue(q: Pattern): { value: number; kind: 'added' | 'repeated' } | null {
  const s = termsOf(q);
  const last = s[SHOWN - 1]!;
  const lastJump = last - s[SHOWN - 2]!;
  if (q.kind === 'mul' || q.kind === 'dbl1') return { value: last + lastJump, kind: 'added' };
  if (q.kind === 'alt' || q.kind === 'grow') return { value: last + lastJump, kind: 'repeated' };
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

/** A whole number lo..hi. */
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

// ---- levels ----

/** One random question of `kind` as a level asks it (always valid). */
type Maker = (rng: Rng) => Pattern;

const makers = {
  /** Level 1: +1..+10 from 0..50 (all terms <= 100). */
  countUp: (rng) => ({ kind: 'add', a: int(rng, 0, 50), b: int(rng, 1, 10) }),
  /** Level 2: +2..+25 from 0..100. */
  up: (rng) => ({ kind: 'add', a: int(rng, 0, 100), b: int(rng, 2, MAX_STEP) }),
  /** Level 2: −2..−25, never below 0. */
  down: (rng) => {
    const d = int(rng, 2, MAX_STEP);
    return { kind: 'sub', a: SHOWN * d + int(rng, 0, 50), b: d };
  },
  /** Level 3: ×2 (start 1..31) or ×3 (start 1..4), within 1000. */
  mul: (rng) => {
    const f = pick(rng, FACTORS);
    return { kind: 'mul', a: int(rng, 1, Math.floor(MAX_TERM / f ** SHOWN)), b: f };
  },
  /** Level 3: halving from an even start that stays whole: 32 × 1..31. */
  half: (rng) => ({ kind: 'half', a: 32 * int(rng, 1, 31), b: 0 }),
  square: (rng) => ({ kind: 'square', a: int(rng, 1, 6), b: 0 }),
  /** Level 4: +a, −b with a > b. */
  alt: (rng) => {
    const up = int(rng, 2, MAX_ALT);
    return { kind: 'alt', a: int(rng, 0, 40), b: up, c: int(rng, 1, up - 1) };
  },
  grow: (rng) => ({ kind: 'grow', a: int(rng, 1, 20), b: int(rng, 1, 5) }),
  fib: (rng) => ({ kind: 'fib', a: int(rng, 1, 5), b: int(rng, 1, 5) }),
  dbl1: (rng) => ({ kind: 'dbl1', a: int(rng, 1, 20), b: 0 }),
  shape23: (rng) => shapeOf(rng, int(rng, 2, 3)),
  shape34: (rng) => shapeOf(rng, int(rng, 3, 4)),
} satisfies Record<string, Maker>;

function shapeOf(rng: Rng, period: number): Pattern {
  return { kind: 'shape', a: period, b: int(rng, 0, SHAPE_BLOCKS[period]!.length - 1) };
}

/** Shape questions in a level-1 or level-2 round. */
export const SHAPES_PER_ROUND = 3;

/**
 * Which makers fill a round on each level: `fixed` are asked first (in that number), the rest
 * of the round comes from `mix` taking turns.
 */
const LEVELS: Record<number, { fixed: Maker[]; mix: Maker[] }> = {
  1: { fixed: Array(SHAPES_PER_ROUND).fill(makers.shape23), mix: [makers.countUp] },
  2: { fixed: Array(SHAPES_PER_ROUND).fill(makers.shape34), mix: [makers.up, makers.down] },
  3: { fixed: [], mix: [makers.mul, makers.half, makers.mul, makers.square] },
  4: { fixed: [], mix: [makers.alt, makers.grow] },
  5: {
    fixed: [makers.fib, makers.fib, makers.dbl1, makers.dbl1, makers.shape34],
    mix: [makers.up, makers.down, makers.mul, makers.half, makers.square, makers.alt, makers.grow],
  },
};

export function clampPatternLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/**
 * 4 different answers for `q`, one right. Shapes: all 4 shapes in a fixed order. Numbers,
 * ascending, all 0..MAX_TERM: the wrong-rule value, the last jump off by one, the last term
 * repeated, then near misses (±1, ±2, ±10, ...).
 */
export function makeOptions(q: Pattern, rng: Rng): number[] {
  if (q.kind === 'shape') return SHAPES.map((_, i) => i);
  const answer = nextOf(q);
  const terms = termsOf(q);
  const last = terms[SHOWN - 1]!;
  const jump = answer - last;
  const wrong = wrongRuleValue(q)?.value;
  const firstPicks = [
    ...(wrong === undefined ? [] : [wrong]),
    ...shuffle([last + jump + 1, last + jump - 1, last], rng),
  ];
  const near = shuffle(
    [1, -1, 2, -2, 3, -3, 10, -10, 5, -5].map((d) => answer + d),
    rng,
  );
  const picked = new Set([answer]);
  for (const n of [...firstPicks, ...near]) {
    if (picked.size === OPTION_COUNT) break;
    if (between(n, 0, MAX_TERM)) picked.add(n);
  }
  // Only reachable for tiny answers near 0 and 1000 together, which no question has.
  for (let n = 0; picked.size < OPTION_COUNT; n++) picked.add(n);
  return [...picked].sort((x, y) => x - y);
}

/** A round of ROUND_LENGTH different questions for `level`, in a shuffled order. */
export function makeRound(level: number, rng: Rng): Question[] {
  const { fixed, mix } = LEVELS[clampPatternLevel(level)]!;
  const keys = new Set<string>();
  const out: Pattern[] = [];
  const add = (make: Maker) => {
    // Small pools (squares) can repeat: try again a few times, then take the next maker.
    for (let tries = 0; tries < 50; tries++) {
      const q = make(rng);
      if (!keys.has(patternKey(q))) {
        keys.add(patternKey(q));
        out.push(q);
        return true;
      }
    }
    return false;
  };
  for (const make of fixed) add(make);
  const order = shuffle(mix, rng);
  for (let i = 0; out.length < ROUND_LENGTH; i++) add(order[i % order.length]!);
  return shuffle(out, rng).map((q) => ({ ...q, options: makeOptions(q, rng) }));
}
