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
  clampPatternLevel,
  isValidChoice,
  isValidQuestion,
  KINDS,
  MAX_LEVEL,
  MAX_PARAM,
  MAX_TERM,
  SHOWN,
  nextOf,
  patternKey,
  ROUND_LENGTH,
} from './logic/patterns';

/**
 * Server part of "Pattern hunt" (ENH-0046). The client reports each question as its compact
 * parameters (`{kind, a, b, c?}`), the answer chosen and how long it took; the server works out
 * the sequence and the right answer itself (`nextOf`), then the XP, streak bonus and stars
 * (`src/shared/game/scoring.ts`) and the level (`src/shared/game/levels.ts`), exactly as for
 * Math. A claimed score is never read.
 */

const num = z.number().int().min(0).max(MAX_TERM);

export const patternAnswer = z.object({
  kind: z.enum(KINDS),
  a: num,
  b: num,
  /**
   * Only `alt` (the jump down, 0..1000) and `shape2` (the block index, up to MAX_PARAM) have a
   * third parameter; `isValidQuestion` bounds it per kind.
   */
  c: z.number().int().min(0).max(MAX_PARAM).optional(),
  /** Number kinds on level 6: the hidden term (ENH-0047); `isValidQuestion` allows 1..3. */
  gap: z.number().int().min(0).max(SHOWN).optional(),
  /** The number picked, the shape index 0..3, or the token 0..15 for shape and colour. */
  chosen: num,
  /** Time to answer, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

/**
 * Exactly 10 answers, each a question the game can ask (`isValidQuestion`: every parameter in
 * its kind's range, every term and the answer 0..1000, shapes from the fixed block tables, a
 * `gap` only where the game hides a middle term) with a possible answer (a shape index 0..3
 * for shapes, a token 0..15 for shape and colour), no question twice. Anything else is not a
 * round the game could have asked: `400 VALIDATION`, nothing stored.
 */
export const patternResult = z
  .object({ answers: z.array(patternAnswer).length(ROUND_LENGTH) })
  .superRefine((result, ctx) => {
    result.answers.forEach((a, i) => {
      if (!isValidQuestion(a) || !isValidChoice(a, a.chosen)) {
        ctx.addIssue({ code: 'custom', path: ['answers', i], message: 'not a question we ask' });
      }
    });
    if (new Set(result.answers.map(patternKey)).size !== result.answers.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'a question is asked twice' });
    }
  });

export type PatternResult = z.infer<typeof patternResult>;
export type PatternAnswer = PatternResult['answers'][number];

/**
 * Shape version of `PatternData` (the manifest `version`), the same fields as Math's data.
 * 1 (ENH-0046). Later slices (ENH-0047) only add levels and kinds; bump this (and keep
 * `normalizeData` reading the old shape) only when `PatternData` itself changes.
 */
export const PATTERN_DATA_VERSION = 1;

export interface PatternData {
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

/** Right when the pick is the hidden term (or shape, or token) the server works out. */
export const isRight = (a: PatternAnswer): boolean => nextOf(a) === a.chosen;

export function initialData(): PatternData {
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

/** Any stored data (`{}` or junk) as valid `PatternData`. Never throws. */
export function normalizeData(value: unknown): PatternData {
  const d = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const last = count(d.last, ROUND_LENGTH);
  return {
    rounds: count(d.rounds),
    best: count(d.best, ROUND_LENGTH),
    last,
    // A stored 0..last, else `last` (nothing was too fast).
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

export const patternServer: AppServer<PatternResult, PatternData> = {
  resultSchema: patternResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<PatternData>, result: PatternResult, now: Date) {
    const data = normalizeData(prev.data);
    const score = scoreRound(result.answers.map((a) => ({ right: isRight(a), ms: a.ms })));
    const step = nextLevelState(
      {
        level: clampPatternLevel(prev.level),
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
