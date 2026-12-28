import { z } from '../../shared/zod';
import type { AppProgress, AppServer } from '../types';
import { normalizeHour, sameTime, toMinuteOfHalfDay, type ClockTime } from './logic/clock';
import {
  clampLevel,
  MAX_LEVEL as LEVELS_MAX,
  nextLevelState,
  ROUNDS_TO_CHANGE,
  type LevelChange,
  type LevelNote,
} from './logic/levels';
import { ROUND_LENGTH } from './logic/questions';
import { countsAsRight, MAX_ROUND_XP, MAX_STARS, scoreRound, type Stars } from './logic/scoring';
import { cleanTricky, updateTricky, type TrickyTime } from './logic/tricky';

/**
 * Server part of "Tell the time" (ENH-0010, ENH-0032, ENH-0012). The client reports what
 * happened in the round (the time asked, the time chosen, how long it took); the server decides
 * what was right, the XP, streak bonus and stars (`logic/scoring.ts`), the level
 * (`logic/levels.ts`) and the kid's tricky times (`logic/tricky.ts`). A claimed score is never
 * read, and the client never sends the list.
 */

const hour = z.number().int().min(1).max(12);
const minute = z.number().int().min(0).max(59);
const clockTime = z.object({ h: hour, m: minute });

/**
 * The ways to play (ENH-0011, "set-clock" ENH-0019). A result without `mode` is "read-clock"
 * (older clients).
 */
export const TELL_TIME_MODES = ['read-clock', 'match-clock', 'set-clock'] as const;
export type TellTimeMode = (typeof TELL_TIME_MODES)[number];

export const tellTimeAnswer = z.object({
  /**
   * The time asked. "read-clock": the clock face, 1..12. "match-clock" (ENH-0011) and
   * "set-clock" (ENH-0019): the time shown, 0..23 (15:45). The mode-specific range is checked on the whole result below.
   */
  h: z.number().int().min(0).max(23),
  m: minute,
  /** The time or clock the kid picked, or the hands as set (set-clock): always a face, 1..12. */
  chosen: clockTime,
  /** Time to answer, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

/**
 * Exactly 10 answers, no time asked twice (a round never repeats a time, ENH-0012): a round
 * with a repeated time is not plausible and gets `400 VALIDATION` on `answers`. In
 * "match-clock" and "set-clock" 3:45 and 15:45 are the same clock, so they count as one time.
 *
 * Forged or impossible rounds are refused, never scored: a "read-clock" answer asks a face time
 * (h 1..12), and a mode other than the known ones is a bad shape. The client never sends a
 * score or which answers were right; the server works that out (`applyResult`).
 */
export const tellTimeResult = z
  .object({
    mode: z.enum(TELL_TIME_MODES).optional(),
    answers: z.array(tellTimeAnswer).length(ROUND_LENGTH),
  })
  .superRefine((result, ctx) => {
    const faceOnly = result.mode === undefined || result.mode === 'read-clock';
    result.answers.forEach((a, i) => {
      if (faceOnly && (a.h < 1 || a.h > 12)) {
        ctx.addIssue({ code: 'custom', path: ['answers', i, 'h'], message: 'h is 1-12' });
      }
    });
    const asked = new Set(result.answers.map(toMinuteOfHalfDay));
    if (asked.size !== result.answers.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'a time is asked twice' });
    }
  });

export type TellTimeResult = z.infer<typeof tellTimeResult>;

/**
 * Shape version of `TellTimeData` (the manifest `version`). 1: `{rounds, best, last,
 * lastPlayedAt}`. 2 (ENH-0032): + level counters, tricky times, result-screen fields.
 * 3 (ENH-0012): + `lastStars`, `lastBonus`, `bestStreak`.
 */
export const TELL_TIME_DATA_VERSION = 3;

export interface TellTimeData {
  rounds: number;
  /** Best number of right answers in one round. */
  best: number;
  /** Right answers in the last round. */
  last: number;
  /**
   * Right answers in the last round that counted (not faster than MIN_PLAUSIBLE_MS), ENH-0037.
   * `last - lastCounted` is the result screen's "too fast to count" number. Added without a
   * version bump: data saved before it reads as `last` (no line).
   */
  lastCounted: number;
  lastPlayedAt: string | null;
  /** Good rounds in a row at the current level (0-1), ENH-0032. */
  goodRounds: number;
  /** Hard rounds in a row at the current level (0-1), ENH-0032. */
  hardRounds: number;
  /** The kid's tricky times (at most 20): times, counts and round numbers only. */
  tricky: TrickyTime[];
  /** What the last round did to the level. */
  lastChange: LevelChange;
  /** The level line for the last round's result screen. */
  lastNote: LevelNote | null;
  /** The last round's wrong times (at most 10), for "Let's practise these again". */
  lastWrong: ClockTime[];
  /** Tricky times learned (taken off the list) in the last round. */
  lastLearned: number;
  /** Stars (0-3) for the last round, from the server's count (ENH-0012). */
  lastStars: Stars;
  /** Streak bonus XP in the last round (part of its XP), ENH-0012. */
  lastBonus: number;
  /** Longest run of right answers in one round, ever (ENH-0012). */
  bestStreak: number;
}

export { XP_PER_CORRECT } from './logic/scoring';
/** Level 5 (any minute) is the top (ENH-0031). */
export const MAX_LEVEL = LEVELS_MAX;

