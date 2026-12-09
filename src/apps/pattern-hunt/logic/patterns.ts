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
 * | `shape2` | shape period | colour period    | blocks   | ▲● shapes, red blue green ... |
 *
 * `shape2` (ENH-0047, level 6 "detective"): the shape repeats every `a` (2..3) and the colour
 * every `b` (2..4, never `a`), each on its own. `c` picks both blocks at once:
 * `c = shapeBlock × COLOUR_BLOCKS[b].length + colourBlock`. A term is a token
 * `shape × COLOURS.length + colour` (0..15). A question uses at most 3 colours and each colour
 * gets its own fill style (solid, striped, outline, in the order the colours first appear), so
 * the pattern never depends on colour alone.
 *
 * Missing term (ENH-0047): a number kind may carry `gap`, the index (0-based) of the hidden term
 * among the 6. Without `gap` the hidden term is the last one (index 5, "what comes next?"); the
 * game asks `gap` 1..3 only (2..3 for `fib`, whose second term is a start value, not made from
 * the terms before it), so a present `gap` must be one of those.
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
  'shape2',
] as const;
export type Kind = (typeof KINDS)[number];

export interface Pattern {
  kind: Kind;
  a: number;
  b: number;
  c?: number;
  /** Number kinds only: the hidden term (1..3); absent = the next term (index 5). */
  gap?: number;
}

/** Kinds whose terms are pictures (shape or token indexes), not numbers. */
export const isPictureKind = (kind: Kind): boolean => kind === 'shape' || kind === 'shape2';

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
/** Level 6 (detective, ENH-0047) is the top. A release before it clamps a stored 6 to 5. */
export const MAX_LEVEL = 6;
/** The hidden term when a question has no `gap`: the next one. */
export const NEXT_GAP = SHOWN;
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

type BlockTable = Readonly<Record<number, readonly (readonly number[])[]>>;

/**
 * Every repeating block of `values` things for periods 2..4 that uses 2..`maxDifferent` of
 * them and whose 5 shown terms fit no shorter period, in a fixed order.
 */
function blockTable(values: number, maxDifferent: number): BlockTable {
  const table: Record<number, number[][]> = {};
  for (const period of [2, 3, 4]) {
    const blocks: number[][] = [];
    const total = values ** period;
    for (let n = 0; n < total; n++) {
      const block = Array.from({ length: period }, (_, i) => Math.floor(n / values ** i) % values);
      const different = new Set(block).size;
      if (different < 2 || different > maxDifferent) continue;
      const shown = repeatBlock(block, SHOWN);
      const shorter = Array.from({ length: period - 1 }, (_, i) => i + 1).some((p) =>
        shown.every((s, i) => i < p || s === shown[i - p]),
      );
      if (!shorter) blocks.push(block);
    }
    table[period] = blocks;
  }
  return table;
}

/**
 * Every allowed repeating block for a period (2..4), in a fixed order; a shape question sends
 * an index into this table, never shapes of its own. A block uses 2 or more shapes, and the
 * 5 shapes the kid sees fit no shorter period, so the next shape is never a matter of opinion
 * (a block such as ▲●▲● is left out: it is really "every 2").
 */
export const SHAPE_BLOCKS: BlockTable = blockTable(SHAPES.length, SHAPES.length);

// ---- shape and colour (ENH-0047) ----

/** Colour indexes of a `shape2` token. */
export const COLOURS = ['red', 'blue', 'green', 'yellow'] as const;
export type ColourName = (typeof COLOURS)[number];
/** Fill styles: a colour's fill is fixed within one question, so colour is never the only clue. */
export const FILLS = ['solid', 'striped', 'outline'] as const;
export type FillName = (typeof FILLS)[number];

/** Colour blocks: like SHAPE_BLOCKS over the 4 colours, but at most 3 colours (one per fill). */
export const COLOUR_BLOCKS: BlockTable = blockTable(COLOURS.length, FILLS.length);

/** Shape periods and colour periods of `shape2`. */
export const SHAPE2_SHAPE_PERIODS = [2, 3] as const;
export const SHAPE2_COLOUR_PERIODS = [2, 3, 4] as const;

