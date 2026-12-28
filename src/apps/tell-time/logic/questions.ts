import { normalizeHour, toMinuteOfHalfDay, type ClockTime } from './clock';
import { clampLevel, MAX_LEVEL } from './levels';
import { dueTricky, type TrickyTime } from './tricky';

export { clampLevel };

/**
 * Question generation for "Tell the time" (ENH-0010). Pure and deterministic for a given RNG.
 *
 * Levels (all five are playable since ENH-0031):
 *   1 whole hours, 2 + half hours, 3 + quarters, 4 + every 5 minutes, 5 any minute.
 * A round mixes in up to 3 of the kid's due "tricky times" (ENH-0032, `logic/tricky.ts`).
 */

export const ROUND_LENGTH = 10;
export const OPTION_COUNT = 4;
/** Highest level the game plays (and the server levels up to); see `logic/levels.ts`. */
export const MAX_PLAYABLE_LEVEL = MAX_LEVEL;

/** A random number in [0, 1). */
export type Rng = () => number;

/** mulberry32: a tiny seeded PRNG, so tests (and replays) get the same questions. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The minute values a level asks about. */
export function minutesForLevel(level: number): number[] {
  switch (Math.min(5, Math.max(1, Math.floor(level)))) {
    case 1:
      return [0];
    case 2:
      return [0, 30];
    case 3:
      return [0, 15, 30, 45];
    case 4:
      return Array.from({ length: 12 }, (_, i) => i * 5);
    default:
      return Array.from({ length: 60 }, (_, i) => i);
  }
}

