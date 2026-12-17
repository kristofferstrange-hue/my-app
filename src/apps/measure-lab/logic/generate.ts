import {
  dimensionOf,
  factorOf,
  hasAtMostDecimals,
  hundredthsOf,
  isDecimal,
  isMixed,
  isUnit,
  metricSteps,
  mixedParts,
  pow10,
  type Amount,
  type Dimension,
  type Unit,
} from './units';

/**
 * Measuring lab questions (ENH-0058). Pure, no DOM; used by the client (to make a round and show
 * it) and by the server (to check a result). Whole numbers only: every amount is `{base, unit}`
 * (see `units.ts`), so the server rebuilds every answer from integers.
 *
 * | kind      | level | shown                        | answers                          | right        |
 * |-----------|-------|------------------------------|----------------------------------|--------------|
 * | `convert` | 1-3   | `3 m = ? cm` (`q`, `to`)     | 4 amounts in `to` (as base)      | `q.base`     |
 * | `compare` | 4     | `0,8 kg` or `750 g` (`q`, `b`)| left / right / the same          | bases        |
 * | `time`    | 5     | `2 h 15 min = ? min`         | 4 amounts in `to` (as base)      | `q.base`     |
 *
 * Levels: 1 length (m, cm, mm, whole numbers); 2 mass and volume (kg, g; l, dl, ml, whole
 * numbers); 3 decimals (km and dm, cl added; the question or the answer has a decimal comma);
 * 4 compare two amounts of the same kind; 5 time (h, min, s and the mixed forms).
 *
 * A question is valid when some level can ask it; a round is valid when ONE level can ask all
 * 10 questions and every chosen answer is an amount that level can show (`roundLevel`).
 */

export const KINDS = ['convert', 'compare', 'time'] as const;
export type Kind = (typeof KINDS)[number];

export const SIDES = ['left', 'right', 'same'] as const;
export type Side = (typeof SIDES)[number];

/** The parameters of one question. `to` for convert/time, `b` (the right amount) for compare. */
export interface Question {
  kind: Kind;
  q: Amount;
  to?: Unit;
  b?: Amount;
}

/** A convert/time answer is an amount in `to`, carried as its base; compare: a side. */
export type Choice = number | Side;

export interface AskedQuestion extends Question {
  /** convert/time: 4 different bases; compare: the 3 sides in a fixed order. */
  options: Choice[];
}

export const ROUND_LENGTH = 10;
export const OPTION_COUNT = 4;
export const MAX_LEVEL = 5;
export const LEVELS = [1, 2, 3, 4, 5] as const;

/** The biggest amount a question shows, per kind of measure (10 km, 10 kg, 10 l, 10 h). */
export const MAX_QUESTION: Readonly<Record<Dimension, number>> = {
  length: 10_000_000,
  mass: 10_000,
  volume: 10_000,
  time: 36_000,
};
/** The biggest chosen answer (room for a x 100 slip). */
export const MAX_CHOICE: Readonly<Record<Dimension, number>> = {
  length: 1_000_000_000,
  mass: 1_000_000,
  volume: 1_000_000,
  time: 3_600_000,
};
/** No number on screen is bigger than this (in its own unit). */
export const MAX_SHOWN = 99_999;