/** How many `c` values a `shape2` question with these periods has. */
export const shape2Count = (shapePeriod: number, colourPeriod: number): number =>
  (SHAPE_BLOCKS[shapePeriod]?.length ?? 0) * (COLOUR_BLOCKS[colourPeriod]?.length ?? 0);

/** The biggest `c` any question can have (a `shape2` index can be above MAX_TERM). */
export const MAX_PARAM = Math.max(
  MAX_TERM,
  ...SHAPE2_SHAPE_PERIODS.flatMap((p1) =>
    SHAPE2_COLOUR_PERIODS.map((p2) => shape2Count(p1, p2) - 1),
  ),
);

/** A `shape2` token: which shape and which colour. */
export const tokenOf = (shape: number, colour: number): number => shape * COLOURS.length + colour;
export const shapeOfToken = (token: number): number => Math.floor(token / COLOURS.length);
export const colourOfToken = (token: number): number => token % COLOURS.length;

/** The shape block and the colour block of a `shape2` question. */
export function shape2Blocks(q: Pattern): {
  shapes: readonly number[];
  colours: readonly number[];
} {
  const colourBlocks = COLOUR_BLOCKS[q.b] ?? [];
  const c = q.c ?? 0;
  const n = colourBlocks.length;
  return {
    shapes: (n > 0 && SHAPE_BLOCKS[q.a]?.[Math.floor(c / n)]) || [],
    colours: (n > 0 && colourBlocks[c % n]) || [],
  };
}

/**
 * The fill of each colour in a `shape2` question (index = colour, -1 = colour not used): the
 * first colour in the block is solid, the second striped, the third outline.
 */
export function fillsOf(q: Pattern): number[] {
  const fills = COLOURS.map(() => -1);
  let next = 0;
  for (const colour of shape2Blocks(q).colours) if (fills[colour] === -1) fills[colour] = next++;
  return fills;
}

export const MIN_PERIOD = 2;
export const MAX_PERIOD = 4;

// ---- terms ----

/** The 6 terms of `q`: the 5 shown and the hidden one (the answer, at `gapOf(q)`). */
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
    case 'shape2': {
      const { shapes, colours } = shape2Blocks(q);
      if (shapes.length === 0 || colours.length === 0) return [];
      return Array.from({ length: n }, (_, i) =>
        tokenOf(shapes[i % shapes.length]!, colours[i % colours.length]!),
      );
    }
  }
  return out;
}

/** The index of the hidden term: `gap`, or the next term (5). */
export const gapOf = (q: Pattern): number => q.gap ?? NEXT_GAP;

/** The 6 places in order, the hidden one as null. */
export const slotsOf = (q: Pattern): (number | null)[] =>
  sequenceOf(q).map((t, i) => (i === gapOf(q) ? null : t));

/** The 5 terms the kid sees, in order (without the hidden one). */
export const termsOf = (q: Pattern): number[] => sequenceOf(q).filter((_, i) => i !== gapOf(q));
/** The hidden term: the right answer ("what comes next" or "what is missing"). */
export const nextOf = (q: Pattern): number => sequenceOf(q)[gapOf(q)]!;