export function countCorrect(result: TellTimeResult): number {
  // sameTime compares clock positions, so 15:45 matches the 3:45 clock (ENH-0011).
  return result.answers.filter((a) => sameTime(a, a.chosen)).length;
}

/**
 * Right answers that count for levels (ENH-0032): right and not faster than
 * `MIN_PLAUSIBLE_MS` (a blind tap is not reading the clock).
 */
export function countPlausibleCorrect(result: TellTimeResult): number {
  return result.answers.filter(countsAsRight).length;
}

export function initialData(): TellTimeData {
  return {
    rounds: 0,
    best: 0,
    last: 0,
    lastCounted: 0,
    lastPlayedAt: null,
    goodRounds: 0,
    hardRounds: 0,
    tricky: [],
    lastChange: null,
    lastNote: null,
    lastWrong: [],
    lastLearned: 0,
    lastStars: 0,
    lastBonus: 0,
    bestStreak: 0,
  };
}

/** A whole number 0..max as stored, else 0 (never a made-up count that could move a level). */
const count = (n: unknown, max = Number.MAX_SAFE_INTEGER): number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : 0;

/** ENH-0037: a stored `lastCounted` (0..last), else `last` (old data: nothing was too fast). */
const countedOf = (n: unknown, last: number): number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= last ? n : last;

const LEVEL_CHANGES: readonly LevelChange[] = ['up', 'down'];
const LEVEL_NOTES: readonly LevelNote[] = ['up', 'oneMore', 'top', 'down', 'floor', 'stay'];

function cleanTimes(value: unknown, max: number): ClockTime[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[])
    .filter((t): t is ClockTime => clockTime.safeParse(t).success)
    .slice(0, max)
    .map(({ h, m }) => ({ h, m }));
}

/**
 * Any stored data (version 1, 2 or 3, `{}` or junk) as a valid version-3 `TellTimeData`.
 * Known values are kept; missing or broken ones get their initial value. Never throws.
 */
export function normalizeData(value: unknown): TellTimeData {
  const d = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const last = count(d.last, ROUND_LENGTH);
  return {
    rounds: count(d.rounds),
    best: count(d.best, ROUND_LENGTH),
    last,
    lastCounted: countedOf(d.lastCounted, last),
    lastPlayedAt: typeof d.lastPlayedAt === 'string' ? d.lastPlayedAt : null,
    goodRounds: count(d.goodRounds, ROUNDS_TO_CHANGE - 1),
    hardRounds: count(d.hardRounds, ROUNDS_TO_CHANGE - 1),
    tricky: cleanTricky(d.tricky),
    lastChange: LEVEL_CHANGES.includes(d.lastChange as LevelChange)
      ? (d.lastChange as LevelChange)
      : null,
    lastNote: LEVEL_NOTES.includes(d.lastNote as LevelNote) ? (d.lastNote as LevelNote) : null,
    lastWrong: cleanTimes(d.lastWrong, ROUND_LENGTH),
    lastLearned: count(d.lastLearned, ROUND_LENGTH),
    lastStars: count(d.lastStars, MAX_STARS) as Stars,
    lastBonus: count(d.lastBonus, MAX_ROUND_XP),
    bestStreak: count(d.bestStreak, ROUND_LENGTH),
  };
}

export const tellTimeServer: AppServer<TellTimeResult, TellTimeData> = {
  resultSchema: tellTimeResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<TellTimeData>, result: TellTimeResult, now: Date) {
    const data = normalizeData(prev.data);
    // ENH-0011: a match-clock or set-clock answer can ask 15:45; it is right when the kid picked
    // (or set) the 3:45 clock. From here on every answer is a clock-face time (h 1..12), so the stored
    // tricky and wrong times stay 1..12 and an older build (v0.12.x, rollback) still reads them.
    const answers = result.answers.map((a) => ({ ...a, h: normalizeHour(a.h) }));
    // ENH-0012: 10 XP per right answer that counts (>= MIN_PLAUSIBLE_MS) plus the streak
    // bonus, at most MAX_ROUND_XP per round. XP is never taken away.
    const score = scoreRound(answers);
    const correct = score.correct;
    const xpAwarded = score.xp;
    const roundNo = data.rounds + 1;
    const step = nextLevelState(
      { level: clampLevel(prev.level), goodRounds: data.goodRounds, hardRounds: data.hardRounds },
      score.counted,
    );
    const tricky = updateTricky(data.tricky, answers, roundNo);
    const lastWrong = answers.filter((a) => !sameTime(a, a.chosen)).map(({ h, m }) => ({ h, m }));
    return {
      xpAwarded,
      next: {
        xp: Math.max(0, prev.xp) + xpAwarded,
        level: step.state.level,
        data: {
          rounds: roundNo,
          best: Math.max(data.best, correct),
          last: correct,
          lastCounted: score.counted,
          lastPlayedAt: now.toISOString(),
          goodRounds: step.state.goodRounds,
          hardRounds: step.state.hardRounds,
          tricky: tricky.list,
          lastChange: step.change,
          lastNote: step.note,
          lastWrong,
          lastLearned: tricky.learned,
          lastStars: score.stars,
          lastBonus: score.bonus,
          bestStreak: Math.max(data.bestStreak, score.bestRun),
        },
      },
    };
  },
  /**
   * Versions 1 and 2 (and anything older or broken): keep what is stored and valid, start the
   * new fields (v2: counters, tricky times; v3: stars, bonus, best streak) at 0. Never throws.
   */
  migrate: (_fromVersion, data) => normalizeData(data),
};
