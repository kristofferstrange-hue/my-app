import { z } from '../../shared/zod';
import {
  LEVEL_CHANGES,
  LEVEL_NOTES,
  nextLevelState,
  ROUNDS_TO_CHANGE,
  type LevelChange,
  type LevelNote,
} from '../../shared/game/levels';
import { MAX_ROUND_XP, MAX_STARS, scoreRound, type Stars } from '../../shared/game/scoring';
import type { AppProgress, AppServer } from '../types';
import {
  answerOf,
  clampMathLevel,
  isValidProblem,
  MAX_LEVEL,
  MAX_NUMBER,
  problemKey,
  ROUND_LENGTH,
} from './logic/problems';

/**
 * Server part of "Math" (ENH-0015). The client reports the questions and the numbers chosen
 * (and how long each took); the server decides what was right, the XP, streak bonus and stars
 * (`src/shared/game/scoring.ts`) and the level (`src/shared/game/levels.ts`), exactly as for
 * Tell the time. A claimed score is never read.
 */

const num = z.number().int().min(0).max(MAX_NUMBER);

export const mathAnswer = z.object({
  a: num,
  op: z.enum(['+', '-', 'x', ':']),
  b: num,
  blank: z.enum(['a', 'b', 'c']),
  chosen: num,
  /** Time to answer, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

/**
 * Exactly 10 answers, each a question the game can ask (`isValidProblem`: + and - within 0..20,
 * never negative; times tables 1..10; division with a divisor 1..10 and a whole answer 1..10,
 * never by 0; levels 9-11 within 100 and 1000 as `bigLevelOf` describes), no question twice. Anything else is not a round the game could have asked:
 * `400 VALIDATION`, nothing stored.
 */
export const mathResult = z
  .object({ answers: z.array(mathAnswer).length(ROUND_LENGTH) })
  .superRefine((result, ctx) => {
    result.answers.forEach((a, i) => {
      if (!isValidProblem(a)) {
        ctx.addIssue({ code: 'custom', path: ['answers', i], message: 'result out of range' });
      }
    });
    if (new Set(result.answers.map(problemKey)).size !== result.answers.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'a question is asked twice' });
    }
  });

export type MathResult = z.infer<typeof mathResult>;
export type MathAnswer = MathResult['answers'][number];

/**
 * Shape version of `MathData` (the manifest `version`). 1 (ENH-0015): the fields below.
 * ENH-0038 (levels 6-8, tables and division) did NOT change the shape, so it stays 1: the new
 * levels only live in `progress.level`, and a release from before ENH-0038 clamps a stored
 * level 6-8 to 5, so rolling back keeps every kid's math progress working (no 500). ENH-0039
 * (levels 9-11, within 100 and 1000) is the same: a release from before it clamps 9-11 to 8,
 * and a saved level 8 is no longer the top, so those kids can move on to 9. Bump this
 * (and keep `normalizeData` reading the old shape) only when `MathData` itself changes.
 */
export const MATH_DATA_VERSION = 1;

export interface MathData {
  rounds: number;
  /** Best number of right answers in one round. */
  best: number;
  /** Right answers in the last round. */
  last: number;
  /**
   * Right answers in the last round that counted (not too fast), ENH-0037: `last - lastCounted`
   * is the result screen's "too fast to count" number. No version bump: older data reads as
   * `last` (no line), and an older release just ignores the field.
   */
  lastCounted: number;
  lastPlayedAt: string | null;
  /** Good rounds in a row at the current level (0-1). */
  goodRounds: number;
  /** Hard rounds in a row at the current level (0-1). */
  hardRounds: number;
  lastChange: LevelChange;
  lastNote: LevelNote | null;
  lastStars: Stars;
  lastBonus: number;
  /** Longest run of right answers in one round, ever. */
  bestStreak: number;
}

export const isRight = (a: MathAnswer): boolean => answerOf(a) === a.chosen;

export function initialData(): MathData {
  return {
    rounds: 0,
    best: 0,
    last: 0,
    lastCounted: 0,
    lastPlayedAt: null,
    goodRounds: 0,
    hardRounds: 0,
    lastChange: null,
    lastNote: null,
    lastStars: 0,
    lastBonus: 0,
    bestStreak: 0,
  };
}

const count = (n: unknown, max = Number.MAX_SAFE_INTEGER): number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : 0;

/** Any stored data (`{}` or junk) as valid `MathData`. Never throws. */
export function normalizeData(value: unknown): MathData {
  const d = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const last = count(d.last, ROUND_LENGTH);
  return {
    rounds: count(d.rounds),
    best: count(d.best, ROUND_LENGTH),
    last,
    // ENH-0037: a stored 0..last, else `last` (nothing was too fast).
    lastCounted:
      typeof d.lastCounted === 'number' &&
      Number.isInteger(d.lastCounted) &&
      d.lastCounted >= 0 &&
      d.lastCounted <= last
        ? d.lastCounted
        : last,
    lastPlayedAt: typeof d.lastPlayedAt === 'string' ? d.lastPlayedAt : null,
    goodRounds: count(d.goodRounds, ROUNDS_TO_CHANGE - 1),
    hardRounds: count(d.hardRounds, ROUNDS_TO_CHANGE - 1),
    lastChange: LEVEL_CHANGES.includes(d.lastChange as LevelChange)
      ? (d.lastChange as LevelChange)
      : null,
    lastNote: LEVEL_NOTES.includes(d.lastNote as LevelNote) ? (d.lastNote as LevelNote) : null,
    lastStars: count(d.lastStars, MAX_STARS) as Stars,
    lastBonus: count(d.lastBonus, MAX_ROUND_XP),
    bestStreak: count(d.bestStreak, ROUND_LENGTH),
  };
}

export const mathServer: AppServer<MathResult, MathData> = {
  resultSchema: mathResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<MathData>, result: MathResult, now: Date) {
    const data = normalizeData(prev.data);
    const score = scoreRound(result.answers.map((a) => ({ right: isRight(a), ms: a.ms })));
    const step = nextLevelState(
      {
        level: clampMathLevel(prev.level),
        goodRounds: data.goodRounds,
        hardRounds: data.hardRounds,
      },
      score.counted,
      MAX_LEVEL,
    );
    return {
      xpAwarded: score.xp,
      next: {
        xp: Math.max(0, prev.xp) + score.xp,
        level: step.state.level,
        data: {
          rounds: data.rounds + 1,
          best: Math.max(data.best, score.correct),
          last: score.correct,
          lastCounted: score.counted,
          lastPlayedAt: now.toISOString(),
          goodRounds: step.state.goodRounds,
          hardRounds: step.state.hardRounds,
          lastChange: step.change,
          lastNote: step.note,
          lastStars: score.stars,
          lastBonus: score.bonus,
          bestStreak: Math.max(data.bestStreak, score.bestRun),
        },
      },
    };
  },
  migrate: (_fromVersion, data) => normalizeData(data),
};