const between = (n: unknown, lo: number, hi: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi;

/** The params this kind does not use are 0 (and `c` is only used by `alt`). */
function unusedAreZero(q: Pattern, usesB: boolean): boolean {
  if (q.kind !== 'alt' && q.c !== undefined) return false;
  return usesB || q.b === 0;
}

/** The hidden terms the game asks for a number kind (besides the next one). */
export const gapsFor = (kind: Kind): readonly number[] => {
  if (isPictureKind(kind)) return [];
  return kind === 'fib' ? [2, 3] : [1, 2, 3];
};

/**
 * A question the game can ask. Bounds every parameter per kind, and every term and the answer
 * to whole numbers 0..MAX_TERM. Shapes: period 2..4 and a block from SHAPE_BLOCKS. `shape2`:
 * periods from SHAPE2_*_PERIODS (different) and `c` below `shape2Count`. `gap`: absent, or
 * one of `gapsFor(kind)`.
 */
export function isValidQuestion(q: Pattern): boolean {
  if (!KINDS.includes(q.kind)) return false;
  if (!between(q.a, 0, MAX_TERM) || !between(q.b, 0, MAX_TERM)) return false;
  if (q.gap !== undefined && !gapsFor(q.kind).includes(q.gap)) return false;
  if (q.kind === 'shape2') {
    return (
      SHAPE2_SHAPE_PERIODS.some((p) => p === q.a) &&
      SHAPE2_COLOUR_PERIODS.some((p) => p === q.b) &&
      q.a !== q.b &&
      between(q.c, 0, shape2Count(q.a, q.b) - 1)
    );
  }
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

/** The biggest answer per kind: a shape index, a token index, else a number. */
const maxChoice = (q: Pattern): number => {
  if (q.kind === 'shape') return SHAPES.length - 1;
  if (q.kind === 'shape2') return SHAPES.length * COLOURS.length - 1;
  return MAX_TERM;
};

/** A valid answer for `q`: a shape index, a token index for `shape2`, else 0..MAX_TERM. */
export const isValidChoice = (q: Pattern, chosen: number): boolean =>
  between(chosen, 0, maxChoice(q));

/** Identity of a question in a round: no question twice. "add:4:3", "alt:10:5:2@3" (gap 3). */
export const patternKey = (q: Pattern): string =>
  `${q.kind}:${q.a}:${q.b}${q.c === undefined ? '' : `:${q.c}`}${
    q.gap === undefined ? '' : `@${q.gap}`
  }`;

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
  // Only "what comes next" has a "last jump"; a gap question has none.
  if (q.gap !== undefined) return null;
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
  /** Level 6: shape every 2..3, colour every 2..4 (another period). */
  shape2: (rng) => {
    const a = pick(rng, SHAPE2_SHAPE_PERIODS);
    const b = pick(
      rng,
      SHAPE2_COLOUR_PERIODS.filter((p) => p !== a),
    );
    return { kind: 'shape2', a, b, c: int(rng, 0, shape2Count(a, b) - 1) };
  },
} satisfies Record<string, Maker>;

/** The same question as `make` gives, with a term in the middle hidden (level 6). */
const withGap =
  (make: Maker): Maker =>
  (rng) => {
    const q = make(rng);
    return { ...q, gap: pick(rng, gapsFor(q.kind)) };
  };

function shapeOf(rng: Rng, period: number): Pattern {
  return { kind: 'shape', a: period, b: int(rng, 0, SHAPE_BLOCKS[period]!.length - 1) };
}

/** Shape questions in a level-1 or level-2 round. */
export const SHAPES_PER_ROUND = 3;
/** Shape-and-colour questions in a level-6 round. */
export const SHAPE2_PER_ROUND = 3;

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
  /** Detective (ENH-0047): shape and colour, and a missing term of every number kind. */
  6: {
    fixed: Array(SHAPE2_PER_ROUND).fill(makers.shape2),
    mix: [
      makers.up,
      makers.down,
      makers.mul,
      makers.half,
      makers.square,
      makers.alt,
      makers.grow,
      makers.fib,
      makers.dbl1,
    ].map(withGap),
  },
};

export function clampPatternLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/**
 * 4 different answers for `q`, one right. Shapes: all 4 shapes in a fixed order. `shape2`, by
 * token: the answer, the right shape in another colour of the question, the right colour on
 * another shape of the question, and both wrong (so a kid who watches one row only is caught).
 * Numbers, ascending, all 0..MAX_TERM: the wrong-rule value, the jump into the hidden term off
 * by one, the term before it repeated, then near misses (±1, ±2, ±10, ...).
 */
export function makeOptions(q: Pattern, rng: Rng): number[] {
  if (q.kind === 'shape') return SHAPES.map((_, i) => i);
  if (q.kind === 'shape2') {
    const answer = nextOf(q);
    const { shapes, colours } = shape2Blocks(q);
    const shape = shapeOfToken(answer);
    const colour = colourOfToken(answer);
    const otherShape = pick(
      rng,
      [...new Set(shapes)].filter((s) => s !== shape),
    );
    const otherColour = pick(
      rng,
      [...new Set(colours)].filter((c) => c !== colour),
    );
    return [
      answer,
      tokenOf(shape, otherColour),
      tokenOf(otherShape, colour),
      tokenOf(otherShape, otherColour),
    ].sort((x, y) => x - y);
  }
  const answer = nextOf(q);
  const last = sequenceOf(q)[gapOf(q) - 1]!;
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
