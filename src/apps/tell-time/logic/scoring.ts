import { sameTime, type ClockTime } from './clock';
import { isPlausible } from './levels';

/**
 * Points for "Tell the time" (ENH-0012): XP, the streak bonus and stars. Pure, no DOM. The
 * server (`server.ts`) calls `scoreRound()` on the answers it received and is the authority;
 * the client only uses `currentRun()` to show the streak counter while the kid plays.
 *
 * Levels are not decided here: `scoreRound()` never reads or returns a level. Level rules and
 * `MIN_PLAUSIBLE_MS` live in `logic/levels.ts` (ENH-0032).
 *
 * Only a right answer that took at least `MIN_PLAUSIBLE_MS` "counts": it earns XP, extends the
 * run and counts for stars. A wrong answer or a too-fast tap earns nothing and ends the run;
 * the rest of the round still counts.
 */

/** XP for each right answer that counts. */
export const XP_PER_CORRECT = 10;
/** The streak bonus starts with the 3rd right answer in a row. */
export const STREAK_FROM = 3;
/** Extra XP for each right answer from the STREAK_FROM-th in a row onward. */
export const STREAK_BONUS = 2;
/** Guard: at most this much XP per round (a perfect round is 116). */
export const MAX_ROUND_XP = 150;
/** Right answers needed for 1, 2 and 3 stars (0-4 = 0 stars, 5-7 = 1, 8-9 = 2, 10 = 3). */
export const STAR_BANDS = [5, 8, 10] as const;
export const MAX_STARS = STAR_BANDS.length;

export type Stars = 0 | 1 | 2 | 3;

export interface ScoredAnswer extends ClockTime {
  chosen: ClockTime;
  /** Time to answer, in milliseconds. */
  ms: number;
}

/** Right, and not a blind tap: earns XP, extends the run, counts for stars. */
export const countsAsRight = (a: ScoredAnswer): boolean =>
  sameTime(a, a.chosen) && isPlausible(a.ms);

/** Stars for `counted` right answers that count. */
export function starsFor(counted: number): Stars {
  return STAR_BANDS.filter((min) => counted >= min).length as Stars;
}

/** Bonus XP for the answer that makes a run `run` long (1-based). */
const bonusAt = (run: number) => (run >= STREAK_FROM ? STREAK_BONUS : 0);

/** The run of right answers (that count) at the end of `answers`: the live streak counter. */
export function currentRun(answers: readonly ScoredAnswer[]): number {
  let run = 0;
  for (const a of answers) run = countsAsRight(a) ? run + 1 : 0;
  return run;
}

export interface RoundScore {
  /** Right answers, fast or not ("You got N of 10"). */
  correct: number;
  /** Right answers that count (at least MIN_PLAUSIBLE_MS). */
  counted: number;
  /** XP_PER_CORRECT for each counted answer. */
  base: number;
  /** Streak bonus XP. */
  bonus: number;
  /** base + bonus, at most MAX_ROUND_XP. */
  xp: number;
  stars: Stars;
  /** The longest run of right answers (that count) in the round. */
  bestRun: number;
}

/** XP, bonus and stars for one round, from the answers only. */
export function scoreRound(answers: readonly ScoredAnswer[]): RoundScore {
  let correct = 0;
  let counted = 0;
  let bonus = 0;
  let run = 0;
  let bestRun = 0;
  for (const a of answers) {
    if (sameTime(a, a.chosen)) correct += 1;
    if (!countsAsRight(a)) {
      run = 0;
      continue;
    }
    counted += 1;
    run += 1;
    bestRun = Math.max(bestRun, run);
    bonus += bonusAt(run);
  }
  const base = counted * XP_PER_CORRECT;
  return {
    correct,
    counted,
    base,
    bonus,
    xp: Math.min(MAX_ROUND_XP, base + bonus),
    stars: starsFor(counted),
    bestRun,
  };
}
