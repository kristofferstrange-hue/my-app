import * as game from '../../../shared/game/scoring';
import { sameTime, type ClockTime } from './clock';

/**
 * Points for "Tell the time" (ENH-0012). The rules (XP, streak bonus, stars, the 300 ms "too
 * fast" rule) are shared by every game and live in `src/shared/game/scoring.ts` (ENH-0015);
 * this file only says what a right answer is for a clock (the chosen time is the time asked).
 * The server (`server.ts`) calls `scoreRound()` on the answers it received and is the
 * authority; the client only uses `currentRun()` to show the streak counter.
 *
 * Levels are not decided here: `scoreRound()` never reads or returns a level. Level rules and
 * `MIN_PLAUSIBLE_MS` live in `logic/levels.ts` (ENH-0032).
 */

export {
  MAX_ROUND_XP,
  MAX_STARS,
  STAR_BANDS,
  STREAK_BONUS,
  STREAK_FROM,
  XP_PER_CORRECT,
  starsFor,
  type RoundScore,
  type Stars,
} from '../../../shared/game/scoring';

export interface ScoredAnswer extends ClockTime {
  chosen: ClockTime;
  /** Time to answer, in milliseconds. */
  ms: number;
}

/** A clock answer as the shared scoring sees it. */
const toGame = (a: ScoredAnswer): game.GameAnswer => ({ right: sameTime(a, a.chosen), ms: a.ms });

/** Right, and not a blind tap: earns XP, extends the run, counts for stars. */
export const countsAsRight = (a: ScoredAnswer): boolean => game.countsAsRight(toGame(a));

/** The run of right answers (that count) at the end of `answers`: the live streak counter. */
export function currentRun(answers: readonly ScoredAnswer[]): number {
  return game.currentRun(answers.map(toGame));
}

/** XP, bonus and stars for one round, from the answers only. */
export function scoreRound(answers: readonly ScoredAnswer[]): game.RoundScore {
  return game.scoreRound(answers.map(toGame));
}
