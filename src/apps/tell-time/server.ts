import { z } from '../../shared/zod';
import type { AppProgress, AppServer } from '../types';
import { sameTime } from './logic/clock';
import { MAX_PLAYABLE_LEVEL, ROUND_LENGTH } from './logic/questions';

/**
 * Server part of "Tell the time" (ENH-0010). The client reports what happened in the round
 * (the time asked, the time chosen, how long it took); the server decides what was right and how
 * much XP that is worth. A claimed score is never read.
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

export interface TellTimeData {
  rounds: number;
  /** Best number of right answers in one round. */
  best: number;
  /** Right answers in the last round. */
  last: number;
  lastPlayedAt: string | null;
}

export const XP_PER_CORRECT = 10;
/** A round with at least this many right answers moves the kid up one level. */
export const LEVEL_UP_AT = 8;
/** Level 5 (any minute) is the top (ENH-0031). */
export const MAX_LEVEL = MAX_PLAYABLE_LEVEL;

export function countCorrect(result: TellTimeResult): number {
  return result.answers.filter((a) => sameTime(a, a.chosen)).length;
}

export const tellTimeServer: AppServer<TellTimeResult, TellTimeData> = {
  resultSchema: tellTimeResult,
  initialProgress: () => ({
    xp: 0,
    level: 1,
    data: { rounds: 0, best: 0, last: 0, lastPlayedAt: null },
  }),
  applyResult(prev: AppProgress<TellTimeData>, result: TellTimeResult, now: Date) {
    const correct = countCorrect(result);
    // At most ROUND_LENGTH * XP_PER_CORRECT = 100 XP per round.
    const xpAwarded = correct * XP_PER_CORRECT;
    const level = Math.min(MAX_LEVEL, Math.max(1, prev.level));
    const nextLevel = correct >= LEVEL_UP_AT ? Math.min(MAX_LEVEL, level + 1) : level;
    return {
      xpAwarded,
      next: {
        xp: prev.xp + xpAwarded,
        level: nextLevel,
        data: {
          rounds: prev.data.rounds + 1,
          best: Math.max(prev.data.best, correct),
          last: correct,
          lastPlayedAt: now.toISOString(),
        },
      },
    };
  },
};