/** Which conversions each level asks (from, to). */
export const CONVERT_PAIRS: Readonly<Record<1 | 2 | 3 | 5, readonly (readonly [Unit, Unit])[]>> = {
  1: [
    ['m', 'cm'],
    ['m', 'mm'],
    ['cm', 'mm'],
    ['cm', 'm'],
    ['mm', 'cm'],
    ['mm', 'm'],
  ],
  2: [
    ['kg', 'g'],
    ['g', 'kg'],
    ['l', 'dl'],
    ['l', 'ml'],
    ['dl', 'ml'],
    ['dl', 'l'],
    ['ml', 'dl'],
    ['ml', 'l'],
  ],
  3: [
    ['km', 'm'],
    ['m', 'km'],
    ['m', 'cm'],
    ['cm', 'm'],
    ['mm', 'cm'],
    ['cm', 'mm'],
    ['dm', 'cm'],
    ['cm', 'dm'],
    ['kg', 'g'],
    ['g', 'kg'],
    ['l', 'dl'],
    ['dl', 'l'],
    ['l', 'ml'],
    ['ml', 'l'],
    ['cl', 'ml'],
    ['ml', 'cl'],
  ],
  5: [
    ['min', 's'],
    ['h', 'min'],
    ['s', 'min'],
    ['min', 'h'],
    ['hmin', 'min'],
    ['min', 'hmin'],
    ['mins', 's'],
    ['s', 'mins'],
    ['h', 'hmin'],
  ],
};

/** Unit pairs compared on level 4 (bigger unit first). */
export const COMPARE_PAIRS: readonly (readonly [Unit, Unit])[] = [
  ['km', 'm'],
  ['m', 'cm'],
  ['m', 'mm'],
  ['m', 'dm'],
  ['dm', 'cm'],
  ['cm', 'mm'],
  ['kg', 'g'],
  ['l', 'dl'],
  ['l', 'cl'],
  ['l', 'ml'],
  ['dl', 'ml'],
  ['cl', 'ml'],
];

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);
const between = (n: unknown, lo: number, hi: number): n is number => isInt(n) && n >= lo && n <= hi;
const hasPair = (pairs: readonly (readonly [Unit, Unit])[], from: Unit, to: Unit) =>
  pairs.some(([a, b]) => a === from && b === to);

/** The amount the kid should pick: the same base, shown in `to`. */
export const answerAmount = (q: Question): Amount => ({ base: q.q.base, unit: q.to ?? q.q.unit });

/** The right side of a compare question, from the two bases (whole numbers). */
export function compareSide(q: Question): Side {
  const b = q.b?.base ?? 0;
  if (q.q.base > b) return 'left';
  if (q.q.base < b) return 'right';
  return 'same';
}

/** The right answer of `q`. */
export const answerOf = (q: Question): Choice => (q.kind === 'compare' ? compareSide(q) : q.q.base);

export const isRightChoice = (q: Question, chosen: Choice): boolean => chosen === answerOf(q);

/** The number shown, at most MAX_SHOWN in its own unit. Mixed forms: the bigger part. */
function shownSmallEnough(a: Amount): boolean {
  if (isMixed(a.unit)) return mixedParts(a)[0] <= MAX_SHOWN;
  const h = hundredthsOf(a);
  return h !== null && h <= MAX_SHOWN * 100;
}

/**
 * Can level `level` show `a` (an amount in a question or an answer button)? Levels 1, 2 and 5
 * show whole numbers (5 also quarter hours, `1,5 h`); level 3 and 4 up to 2 decimals. Mixed forms
 * show both parts: at least 1 h (1 min) and 1 to 59 minutes (seconds).
 */
export function canShow(a: Amount, level: number, max: number): boolean {
  if (!isUnit(a.unit) || !between(a.base, 1, max) || !shownSmallEnough(a)) return false;
  const dim = dimensionOf(a.unit);
  if (level === 5) {
    if (dim !== 'time') return false;
    // "? h ? min": both parts, so `3 h 0 min` is never an answer button.
    if (a.unit === 'hmin') return a.base % 60 === 0 && a.base >= 3600 && a.base % 3600 !== 0;
    if (a.unit === 'mins') return a.base >= 60 && a.base % 60 !== 0;
    // `1,5 h`, `2,25 h`: quarter hours; minutes and seconds whole.
    if (a.unit === 'h') return a.base % 900 === 0;
    return hasAtMostDecimals(a, 0);
  }
  if (dim === 'time') return false;
  return hasAtMostDecimals(a, level === 3 || level === 4 ? 2 : 0);
}

