import { z } from '../../shared/zod';
import type { AppProgress, AppServer } from '../types';
import { sameTime, type ClockTime } from './logic/clock';
import {
  clampLevel,
  isPlausible,
  MAX_LEVEL as LEVELS_MAX,
  nextLevelState,
  ROUNDS_TO_CHANGE,
  type LevelChange,
  type LevelNote,
} from './logic/levels';
import { ROUND_LENGTH } from './logic/questions';
import { cleanTricky, updateTricky, type TrickyTime } from './logic/tricky';

/**
 * Server part of "Tell the time" (ENH-0010, ENH-0032). The client reports what happened in the
 * round (the time asked, the time chosen, how long it took); the server decides what was right,
 * how much XP that is worth, the level (`logic/levels.ts`) and the kid's tricky times
 * (`logic/tricky.ts`). A claimed score is never read, and the client never sends the list.
 */

const hour = z.number().int().min(1).max(12);
const minute = z.number().int().min(0).max(59);
const clockTime = z.object({ h: hour, m: minute });

export const tellTimeAnswer = z.object({
  h: hour,
  m: minute,
  chosen: clockTime,
  /** Time to answer, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

export const tellTimeResult = z.object({
  answers: z.array(tellTimeAnswer).length(ROUND_LENGTH),
});

export type TellTimeResult = z.infer<typeof tellTimeResult>;

/**
 * Shape version of `TellTimeData` (the manifest `version`). 1: `{rounds, best, last,
 * lastPlayedAt}`. 2 (ENH-0032): + level counters, tricky times, result-screen fields.
 */
export const TELL_TIME_DATA_VERSION = 2;

export interface TellTimeData {
  rounds: number;
  /** Best number of right answers in one round. */
  best: number;
  /** Right answers in the last round. */
  last: number;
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
}

export const XP_PER_CORRECT = 10;
/** Level 5 (any minute) is the top (ENH-0031). */
export const MAX_LEVEL = LEVELS_MAX;

export function countCorrect(result: TellTimeResult): number {
  return result.answers.filter((a) => sameTime(a, a.chosen)).length;
}

/**
 * Right answers that count for levels (ENH-0032): right and not faster than
 * `MIN_PLAUSIBLE_MS` (a blind tap is not reading the clock).
 */
export function countPlausibleCorrect(result: TellTimeResult): number {
  return result.answers.filter((a) => sameTime(a, a.chosen) && isPlausible(a.ms)).length;
}

export function initialData(): TellTimeData {
  return {
    rounds: 0,
    best: 0,
    last: 0,
    lastPlayedAt: null,
    goodRounds: 0,
    hardRounds: 0,
    tricky: [],
    lastChange: null,
    lastNote: null,
    lastWrong: [],
    lastLearned: 0,
  };
}

/** A whole number 0..max as stored, else 0 (never a made-up count that could move a level). */
const count = (n: unknown, max = Number.MAX_SAFE_INTEGER): number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : 0;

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
 * Any stored data (version 1, version 2, `{}` or junk) as a valid version-2 `TellTimeData`.
 * Known values are kept; missing or broken ones get their initial value. Never throws.
 */
export function normalizeData(value: unknown): TellTimeData {
  const d = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    rounds: count(d.rounds),
    best: count(d.best, ROUND_LENGTH),
    last: count(d.last, ROUND_LENGTH),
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
  };
}

export const tellTimeServer: AppServer<TellTimeResult, TellTimeData> = {
  resultSchema: tellTimeResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<TellTimeData>, result: TellTimeResult, now: Date) {
    const data = normalizeData(prev.data);
    const correct = countCorrect(result);
    // XP is as before ENH-0032: 10 per right answer, at most 100 per round, never taken away.
    const xpAwarded = correct * XP_PER_CORRECT;
    const roundNo = data.rounds + 1;
    const step = nextLevelState(
      { level: clampLevel(prev.level), goodRounds: data.goodRounds, hardRounds: data.hardRounds },
      countPlausibleCorrect(result),
    );
    const tricky = updateTricky(data.tricky, result.answers, roundNo);
    const lastWrong = result.answers
      .filter((a) => !sameTime(a, a.chosen))
      .map(({ h, m }) => ({ h, m }));
    return {
      xpAwarded,
      next: {
        xp: Math.max(0, prev.xp) + xpAwarded,
        level: step.state.level,
        data: {
          rounds: roundNo,
          best: Math.max(data.best, correct),
          last: correct,
          lastPlayedAt: now.toISOString(),
          goodRounds: step.state.goodRounds,
          hardRounds: step.state.hardRounds,
          tricky: tricky.list,
          lastChange: step.change,
          lastNote: step.note,
          lastWrong,
          lastLearned: tricky.learned,
        },
      },
    };
  },
  /** Version 1 (and anything older or broken): keep the round stats, start the rest empty. */
  migrate: (_fromVersion, data) => normalizeData(data),
};
