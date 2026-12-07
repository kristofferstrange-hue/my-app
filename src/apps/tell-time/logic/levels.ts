/**
 * Level rules for "Tell the time" (ENH-0032). The generic rules (good/hard rounds, two in a
 * row, 300 ms plausibility) are shared by every game and live in `src/shared/game/levels.ts`
 * (ENH-0015); this file re-exports them with tell-time's top level and keeps the numbers that
 * only tell-time uses (rushed answers, tricky times).
 */
import * as game from '../../../shared/game/levels';

export {
  GOOD_AT,
  HARD_AT_MOST,
  MIN_LEVEL,
  MIN_PLAUSIBLE_MS,
  ROUNDS_TO_CHANGE,
  isGoodRound,
  isHardRound,
  isPlausible,
  type LevelChange,
  type LevelNote,
  type LevelState,
  type LevelStep,
} from '../../../shared/game/levels';

/** Level 5 (any minute) is the top (ENH-0031). */
export const MAX_LEVEL = 5;
/** A wrong answer faster than this (ms) is "rushed": its tricky time needs 3 right answers. */
export const RUSHED_MS = 2000;
/** Most tricky times stored per kid. */
export const TRICKY_MAX = 20;
/** Most tricky times mixed into one round. */
export const TRICKY_PER_ROUND = 3;
/** Right answers (in different rounds) that take a time off the tricky list. */
export const TRICKY_NEED = 2;
/** The same, when the wrong answer was rushed. */
export const TRICKY_NEED_RUSHED = 3;

export function clampLevel(level: number): number {
  return game.clampLevel(level, MAX_LEVEL);
}

/** True when a wrong answer of `ms` milliseconds was rushed. */
export const isRushed = (ms: number) => ms < RUSHED_MS;

/**
 * The level state after a round with `correctPlausible` right answers (right and not faster
 * than MIN_PLAUSIBLE_MS). Stored levels and counters outside their range are clamped first.
 */
export function nextLevelState(prev: game.LevelState, correctPlausible: number): game.LevelStep {
  return game.nextLevelState(prev, correctPlausible, MAX_LEVEL);
}