/** Is `q` a question level `level` asks? */
export function isQuestionAt(q: Question, level: number): boolean {
  if (!q || typeof q !== 'object' || !q.q || !isUnit(q.q.unit)) return false;
  const from = q.q.unit;
  const max = MAX_QUESTION[dimensionOf(from)];
  if (q.kind === 'compare') {
    if (level !== 4 || q.to !== undefined || !q.b || !isUnit(q.b.unit)) return false;
    const [a, b] = [q.q, q.b];
    const pairOk = COMPARE_PAIRS.some(
      ([x, y]) => (x === a.unit && y === b.unit) || (x === b.unit && y === a.unit),
    );
    return pairOk && canShow(a, 4, max) && canShow(b, 4, max);
  }
  if (q.b !== undefined || !isUnit(q.to)) return false;
  const to = q.to;
  if (q.kind === 'time') {
    if (level !== 5 || !hasPair(CONVERT_PAIRS[5], from, to)) return false;
    // A mixed amount always has both parts (`canShow`), so `2 h` -> h min is never asked.
    return canShow(q.q, 5, max) && canShow(answerAmount(q), 5, max);
  }
  if (q.kind !== 'convert' || level === 4 || level === 5) return false;
  const pairs = CONVERT_PAIRS[level as 1 | 2 | 3];
  if (!pairs || !hasPair(pairs, from, to)) return false;
  if (!canShow(q.q, level, max) || !canShow(answerAmount(q), level, max)) return false;
  // Level 3 is about the decimal comma: the question or the answer has one.
  return level !== 3 || isDecimal(q.q) || isDecimal(answerAmount(q));
}

/** Every level that asks `q`. */
export const levelsOf = (q: Question): number[] => LEVELS.filter((l) => isQuestionAt(q, l));

/** Is `chosen` an answer level `level` could offer for `q`? */
export function isChoiceAt(q: Question, chosen: unknown, level: number): chosen is Choice {
  if (q.kind === 'compare') return typeof chosen === 'string' && SIDES.includes(chosen as Side);
  if (!isInt(chosen) || !isUnit(q.to)) return false;
  return canShow({ base: chosen, unit: q.to }, level, MAX_CHOICE[dimensionOf(q.to)]);
}

/**
 * The one level that can ask every question of `round` with every answer chosen (the lowest if
 * more than one could), or null: then it is not a round the game made.
 */
export function roundLevel(round: readonly (Question & { chosen: unknown })[]): number | null {
  return (
    LEVELS.find((l) => round.every((a) => isQuestionAt(a, l) && isChoiceAt(a, a.chosen, l))) ?? null
  );
}

/**
 * Identity of a question in a round (no question twice): `convert:m:3000:cm`; a compare pair
 * and its mirror are one question.
 */
export function roundKey(q: Question): string {
  if (q.kind !== 'compare') return `${q.kind}:${q.q.unit}:${q.q.base}:${q.to}`;
  const [a, b] = [`${q.q.unit}:${q.q.base}`, `${q.b?.unit}:${q.b?.base}`].sort();
  return `compare:${a}|${b}`;
}

/** Identity on screen (`data-question`): `convert:3000:m:cm`, `compare:800:kg:750:g`. */
export function questionKey(q: Question): string {
  if (q.kind === 'compare') return `compare:${q.q.base}:${q.q.unit}:${q.b?.base}:${q.b?.unit}`;
  return `${q.kind}:${q.q.base}:${q.q.unit}:${q.to}`;
}

/** Identity of an option (`data-value`): the base, or the side. */
export const choiceKey = (c: Choice): string => String(c);

// ---- named slips ----

export const SLIPS = [
  'factorTimes',
  'factorDivide',
  'directionDown',
  'directionUp',
  'comma',
  'hour100',
  'minute100',
] as const;
export type SlipKey = (typeof SLIPS)[number];

