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
  BLANKS,
  clampFractionLevel,
  isRightChoice,
  isValidChoice,
  isValidQuestion,
  KINDS,
  MAX_FACTOR,
  MAX_LEVEL,
  MAX_PART,
  MIN_FACTOR,
  RELATIONS,
  roundKey,
  ROUND_LENGTH,
  SHAPES,
} from './logic/fractions';

/**
 * Server part of "Fraction bakery" (ENH-0044, ENH-0048, ENH-0049). The client reports each question as its
 * compact parameters (`{kind, shape, n, d, n2?, d2?, k?, blank?}`), the answer chosen and how long it took; the
 * server works out the right answer itself (`isRightChoice`, whole numbers only), then the XP,
 * streak bonus and stars (`src/shared/game/scoring.ts`) and the level
 * (`src/shared/game/levels.ts`), exactly as for Math. A claimed score is never read.
 */

const part = z.number().int().min(0).max(MAX_PART);
/** ENH-0049: a percent/decimal question may be in hundredths (7/100). */
const firstPart = z.number().int().min(0).max(100);
/** ENH-0049: a percent or decimal answer, as whole hundredths (never a float). */
const hundredths = z.number().int().min(0).max(100);
/** Up to 100 for a hundredths answer (99/100, ENH-0049); `isValidChoice` keeps 48 elsewhere. */
const chosenPart = z.number().int().min(0).max(100);

export const fractionAnswer = z.object({
  kind: z.enum(KINDS),
  shape: z.enum(SHAPES),
  /** At most 12, except percent/decimal hundredths (`isValidQuestion` checks the real range). */
  n: firstPart,
  d: firstPart,
  /** Only `compare` has a second fraction. */
  n2: part.optional(),
  d2: part.optional(),
  /** Only `equiv` (ENH-0048): every slice cut into k, and which number is hidden. */
  k: z.number().int().min(MIN_FACTOR).max(MAX_FACTOR).optional(),
  blank: z.enum(BLANKS).optional(),
  /**
   * name/pick/equiv/simplify: the fraction picked (equiv: the hidden side completed);
   * half/compare: `gt`, `lt` or `eq`; toPercent/toDecimal (ENH-0049): whole hundredths (75 =
   * 75 % = 0.75); fromPercent/fromDecimal: the fraction picked.
   */
  chosen: z.union([z.object({ n: chosenPart, d: chosenPart }), z.enum(RELATIONS), hundredths]),
  /** Time to answer, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

/**
 * Exactly 10 answers, each a question the game can ask (`isValidQuestion`: a shape, d from
 * 2, 3, 4, 5, 6, 8, 10, 12, 1 to d - 1 coloured, compare pairs of a known type, equiv with both
 * fractions drawable, simplify with something to divide by; ENH-0049 percent/decimal kinds: the
 * bar, n/d in simplest form with d from 2, 4, 5, 10, 100) with a possible
 * answer of the right type, no question twice (`roundKey`: 3/8 vs 5/8 and 5/8 vs 3/8 are one
 * question). Anything else is not a round the game could have
 * asked: `400 VALIDATION`, nothing stored.
 */
export const fractionResult = z
  .object({ answers: z.array(fractionAnswer).length(ROUND_LENGTH) })
  .superRefine((result, ctx) => {
    result.answers.forEach((a, i) => {
      if (!isValidQuestion(a) || !isValidChoice(a, a.chosen)) {
        ctx.addIssue({ code: 'custom', path: ['answers', i], message: 'not a question we ask' });
      }
    });
    if (new Set(result.answers.map(roundKey)).size !== result.answers.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'a question is asked twice' });
    }
  });

export type FractionResult = z.infer<typeof fractionResult>;
export type FractionAnswer = FractionResult['answers'][number];

/**
 * Shape version of `FractionData` (the manifest `version`), the same fields as Math's data.
 * 1 (ENH-0044). Later slices (ENH-0048, ENH-0049) only add levels and kinds; a rollback just
 * clamps the level. Bump this (and keep `normalizeData` reading the old shape) only when
 * `FractionData` itself changes.
 */
export const FRACTION_DATA_VERSION = 1;

export interface FractionData {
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
export const isRight = (a: FractionAnswer): boolean => isRightChoice(a, a.chosen);

export function initialData(): FractionData {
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

/** Any stored data (`{}` or junk) as valid `FractionData`. Never throws. */
export function normalizeData(value: unknown): FractionData {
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

export const fractionServer: AppServer<FractionResult, FractionData> = {
  resultSchema: fractionResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<FractionData>, result: FractionResult, now: Date) {
    const data = normalizeData(prev.data);
    const score = scoreRound(result.answers.map((a) => ({ right: isRight(a), ms: a.ms })));
    const step = nextLevelState(
      {
        level: clampFractionLevel(prev.level),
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