/** Every time a level can ask about. */
export function timesForLevel(level: number): ClockTime[] {
  const minutes = minutesForLevel(level);
  const out: ClockTime[] = [];
  for (let h = 1; h <= 12; h++) for (const m of minutes) out.push({ h, m });
  return out;
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const shiftHours = (t: ClockTime, by: number): ClockTime => ({
  h: normalizeHour(t.h + by),
  m: t.m,
});

/**
 * Plausible mistakes a kid makes reading `t`, most typical first:
 * - the hands swapped (reading the minute hand as the hour and the other way round);
 * - one hour off (the hour hand sits past the number at "half past", or before the next);
 * - "past" vs "to" mixed up (quarter past vs quarter to, half past vs half to; in nb also
 *   "på halv" vs "over halv", 3:25 vs 3:35);
 * - the minute hand read to the nearest five (3:17 read as 3:15 or 3:20), for minutes off the
 *   five-minute marks (ENH-0031);
 * - one minute tick off (3:17 read as 3:16 or 3:18), ENH-0031.
 * `wrongOptions` keeps only the ones the level can ask about, so the last two only show up at
 * level 5.
 */
export function plausibleMistakes(t: ClockTime): ClockTime[] {
  const out: ClockTime[] = [];
  if (t.m % 5 === 0) out.push({ h: normalizeHour(t.m / 5), m: (t.h % 12) * 5 });
  out.push(shiftHours(t, 1), shiftHours(t, -1));
  const mirrored = (60 - t.m) % 60;
  if (mirrored !== t.m) {
    out.push({ h: t.h, m: mirrored }, shiftHours({ h: t.h, m: mirrored }, t.m < 30 ? 1 : -1));
  }
  if (t.m % 5 !== 0) {
    const down = t.m - (t.m % 5);
    out.push(addMinutes(t, down - t.m), addMinutes(t, down + 5 - t.m));
  }
  out.push(addMinutes(t, -1), addMinutes(t, 1));
  return out;
}

/** `t` moved by `by` minutes (-59..59), across the hour if needed (3:59 + 1 = 4:00). */
function addMinutes(t: ClockTime, by: number): ClockTime {
  const total = t.m + by;
  const hours = Math.floor(total / 60);
  return { h: normalizeHour(t.h + hours), m: ((total % 60) + 60) % 60 };
}

/**
 * Three wrong options for `correct` at `level`: plausible mistakes that the level can ask about
 * (in random order), topped up with times a few hours away. Never the correct time, never a
 * duplicate.
 */
export function wrongOptions(correct: ClockTime, level: number, rng: Rng): ClockTime[] {
  const allowed = new Set(minutesForLevel(level));
  const picked: ClockTime[] = [];
  const seen = new Set([toMinuteOfHalfDay(correct)]);
  const take = (t: ClockTime) => {
    const key = toMinuteOfHalfDay(t);
    if (picked.length >= OPTION_COUNT - 1 || seen.has(key) || !allowed.has(t.m)) return;
    seen.add(key);
    picked.push(t);
  };
  shuffle(plausibleMistakes(correct), rng).forEach(take);
  for (const by of [2, -2, 3, -3, 4, -4, 5, -5, 6]) take(shiftHours(correct, by));
  return picked;
}

export interface Question {
  time: ClockTime;
  /** 4 different times, one of them `time`, in random order. */
  options: ClockTime[];
  /** A tricky time asked again (ENH-0032): shows "Let's try this one again". */
  retry?: true;
  /** "Set the clock" (ENH-0019) only: the time is shown in words or digital. */
  show?: 'words' | 'digital';
}

export function makeQuestion(time: ClockTime, level: number, rng: Rng): Question {
  return { time, options: shuffle([time, ...wrongOptions(time, level, rng)], rng) };
}

/**
 * The 10 times of a round (clock-face times, h 1..12) in the order they are asked, by the rules
 * of `makeRound` below. `makeRound` (read the clock) and `makeMatchRound` (match the clock,
 * ENH-0011) both use it; `makeRound` gives the same round for the same RNG as before this split.
 */
export function roundTimes(
  level: number,
  rng: Rng,
  tricky: readonly TrickyTime[] = [],
  roundNo = Number.POSITIVE_INFINITY,
): { time: ClockTime; retry: boolean }[] {
  const lvl = clampLevel(level);
  const again = dueTricky(tricky, roundNo, minutesForLevel(lvl));
  const taken = new Set(again.map(toMinuteOfHalfDay));
  const pool = shuffle(timesForLevel(lvl), rng).filter((t) => !taken.has(toMinuteOfHalfDay(t)));
  const older = new Set(lvl > 1 ? minutesForLevel(lvl - 1) : []);
  const fresh = pool.filter((t) => !older.has(t.m));
  const rest = pool.filter((t) => older.has(t.m));
  const others = ROUND_LENGTH - again.length;
  const wantFresh = lvl === 1 ? others : Math.ceil(others / 2);
  const chosen = [...fresh.slice(0, wantFresh)];
  for (const t of [...rest, ...fresh.slice(wantFresh)]) {
    if (chosen.length >= others) break;
    chosen.push(t);
  }
  const all = [
    ...again.map((time) => ({ time, retry: true as const })),
    ...chosen.map((time) => ({ time, retry: false })),
  ];
  return shuffle(all, rng);
}

/**
 * A round of `ROUND_LENGTH` questions at `level`. No time is asked twice in a round.
 *
 * - Up to `TRICKY_PER_ROUND` (3) of the kid's `tricky` times come first: due by round number
 *   `roundNo` and on the level's minutes, earliest due first (ENH-0032). They are marked
 *   `retry`.
 * - The other 10 - k come from the level. At levels 2+ at least half of those use the level's
 *   newest minutes (half past at 2, quarters at 3, the other 5-minute steps at 4, minutes
 *   between the 5-minute steps at 5), so the round practises what is new.
 *
 * Without tricky times the round is the same as before ENH-0032 for the same RNG.
 */
export function makeRound(
  level: number,
  rng: Rng,
  tricky: readonly TrickyTime[] = [],
  roundNo = Number.POSITIVE_INFINITY,
): Question[] {
  const lvl = clampLevel(level);
  return roundTimes(lvl, rng, tricky, roundNo).map(({ time, retry }) => {
    const q = makeQuestion(time, lvl, rng);
    return retry ? { ...q, retry } : q;
  });
}