/**
 * A wrong answer a kid really gives, and why:
 * - `factorTimes` / `factorDivide`: the right direction, the wrong factor (x 10 for x 100);
 *   `used` is the factor used, `factor` the right one;
 * - `directionDown` / `directionUp`: divided instead of multiplied (or the other way);
 * - `comma`: `1,5 m` read as `105 cm`, or `1,05 km` as `1,5 km`;
 * - `hour100` / `minute100`: an hour (a minute) taken as 100 minutes (seconds), e.g. `2,5 h`
 *   picked as `2 h 50 min`, `150 min` as `1 h 50 min`.
 */
export interface Slip {
  key: SlipKey;
  base: number;
  used?: number;
  factor?: number;
}

/** Whole-number division, or null when it does not go evenly. */
const div = (a: number, b: number): number | null => (b !== 0 && a % b === 0 ? a / b : null);

function metricSlips(q: Question, to: Unit): Slip[] {
  const steps = metricSteps(q.q.unit, to);
  if (steps === null || steps === 0) return [];
  const R = q.q.base;
  const factor = pow10(Math.abs(steps));
  const down = steps > 0;
  const out: Slip[] = [];
  const factorKey = down ? 'factorTimes' : 'factorDivide';
  // x 10 too much, then (from x 100 on) x 10 too little.
  out.push({ key: factorKey, base: down ? R * 10 : (div(R, 10) ?? -1), used: factor * 10, factor });
  if (factor >= 100) {
    out.push({
      key: factorKey,
      base: down ? (div(R, 10) ?? -1) : R * 10,
      used: factor / 10,
      factor,
    });
  }
  // The wrong way: the number divided where it should be multiplied, and the other way round.
  if (down) {
    const wrong = div(R, factor * factor);
    if (wrong !== null) out.push({ key: 'directionDown', base: wrong });
  } else {
    out.push({ key: 'directionUp', base: R * factor * factor });
  }
  // The decimal comma.
  const fTo = factorOf(to);
  if (down && isDecimal(q.q)) {
    // 1,5 m -> "1" and "5" -> 105 cm; 2,25 l -> 2 l and 25 -> 2025 ml.
    const h = hundredthsOf(q.q)!;
    const whole = Math.floor(h / 100);
    const frac = h % 100;
    const digits = frac % 10 === 0 ? frac / 10 : frac;
    out.push({ key: 'comma', base: (whole * factor + digits) * fTo });
  }
  const answer = hundredthsOf({ base: R, unit: to });
  if (!down && answer !== null && answer % 100 > 0 && answer % 100 < 10) {
    // 1,05 km read as 1,5 km: the 0 after the comma left out.
    const slip = Math.floor(answer / 100) * 100 + (answer % 100) * 10;
    const base = div(slip * fTo, 100);
    if (base !== null) out.push({ key: 'comma', base });
  }
  return out;
}

function timeSlips(q: Question, to: Unit): Slip[] {
  const from = q.q.unit;
  const R = q.q.base;
  const hours = (h: number, m: number) => (h * 60 + m) * 60;
  const mixed = (v: number) => [Math.floor(v / 100), v % 100] as const;
  switch (`${from}>${to}`) {
    case 'min>s':
      return [{ key: 'minute100', base: (R / 60) * 100 }];
    case 's>min': {
      const v = div(R, 100);
      return v === null ? [] : [{ key: 'minute100', base: v * 60 }];
    }
    case 'h>min':
      // 2,5 h x 100 = 250 min (hundredths of an hour taken as minutes).
      return [{ key: 'hour100', base: hundredthsOf(q.q)! * 60 }];
    case 'min>h': {
      const v = div(R / 60, 100);
      return v === null ? [] : [{ key: 'hour100', base: v * 3600 }];
    }
    case 'hmin>min': {
      const [h, m] = mixedParts(q.q);
      return [{ key: 'hour100', base: (h * 100 + m) * 60 }];
    }
    case 'min>hmin': {
      const [h, m] = mixed(R / 60);
      return m < 60 ? [{ key: 'hour100', base: hours(h, m) }] : [];
    }
    case 'mins>s': {
      const [m, s] = mixedParts(q.q);
      return [{ key: 'minute100', base: m * 100 + s }];
    }
    case 's>mins': {
      const [m, s] = mixed(R);
      return s < 60 ? [{ key: 'minute100', base: m * 60 + s }] : [];
    }
    case 'h>hmin': {
      // 2,5 h -> "2 h 50 min": the digits after the comma taken as minutes.
      const h = hundredthsOf(q.q)!;
      const frac = h % 100;
      return frac < 60 ? [{ key: 'hour100', base: hours(Math.floor(h / 100), frac) }] : [];
    }
    default:
      return [];
  }
}

