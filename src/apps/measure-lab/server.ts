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
  clampMeasureLevel,
  isRightChoice,
  KINDS,
  MAX_CHOICE,
  MAX_LEVEL,
  roundKey,
  roundLevel,
  ROUND_LENGTH,
  SIDES,
} from './logic/generate';
import { UNITS } from './logic/units';

/**
 * Server part of "Measuring lab" (ENH-0058). The client reports each question as its compact
 * parameters (`{kind, q: {base, unit}, to?, b?}`), the answer chosen (a base for convert/time,
 * `left` / `right` / `same` for compare) and how long it took. The server works out the right
 * answer itself (`isRightChoice`, whole base units only: mm, g, ml, s; never floats), then the
 * XP, streak bonus and stars (`src/shared/game/scoring.ts`) and the level
 * (`src/shared/game/levels.ts`), exactly as for Math. A claimed score is never read.
 */

const biggest = Math.max(...Object.values(MAX_CHOICE));
const amount = z.object({
  base: z.number().int().min(1).max(biggest),
  unit: z.enum(UNITS),
});

export const measureAnswer = z.object({
  kind: z.enum(KINDS),
  q: amount,
  /** convert/time: the unit to answer in. */
  to: z.enum(UNITS).optional(),
  /** compare: the amount on the right. */
  b: amount.optional(),
  /** convert/time: the amount picked, in base units; compare: the side. */
  chosen: z.union([z.number().int().min(1).max(biggest), z.enum(SIDES)]),
  /** Time to answer, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

/**
 * Exactly 10 answers that one level of the game could have asked, each with an answer that
 * level can show (`roundLevel`: a known unit pair for the level, amounts in range with at most
 * 2 decimals (whole on levels 1, 2 and 5), the same kind of measure on both sides of a compare,
 * never kg vs ml), and no question twice (`roundKey`). Anything else: `400 VALIDATION`, nothing
 * stored. The stored level is not used here: a level change in another tab must not lose a
 * round.
 */
export const measureResult = z
  .object({ answers: z.array(measureAnswer).length(ROUND_LENGTH) })
  .superRefine((result, ctx) => {
    if (roundLevel(result.answers) === null) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'not a round we ask' });
    }
    if (new Set(result.answers.map(roundKey)).size !== result.answers.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'a question is asked twice' });
    }
  });

export type MeasureResult = z.infer<typeof measureResult>;
export type MeasureAnswer = MeasureResult['answers'][number];

/**
 * Shape version of `MeasureData` (the manifest `version`), the same fields as Math's data.
 * A later slice only adds levels; a rollback then just clamps the level.
 */
export const MEASURE_DATA_VERSION = 1;

export interface MeasureData {
  rounds: number;
  /** Best number of right answers in one round. */
  best: number;
  /** Right answers in the last round. */
  last: number;
  /** Right answers in the last round that counted (not too fast), as in Math (ENH-0037). */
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

/** Right when the choice is the answer the server works out from the question. */
export const isRight = (a: MeasureAnswer): boolean => isRightChoice(a, a.chosen);

export function initialData(): MeasureData {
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

/** Any stored data (`{}` or junk) as valid `MeasureData`. Never throws. */
export function normalizeData(value: unknown): MeasureData {
  const d = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const last = count(d.last, ROUND_LENGTH);
  return {
    rounds: count(d.rounds),
    best: count(d.best, ROUND_LENGTH),
    last,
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

export const measureServer: AppServer<MeasureResult, MeasureData> = {
  resultSchema: measureResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<MeasureData>, result: MeasureResult, now: Date) {
    const data = normalizeData(prev.data);
    const score = scoreRound(result.answers.map((a) => ({ right: isRight(a), ms: a.ms })));
    const step = nextLevelState(
      {
        level: clampMeasureLevel(prev.level),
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
