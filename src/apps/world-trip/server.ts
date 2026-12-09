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
import { ALL_CODES, isCapitalCode } from './data/europe';
import {
  clampLevel,
  isFlagKind,
  MAX_LEVEL,
  type QuestionKind,
  questionKey,
  ROUND_LENGTH,
} from './logic/questions';

/**
 * Server part of "World trip" (ENH-0045, flags ENH-0050). The client reports
 * `{kind, country, chosen, ms}` per question, with country codes from the fixed list only (the
 * 41 with a capital for capital questions, all 45 for flag questions); the server decides what
 * was right (`chosen === country`), the XP, streak bonus and stars (`src/shared/game/scoring.ts`)
 * and the level (`src/shared/game/levels.ts`), exactly as for Math. A claimed score is never read.
 */

const code = z.enum(ALL_CODES as [string, ...string[]]);

export const worldTripAnswer = z
  .object({
    kind: z.enum([
      'capitalOf',
      'countryOf',
      'flagToCountry',
      'countryToFlag',
    ] as const satisfies readonly QuestionKind[]),
    country: code,
    chosen: code,
    /** Time to answer, in milliseconds (capped at 10 minutes). */
    ms: z.number().int().min(0).max(600_000),
  })
  .superRefine((a, ctx) => {
    // A city-state has no capital: never asked about or offered in a capital question.
    if (isFlagKind(a.kind)) return;
    for (const field of ['country', 'chosen'] as const) {
      if (!isCapitalCode(a[field])) {
        ctx.addIssue({ code: 'custom', path: [field], message: 'no capital question' });
      }
    }
  });

/**
 * Exactly 10 answers about 10 different countries. Anything else is not a round the game could
 * have asked: `400 VALIDATION`, nothing stored.
 */
export const worldTripResult = z
  .object({ answers: z.array(worldTripAnswer).length(ROUND_LENGTH) })
  .superRefine((result, ctx) => {
    if (new Set(result.answers.map(questionKey)).size !== result.answers.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'a country is asked twice' });
    }
  });

export type WorldTripResult = z.infer<typeof worldTripResult>;
export type WorldTripAnswer = WorldTripResult['answers'][number];

/**
 * Shape version of `WorldTripData` (the manifest `version`): the same shape as Math's version 1.
 * Later slices (flags, ENH-0050) add question kinds and levels only, never fields, so a rollback
 * just clamps the level. No migration. (After a rollback to before ENH-0050 the server refuses
 * flag answers from a still-open old tab: one lost round, nothing stored wrong.)
 */
export const WORLD_TRIP_DATA_VERSION = 1;

export interface WorldTripData {
  rounds: number;
  /** Best number of right answers in one round. */
  best: number;
  /** Right answers in the last round. */
  last: number;
  /** Right answers in the last round that counted (not too fast), ENH-0037, as Math. */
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

export const isRight = (a: Pick<WorldTripAnswer, 'country' | 'chosen'>): boolean =>
  a.chosen === a.country;

export function initialData(): WorldTripData {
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

/** Any stored data (`{}` or junk) as valid `WorldTripData`. Never throws. */
export function normalizeData(value: unknown): WorldTripData {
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

export const worldTripServer: AppServer<WorldTripResult, WorldTripData> = {
  resultSchema: worldTripResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<WorldTripData>, result: WorldTripResult, now: Date) {
    const data = normalizeData(prev.data);
    const score = scoreRound(result.answers.map((a) => ({ right: isRight(a), ms: a.ms })));
    const step = nextLevelState(
      { level: clampLevel(prev.level), goodRounds: data.goodRounds, hardRounds: data.hardRounds },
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
