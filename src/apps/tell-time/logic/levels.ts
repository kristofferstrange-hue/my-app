/**
 * Level rules for "Tell the time" (ENH-0032). Pure, no DOM; the server (`server.ts`) is the
 * authority and the client only shows what the server decided. Every number of the adaptive
 * rules lives here, so ENH-0012 (XP, streaks, stars) can import them.
 *
 * - A round "counts as good" with GOOD_AT or more plausible right answers. ROUNDS_TO_CHANGE
 *   good rounds in a row move the kid up one level (at most MAX_LEVEL).
 * - A round "counts as hard" with HARD_AT_MOST or fewer. ROUNDS_TO_CHANGE hard rounds in a row
 *   move the kid down one level (never below MIN_LEVEL). XP is never taken away.
 * - Anything in between is the right level: the kid stays and both counters go back to 0.
 * - Any level change resets both counters.
 */

export const MIN_LEVEL = 1;
/** Level 5 (any minute) is the top (ENH-0031). */
export const MAX_LEVEL = 5;
/** 9 of 10 right is a good round. */
export const GOOD_AT = 9;
/** 5 of 10 right or fewer is a hard round. */
export const HARD_AT_MOST = 5;
/** Good (or hard) rounds in a row needed to move up (or down) a level. */
export const ROUNDS_TO_CHANGE = 2;
/** An answer faster than this (ms) is not plausible: never right for levels or learning. */
export const MIN_PLAUSIBLE_MS = 300;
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

/** The level part of the stored progress. */
export interface LevelState {
  level: number;
  /** Good rounds in a row at this level (0 .. ROUNDS_TO_CHANGE - 1). */
  goodRounds: number;
  /** Hard rounds in a row at this level (0 .. ROUNDS_TO_CHANGE - 1). */
  hardRounds: number;
}

/** What happened to the level in a round. */
export type LevelChange = 'up' | 'down' | null;

/**
 * The line the result screen shows about the level:
 * - `up`: moved up a level ("Level up!");
 * - `oneMore`: a good round, one more moves the kid up;
 * - `top`: a good round on the top level (nothing to move up to);
 * - `down`: moved down a level, kindly, XP kept;
 * - `floor`: two hard rounds on level 1 (nothing to drop to): an encouraging line;
 * - `stay`: the kid stays on this level.
 */
export type LevelNote = 'up' | 'oneMore' | 'top' | 'down' | 'floor' | 'stay';

export interface LevelStep {
  state: LevelState;
  change: LevelChange;
  note: LevelNote;
}

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return MIN_LEVEL;
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.floor(level)));
}

const counter = (n: unknown): number =>
  typeof n === 'number' && Number.isInteger(n) && n > 0 ? Math.min(n, ROUNDS_TO_CHANGE - 1) : 0;

export const isGoodRound = (correct: number) => correct >= GOOD_AT;
export const isHardRound = (correct: number) => correct <= HARD_AT_MOST;

/** True when an answer of `ms` milliseconds can count as right (not a blind tap). */
export const isPlausible = (ms: number) => ms >= MIN_PLAUSIBLE_MS;

/** True when a wrong answer of `ms` milliseconds was rushed. */
export const isRushed = (ms: number) => ms < RUSHED_MS;

/**
 * The level state after a round with `correctPlausible` right answers (right and not faster
 * than MIN_PLAUSIBLE_MS). Stored levels and counters outside their range are clamped first.
 */
export function nextLevelState(prev: LevelState, correctPlausible: number): LevelStep {
  const level = clampLevel(prev.level);
  const good = counter(prev.goodRounds);
  const hard = counter(prev.hardRounds);
  const stay = (goodRounds: number, hardRounds: number, note: LevelNote): LevelStep => ({
    state: { level, goodRounds, hardRounds },
    change: null,
    note,
  });

  if (isGoodRound(correctPlausible)) {
    if (good + 1 < ROUNDS_TO_CHANGE)
      return stay(good + 1, 0, level < MAX_LEVEL ? 'oneMore' : 'top');
    if (level >= MAX_LEVEL) return stay(0, 0, 'top');
    return { state: { level: level + 1, goodRounds: 0, hardRounds: 0 }, change: 'up', note: 'up' };
  }
  if (isHardRound(correctPlausible)) {
    if (hard + 1 < ROUNDS_TO_CHANGE) return stay(0, hard + 1, 'stay');
    if (level <= MIN_LEVEL) return stay(0, 0, 'floor');
    return {
      state: { level: level - 1, goodRounds: 0, hardRounds: 0 },
      change: 'down',
      note: 'down',
    };
  }
  return stay(0, 0, 'stay');
}
