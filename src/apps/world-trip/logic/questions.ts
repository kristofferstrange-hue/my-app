import { CAPITAL_CODES, isCapitalCode } from '../data/europe';
import { lookalikesOf } from '../data/lookalikes';

/**
 * World trip questions (ENH-0045, slice 1: Europe, capitals). Pure, no DOM; used by the client
 * (to make a round) and the server (to check a result). Everything is an ISO 3166-1 alpha-2
 * code; the client turns codes into names from the app's own i18n catalogs.
 *
 * Two kinds, mixed in every round:
 * - `capitalOf`: "What is the capital of Norway?", 4 capitals as options;
 * - `countryOf`: "Ljubljana is the capital of ...?", 4 countries as options.
 * An option is a country code either way (its capital or its name is shown), so the answer is
 * right iff `chosen === country`.
 */
export type QuestionKind = 'capitalOf' | 'countryOf';
export const QUESTION_KINDS: readonly QuestionKind[] = ['capitalOf', 'countryOf'];

export interface Question {
  kind: QuestionKind;
  country: string;
  /** 4 different country codes, one of them `country`, in random order. */
  options: string[];
}

/** Questions in a round. */
export const ROUND_LENGTH = 10;
/** Answer buttons per question. */
export const OPTION_COUNT = 4;
/** Level 4 (all of Europe, look-alike options) is the top of slice 1. */
export const MAX_LEVEL = 4;
/** On levels 2 and 3, at least this many questions in a round are about the level's new countries. */
export const NEW_PER_ROUND = 6;

/** The countries each level adds (the item's level table). Together: the 41 with capitals. */
export const LEVEL_ADDS: Readonly<Record<number, readonly string[]>> = {
  1: [
    'NO',
    'SE',
    'DK',
    'FI',
    'IS',
    'GB',
    'IE',
    'FR',
    'DE',
    'ES',
    'IT',
    'PT',
    'NL',
    'BE',
    'CH',
    'AT',
  ],
  2: ['PL', 'CZ', 'HU', 'GR', 'HR', 'MT', 'CY', 'SI', 'SK'],
  3: ['EE', 'LV', 'LT', 'BY', 'UA', 'MD', 'RO', 'BG', 'RS', 'BA', 'ME', 'MK', 'AL', 'RU'],
  4: ['AD', 'LI'],
};

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(level)));
}

/** Every country a level can ask about: its own plus all lower levels'. */
export function poolForLevel(level: number): string[] {
  const lvl = clampLevel(level);
  const out: string[] = [];
  for (let l = 1; l <= lvl; l++) out.push(...LEVEL_ADDS[l]!);
  return out;
}

/** The countries a level adds (for levels 2-3: at least NEW_PER_ROUND of them per round). */
export const newForLevel = (level: number): readonly string[] => LEVEL_ADDS[clampLevel(level)]!;

/** Identity of a question in a round: no country twice (that would give an answer away). */
export const questionKey = (q: { country: string }): string => q.country;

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

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ---- rounds ----

/**
 * 4 different codes with `country` among them, in random order. Levels 1-3 take the wrong
 * options from the level's own pool; level 4 takes them from the look-alike table first (only
 * countries with a capital question), then from all 41.
 */
export function makeOptions(country: string, level: number, rng: Rng): string[] {
  const lvl = clampLevel(level);
  const others = (codes: readonly string[]) => codes.filter((c) => c !== country);
  const candidates =
    lvl === MAX_LEVEL
      ? [
          ...shuffle(lookalikesOf(country).filter(isCapitalCode), rng),
          ...shuffle(others(CAPITAL_CODES), rng),
        ]
      : shuffle(others(poolForLevel(lvl)), rng);
  const picked = new Set([country]);
  for (const c of candidates) {
    if (picked.size === OPTION_COUNT) break;
    picked.add(c);
  }
  return shuffle([...picked], rng);
}

/**
 * A round of ROUND_LENGTH questions about different countries, half of each kind. Level 1 and
 * level 4 pick from their whole pool; levels 2 and 3 take NEW_PER_ROUND of the level's new
 * countries and the rest from the lower levels (review).
 */
export function makeRound(level: number, rng: Rng): Question[] {
  const lvl = clampLevel(level);
  let countries: string[];
  if (lvl === 2 || lvl === 3) {
    const fresh = shuffle(newForLevel(lvl), rng).slice(0, NEW_PER_ROUND);
    const review = shuffle(poolForLevel(lvl - 1), rng).slice(0, ROUND_LENGTH - fresh.length);
    countries = shuffle([...fresh, ...review], rng);
  } else {
    countries = shuffle(poolForLevel(lvl), rng).slice(0, ROUND_LENGTH);
  }
  const kinds = shuffle(
    Array.from({ length: ROUND_LENGTH }, (_, i) => QUESTION_KINDS[i % QUESTION_KINDS.length]!),
    rng,
  );
  return countries.map((country, i) => ({
    kind: kinds[i]!,
    country,
    options: makeOptions(country, lvl, rng),
  }));
}
