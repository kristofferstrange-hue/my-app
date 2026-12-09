import { ALL_CODES, CAPITAL_CODES, isCapitalCode } from '../data/europe';
import { flagLookalikesOf } from '../data/flagLookalikes';
import { lookalikesOf } from '../data/lookalikes';

/**
 * World trip questions (ENH-0045 capitals, ENH-0050 flags; Europe). Pure, no DOM; used by the
 * client (to make a round) and the server (to check a result). Everything is an ISO 3166-1
 * alpha-2 code; the client turns codes into names and flags.
 *
 * Four kinds, mixed in every round (half capitals, half flags):
 * - `capitalOf`: "What is the capital of Norway?", 4 capitals as options;
 * - `countryOf`: "Ljubljana is the capital of ...?", 4 countries as options;
 * - `flagToCountry`: "Which country has this flag?", 4 countries as options;
 * - `countryToFlag`: "Which is the flag of Norway?", 4 flags as options.
 * An option is a country code every time (its capital, name or flag is shown), so the answer is
 * right iff `chosen === country`.
 */
export type CapitalKind = 'capitalOf' | 'countryOf';
export type FlagKind = 'flagToCountry' | 'countryToFlag';
export type QuestionKind = CapitalKind | FlagKind;
export const CAPITAL_KINDS: readonly CapitalKind[] = ['capitalOf', 'countryOf'];
export const FLAG_KINDS: readonly FlagKind[] = ['flagToCountry', 'countryToFlag'];
export const QUESTION_KINDS: readonly QuestionKind[] = [...CAPITAL_KINDS, ...FLAG_KINDS];
export const isFlagKind = (kind: string): kind is FlagKind =>
  (FLAG_KINDS as readonly string[]).includes(kind);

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
/** Flag questions in a round (both directions); the rest are capital questions. */
export const FLAGS_PER_ROUND = 5;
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

/**
 * The four city-states have no capital question (ENH-0045) but do have flag questions
 * (ENH-0050): Luxembourg next to its look-alike Netherlands, Monaco next to Poland, and the two
 * emblem-heavy ones on the top level.
 */
export const FLAG_ONLY_ADDS: Readonly<Record<number, readonly string[]>> = {
  1: ['LU'],
  2: ['MC'],
  3: [],
  4: ['SM', 'VA'],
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

/** Every country a level can ask a flag question about: the capital pool plus city-states. */
export function flagPoolForLevel(level: number): string[] {
  const lvl = clampLevel(level);
  const out = poolForLevel(lvl);
  for (let l = 1; l <= lvl; l++) out.push(...FLAG_ONLY_ADDS[l]!);
  return out;
}

/**
 * The countries a level adds, city-states included (for levels 2-3: at least NEW_PER_ROUND of
 * them per round).
 */
export const newForLevel = (level: number): readonly string[] => [
  ...LEVEL_ADDS[clampLevel(level)]!,
  ...FLAG_ONLY_ADDS[clampLevel(level)]!,
];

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
 * 4 different codes with `country` among them, in random order, for a flag question: the flag
 * look-alikes first (the point is telling them apart), then any other flag. Levels 1-3 stay in
 * the level's flag pool; level 4 may use all 45.
 */
export function makeFlagOptions(country: string, level: number, rng: Rng): string[] {
  const lvl = clampLevel(level);
  const pool = lvl === MAX_LEVEL ? ALL_CODES : flagPoolForLevel(lvl);
  const candidates = [
    ...shuffle(
      flagLookalikesOf(country).filter((c) => pool.includes(c)),
      rng,
    ),
    ...shuffle(
      pool.filter((c) => c !== country),
      rng,
    ),
  ];
  const picked = new Set([country]);
  for (const c of candidates) {
    if (picked.size === OPTION_COUNT) break;
    picked.add(c);
  }
  return shuffle([...picked], rng);
}

/**
 * The kinds of a round: FLAGS_PER_ROUND flag questions and the rest capital questions, each
 * direction at least twice, in random order.
 */
function roundKinds(rng: Rng): QuestionKind[] {
  const pick = <K>(kinds: readonly K[], n: number): K[] => {
    const out = Array.from({ length: n }, (_, i) => kinds[i % kinds.length]!);
    // An odd count: which direction gets the extra one is random.
    if (n % kinds.length !== 0 && rng() < 0.5) out[out.length - 1] = kinds[1]!;
    return out;
  };
  return shuffle(
    [...pick(CAPITAL_KINDS, ROUND_LENGTH - FLAGS_PER_ROUND), ...pick(FLAG_KINDS, FLAGS_PER_ROUND)],
    rng,
  );
}

/**
 * A round of ROUND_LENGTH questions about different countries: half capital questions, half
 * flag questions (ENH-0050). Level 1 and level 4 pick from their whole pool; levels 2 and 3 take
 * NEW_PER_ROUND of the level's new countries and the rest from the lower levels (review). A
 * city-state (no capital) always gets a flag question.
 */
export function makeRound(level: number, rng: Rng): Question[] {
  const lvl = clampLevel(level);
  let countries: string[];
  if (lvl === 2 || lvl === 3) {
    const fresh = shuffle(newForLevel(lvl), rng).slice(0, NEW_PER_ROUND);
    const review = shuffle(flagPoolForLevel(lvl - 1), rng).slice(0, ROUND_LENGTH - fresh.length);
    countries = shuffle([...fresh, ...review], rng);
  } else {
    countries = shuffle(flagPoolForLevel(lvl), rng).slice(0, ROUND_LENGTH);
  }
  const kinds = roundKinds(rng);
  // At most 4 city-states are in a pool and there are FLAGS_PER_ROUND flag slots, so a swap with
  // a country that has a capital always exists.
  countries.forEach((country, i) => {
    if (isCapitalCode(country) || isFlagKind(kinds[i]!)) return;
    const j = kinds.findIndex((k, at) => isFlagKind(k) && isCapitalCode(countries[at]!));
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  });
  return countries.map((country, i) => {
    const kind = kinds[i]!;
    return {
      kind,
      country,
      options: isFlagKind(kind)
        ? makeFlagOptions(country, lvl, rng)
        : makeOptions(country, lvl, rng),
    };
  });
}