/** Every named slip of a convert/time question (some may not be showable: filter them). */
export function slipsOf(q: Question): Slip[] {
  if (q.kind === 'compare' || !q.to) return [];
  const all = q.kind === 'time' ? timeSlips(q, q.to) : metricSlips(q, q.to);
  return all.filter((s) => isInt(s.base) && s.base > 0 && s.base !== q.q.base);
}

/** The named slip `chosen` matches, if any. */
export function slipOf(q: Question, chosen: Choice): Slip | null {
  if (typeof chosen !== 'number' || chosen === q.q.base) return null;
  return slipsOf(q).find((s) => s.base === chosen) ?? null;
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

/** Other wrong answers, after the slips: near the right one, in steps of the `to` unit. */
function fallbacks(q: Question, to: Unit, level: number, rng: Rng): number[] {
  const R = q.q.base;
  if (q.kind === 'time') {
    const step: Record<string, number[]> = {
      s: [10, 30, 60, 120],
      min: [60, 300, 600, 1800],
      h: [3600, 7200, 1800],
      hmin: [900, 1800, 3600, 600],
      mins: [10, 30, 60, 15],
    };
    const deltas = step[to] ?? [60];
    return shuffle(
      deltas.flatMap((d) => [R + d, R - d]),
      rng,
    );
  }
  const f = factorOf(to);
  // One unit, or a tenth of one on level 3 when the answer has decimals.
  const unit = level === 3 && isDecimal({ base: R, unit: to }) ? f / 10 : f;
  return [
    ...shuffle([R * 2, R + 10 * unit, R - 10 * unit, R + unit], rng),
    ...shuffle([R - unit, R + 5 * unit, R * 3, R + 2 * unit, R * 100], rng),
  ];
}

/**
 * 4 different amounts in `to` for a convert/time question, exactly one right: the named slips
 * first (in a shuffled order), then near misses; every one positive and showable on `level`.
 */
export function convertOptions(q: Question, level: number, rng: Rng): number[] {
  const to = q.to!;
  const out = [q.q.base];
  const ok = (c: number) => !out.includes(c) && isChoiceAt(q, c, level);
  for (const c of [
    ...shuffle(slipsOf(q), rng).map((s) => s.base),
    ...fallbacks(q, to, level, rng),
  ]) {
    if (out.length === OPTION_COUNT) break;
    if (ok(c)) out.push(c);
  }
  // Never reached for the questions the game makes (tests run every level over many seeds).
  for (let k = 3; out.length < OPTION_COUNT && k < 50; k++) {
    if (ok(q.q.base * k)) out.push(q.q.base * k);
  }
  return shuffle(out, rng);
}

export function makeOptions(q: Question, level: number, rng: Rng): Choice[] {
  if (q.kind === 'compare') return [...SIDES];
  return convertOptions(q, level, rng);
}

// ---- question makers ----

type Maker = (rng: Rng) => Question;

const amountOf = (unit: Unit, value: number): Amount => ({ base: value * factorOf(unit), unit });
/** An amount from a whole number of hundredths of `unit` (`150` m-hundredths = 1,5 m). */
const fromHundredths = (unit: Unit, h: number): Amount => ({
  base: (h * factorOf(unit)) / 100,
  unit,
});

/** Levels 1-2: a whole number in `from` whose answer in `to` is whole too. */
const wholeConvert =
  (from: Unit, to: Unit): Maker =>
  (rng) => {
    const steps = metricSteps(from, to)!;
    const r = pow10(Math.abs(steps));
    const small = r === 10 ? int(rng, 2, 99) : int(rng, 1, 9);
    // Down: 3 m -> 300 cm. Up: pick the answer (whole), the question is 300 cm.
    const q = steps > 0 ? amountOf(from, small) : amountOf(to, small);
    return { kind: 'convert', q: { base: q.base, unit: from }, to };
  };

/** Decimals after the comma used on level 3 (in hundredths): ,1 .. ,9, ,25, ,75, and ,05. */
const TENTHS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
const QUARTERS = [25, 75];

/** Level 3: the question (down) or the answer (up) has a decimal comma. */
const decimalConvert =
  (from: Unit, to: Unit): Maker =>
  (rng) => {
    const steps = metricSteps(from, to)!;
    const r = pow10(Math.abs(steps));
    // With x 10 only one decimal, so the other side is whole; x 1000 can show ,05 (1,05 km).
    const fracs =
      r === 10 ? TENTHS : r === 1000 ? [...TENTHS, ...QUARTERS, 5] : [...TENTHS, ...QUARTERS];
    const h = int(rng, 0, 4) * 100 + pick(rng, fracs);
    const decimalUnit = steps > 0 ? from : to;
    return { kind: 'convert', q: { base: fromHundredths(decimalUnit, h).base, unit: from }, to };
  };

/** Level 4: a bigger and a smaller unit; `rel` says which side has more. */
const compareMaker =
  (dims: readonly Dimension[], rel: 'bigMore' | 'smallMore' | 'same'): Maker =>
  (rng) => {
    const pairs = COMPARE_PAIRS.filter(([a]) => dims.includes(dimensionOf(a)));
    const [big, small] = pick(rng, pairs);
    const r = factorOf(big) / factorOf(small);
    // The bigger unit: 0,8 kg or 2,5 l; with x 10 only one decimal (1,5 dl = 15 cl).
    const fracs = r === 10 ? [0, ...TENTHS] : [0, ...TENTHS, ...QUARTERS];
    let h = int(rng, 0, 3) * 100 + pick(rng, fracs);
    if (h === 0) h = 100;
    const a = fromHundredths(big, h);
    const w = a.base / factorOf(small);
    const delta = Math.max(1, Math.round(w / pick(rng, [10, 5, 4, 2])));
    const v = rel === 'same' ? w : rel === 'bigMore' ? w - delta : w + delta;
    const b = amountOf(small, Math.max(1, v === w && rel !== 'same' ? w + 1 : v));
    // Shown in either order.
    return rng() < 0.5 ? { kind: 'compare', q: a, b } : { kind: 'compare', q: b, b: a };
  };

/** Level 5 makers, one per conversion. */
const timeMakers: Record<string, Maker> = {
  'min>s': (rng) => ({ kind: 'time', q: amountOf('min', int(rng, 2, 9)), to: 's' }),
  'h>min': (rng) => ({
    kind: 'time',
    q: fromHundredths('h', pick(rng, [100, 200, 300, 400, 500, 150, 250, 125, 175])),
    to: 'min',
  }),
  's>min': (rng) => ({ kind: 'time', q: { base: int(rng, 2, 10) * 60, unit: 's' }, to: 'min' }),
  'min>h': (rng) => ({ kind: 'time', q: amountOf('min', int(rng, 2, 6) * 60), to: 'h' }),
  'hmin>min': (rng) => ({
    kind: 'time',
    q: { base: (int(rng, 1, 3) * 60 + int(rng, 1, 11) * 5) * 60, unit: 'hmin' },
    to: 'min',
  }),
  'min>hmin': (rng) => ({
    kind: 'time',
    q: amountOf('min', int(rng, 1, 3) * 60 + int(rng, 1, 11) * 5),
    to: 'hmin',
  }),
  'mins>s': (rng) => ({
    kind: 'time',
    q: { base: int(rng, 1, 4) * 60 + int(rng, 1, 11) * 5, unit: 'mins' },
    to: 's',
  }),
  's>mins': (rng) => ({
    kind: 'time',
    q: { base: int(rng, 1, 4) * 60 + int(rng, 1, 11) * 5, unit: 's' },
    to: 'mins',
  }),
  'h>hmin': (rng) => ({
    kind: 'time',
    q: fromHundredths('h', int(rng, 1, 4) * 100 + pick(rng, [25, 50, 75])),
    to: 'hmin',
  }),
};

const convertPool =
  (pairs: readonly (readonly [Unit, Unit])[], make: (from: Unit, to: Unit) => Maker): Maker =>
  (rng) => {
    const [from, to] = pick(rng, pairs);
    return make(from, to)(rng);
  };

const LENGTH_3 = CONVERT_PAIRS[3].filter(([a]) => dimensionOf(a) === 'length');
const MASS_3 = CONVERT_PAIRS[3].filter(([a]) => dimensionOf(a) === 'mass');
const VOLUME_3 = CONVERT_PAIRS[3].filter(([a]) => dimensionOf(a) === 'volume');

const w = (from: Unit, to: Unit) => wholeConvert(from, to);

/** Which makers fill a round on each level (10 each). */
const MAKERS: Record<number, Maker[]> = {
  1: [
    w('m', 'cm'),
    w('m', 'cm'),
    w('cm', 'mm'),
    w('cm', 'mm'),
    w('mm', 'cm'),
    w('mm', 'cm'),
    w('cm', 'm'),
    w('cm', 'm'),
    w('m', 'mm'),
    w('mm', 'm'),
  ],
  2: [
    w('kg', 'g'),
    w('kg', 'g'),
    w('g', 'kg'),
    w('l', 'dl'),
    w('l', 'ml'),
    w('dl', 'ml'),
    w('dl', 'l'),
    w('ml', 'dl'),
    w('ml', 'l'),
    w('g', 'kg'),
  ],
  3: [
    ...Array.from({ length: 4 }, () => convertPool(LENGTH_3, decimalConvert)),
    ...Array.from({ length: 2 }, () => convertPool(MASS_3, decimalConvert)),
    ...Array.from({ length: 4 }, () => convertPool(VOLUME_3, decimalConvert)),
  ],
  4: [
    compareMaker(['length'], 'bigMore'),
    compareMaker(['length'], 'smallMore'),
    compareMaker(['length'], 'same'),
    compareMaker(['length'], 'bigMore'),
    compareMaker(['mass'], 'bigMore'),
    compareMaker(['mass'], 'smallMore'),
    compareMaker(['volume'], 'smallMore'),
    compareMaker(['volume'], 'bigMore'),
    compareMaker(['volume'], 'same'),
    compareMaker(['mass', 'volume'], 'smallMore'),
  ],
  5: [
    timeMakers['min>s']!,
    timeMakers['h>min']!,
    timeMakers['s>min']!,
    timeMakers['min>h']!,
    timeMakers['hmin>min']!,
    timeMakers['min>hmin']!,
    timeMakers['mins>s']!,
    timeMakers['s>mins']!,
    timeMakers['h>hmin']!,
    timeMakers['hmin>min']!,
  ],
};

export function clampMeasureLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/** A round of ROUND_LENGTH different questions for `level`, in a shuffled order. */
export function makeRound(level: number, rng: Rng): AskedQuestion[] {
  const lvl = clampMeasureLevel(level);
  const keys = new Set<string>();
  const out: Question[] = [];
  for (const make of MAKERS[lvl]!) {
    for (let tries = 0; tries < 200; tries++) {
      const q = make(rng);
      if (keys.has(roundKey(q)) || !isQuestionAt(q, lvl)) continue;
      keys.add(roundKey(q));
      out.push(q);
      break;
    }
  }
  return shuffle(out, rng).map((q) => ({ ...q, options: makeOptions(q, lvl, rng) }));
}
