/**
 * Measuring lab units (ENH-0058). Pure, no DOM; shared by the client and the server.
 *
 * Every amount is carried as `{base, unit}`: `base` is a WHOLE number of the dimension's base
 * unit (mm, g, ml, s) and `unit` is the unit it is shown in. `1,5 m` is `{base: 1500, unit: 'm'}`.
 * The server never uses floats: an amount can be shown only if it has at most 2 decimals in its
 * unit, i.e. `base * 100` is a multiple of the unit's factor, so "the number shown" is always the
 * whole number of hundredths `base * 100 / factor`.
 *
 * Two time "units" are mixed forms: `hmin` shows `2 h 15 min` (`base` a multiple of 60 s) and
 * `mins` shows `2 min 30 s`.
 */

export const DIMENSIONS = ['length', 'mass', 'volume', 'time'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const UNITS = [
  'mm',
  'cm',
  'dm',
  'm',
  'km',
  'g',
  'kg',
  'ml',
  'cl',
  'dl',
  'l',
  's',
  'min',
  'h',
  'hmin',
  'mins',
] as const;
export type Unit = (typeof UNITS)[number];

export interface UnitInfo {
  dimension: Dimension;
  /** How many base units one of this unit is (a mixed form: its smallest part). */
  factor: number;
}

/** Units table: factor to base (mm, g, ml, s). */
export const UNIT_INFO: Readonly<Record<Unit, UnitInfo>> = {
  mm: { dimension: 'length', factor: 1 },
  cm: { dimension: 'length', factor: 10 },
  dm: { dimension: 'length', factor: 100 },
  m: { dimension: 'length', factor: 1000 },
  km: { dimension: 'length', factor: 1_000_000 },
  g: { dimension: 'mass', factor: 1 },
  kg: { dimension: 'mass', factor: 1000 },
  ml: { dimension: 'volume', factor: 1 },
  cl: { dimension: 'volume', factor: 10 },
  dl: { dimension: 'volume', factor: 100 },
  l: { dimension: 'volume', factor: 1000 },
  s: { dimension: 'time', factor: 1 },
  min: { dimension: 'time', factor: 60 },
  h: { dimension: 'time', factor: 3600 },
  hmin: { dimension: 'time', factor: 60 },
  mins: { dimension: 'time', factor: 1 },
};

/** The mixed time forms ("2 h 15 min", "2 min 30 s"). */
export const MIXED_UNITS = ['hmin', 'mins'] as const;
export type MixedUnit = (typeof MIXED_UNITS)[number];
export const isMixed = (u: Unit): u is MixedUnit => u === 'hmin' || u === 'mins';

export const isUnit = (u: unknown): u is Unit =>
  typeof u === 'string' && (UNITS as readonly string[]).includes(u);

export const dimensionOf = (u: Unit): Dimension => UNIT_INFO[u].dimension;
export const factorOf = (u: Unit): number => UNIT_INFO[u].factor;

export interface Amount {
  base: number;
  unit: Unit;
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

/**
 * The amount in its unit as a whole number of hundredths (`1,5 m` -> 150), or null when it has
 * more than 2 decimals there. Whole numbers only.
 */
export function hundredthsOf(a: Amount): number | null {
  if (!isInt(a.base)) return null;
  const f = factorOf(a.unit);
  const scaled = a.base * 100;
  return scaled % f === 0 ? scaled / f : null;
}

/** At most 2 decimals in its unit (`decimals = 0`: a whole number). */
export function hasAtMostDecimals(a: Amount, decimals: 0 | 2): boolean {
  if (isMixed(a.unit)) return isInt(a.base) && a.base % factorOf(a.unit) === 0;
  const h = hundredthsOf(a);
  if (h === null) return false;
  return decimals === 2 || h % 100 === 0;
}

/** Shown with a decimal comma (`1,5 m`), not a whole number. Mixed forms never are. */
export const isDecimal = (a: Amount): boolean =>
  !isMixed(a.unit) && hundredthsOf(a) !== null && hundredthsOf(a)! % 100 !== 0;

/** The two whole parts of a mixed amount: `2 h 15 min` -> [2, 15], `2 min 30 s` -> [2, 30]. */
export function mixedParts(a: Amount): [number, number] {
  const big = a.unit === 'hmin' ? 3600 : 60;
  const small = a.unit === 'hmin' ? 60 : 1;
  return [Math.floor(a.base / big), Math.floor((a.base % big) / small)];
}

/** The same amount in another unit (same `base`). */
export const inUnit = (a: Amount, unit: Unit): Amount => ({ base: a.base, unit });

/** 10 to the power `steps`, for the metric staircase. */
export const pow10 = (steps: number): number => 10 ** steps;

/**
 * Metric steps from `from` down to `to` on the staircase (each step x 10): m -> cm is 2,
 * cm -> m is -2. Time units are not metric: null.
 */
export function metricSteps(from: Unit, to: Unit): number | null {
  if (dimensionOf(from) === 'time' || dimensionOf(to) === 'time') return null;
  if (dimensionOf(from) !== dimensionOf(to)) return null;
  const [a, b] = [factorOf(from), factorOf(to)];
  // Factors are powers of 10, so the division is exact (whole numbers only).
  let ratio = a >= b ? a / b : b / a;
  let steps = 0;
  while (ratio > 1 && ratio % 10 === 0) {
    ratio /= 10;
    steps += 1;
  }
  if (ratio !== 1) return null;
  return a >= b ? steps : -steps;
}

/**
 * The drawn staircases (biggest unit first). `minor` steps are not asked in the game (hm, dam,
 * hg, dag) but drawn, so every step really is x 10.
 */
export const STAIRCASES: Readonly<
  Record<Exclude<Dimension, 'time'>, readonly { label: string; unit: Unit | null }[]>
> = {
  length: [
    { label: 'km', unit: 'km' },
    { label: 'hm', unit: null },
    { label: 'dam', unit: null },
    { label: 'm', unit: 'm' },
    { label: 'dm', unit: 'dm' },
    { label: 'cm', unit: 'cm' },
    { label: 'mm', unit: 'mm' },
  ],
  mass: [
    { label: 'kg', unit: 'kg' },
    { label: 'hg', unit: null },
    { label: 'dag', unit: null },
    { label: 'g', unit: 'g' },
  ],
  volume: [
    { label: 'l', unit: 'l' },
    { label: 'dl', unit: 'dl' },
    { label: 'cl', unit: 'cl' },
    { label: 'ml', unit: 'ml' },
  ],
};

/** The time ladder: h -> min -> s, each step x 60. */
export const TIME_LADDER: readonly Unit[] = ['h', 'min', 's'];

/** Which single units a (possibly mixed) unit lights up on the ladder. */
export function ladderUnits(u: Unit): Unit[] {
  if (u === 'hmin') return ['h', 'min'];
  if (u === 'mins') return ['min', 's'];
  return [u];
}
