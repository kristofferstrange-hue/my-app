import { z } from '../../shared/zod';
import {
  LEVEL_CHANGES,
  LEVEL_NOTES,
  nextLevelState,
  ROUNDS_TO_CHANGE,
  type LevelChange,
  type LevelNote,
} from '../../shared/game/levels';
import {
  MAX_ROUND_XP,
  MAX_STARS,
  scoreRound,
  type GameAnswer,
  type Stars,
} from '../../shared/game/scoring';
import type { AppProgress, AppServer } from '../types';
import {
  clampRobotLevel,
  FULL_POINTS_TRIES,
  gridKey,
  LEVELS,
  makePuzzle,
  MAX_LEVEL,
  MAX_POINTS,
  MAX_TRIES,
  PUZZLE_COUNT,
  ROUND_LENGTH,
} from './logic/puzzles';
import { run } from './logic/simulate';

/**
 * Server part of "Robot route" (ENH-0062). The client reports the level it played and, for each
 * puzzle, its number and the lists that were tried. The server rebuilds every grid from
 * `{level, n}`, runs every list itself (`run`) and works out the points, then the XP, stars and
 * level exactly as in the other games. Objects are strict here: a claimed `solved`, `score` or
 * grid is refused (`400 VALIDATION`), not just ignored.
 */

const LONGEST_LIST = Math.max(...Object.values(LEVELS).map((l) => l.maxSteps));
const MOST_TIMES = Math.max(...Object.values(LEVELS).map((l) => l.maxTimes));

const robotTry = z.strictObject({
  /** The list, one letter a step: F forward, L turn left, R turn right. */
  steps: z
    .string()
    .min(1)
    .max(LONGEST_LIST)
    .regex(/^[FLR]+$/),
  /** "Do the list N times"; 1 on levels without repeat. */
  times: z.number().int().min(1).max(MOST_TIMES),
});

const robotPuzzle = z.strictObject({
  n: z
    .number()
    .int()
    .min(0)
    .max(PUZZLE_COUNT - 1),
  tries: z.array(robotTry).min(1).max(MAX_TRIES),
  /** From seeing the puzzle to the last Go, in milliseconds (capped at 10 minutes). */
  ms: z.number().int().min(0).max(600_000),
});

/**
 * Exactly 5 puzzles of one level, no grid twice, each with 1 to 3 tries the level allows; only the
 * last try may reach the goal, and a puzzle that was never solved has all 3 tries. The stored
 * level is not compared: a level change in another tab must not lose a round.
 */
export const robotResult = z
  .strictObject({
    level: z.number().int().min(1).max(MAX_LEVEL),
    puzzles: z.array(robotPuzzle).length(ROUND_LENGTH),
  })
  .superRefine(({ level, puzzles }, ctx) => {
    // Zod runs this also when a number or length above is out of range. Then the round is refused
    // already, and nothing here may look up such a level or run such a list (times: 1e9).
    if (ctx.issues.length > 0) return;
    const refuse = (i: number, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['puzzles', i], message });
    const { maxSteps, maxTimes } = LEVELS[level]!;
    const seen = new Set<string>();
    for (const [i, { n, tries }] of puzzles.entries()) {
      const puzzle = makePuzzle(level, n);
      const key = gridKey(puzzle);
      if (seen.has(key)) refuse(i, 'a puzzle is played twice');
      seen.add(key);
      if (tries.some((t) => t.steps.length > maxSteps)) refuse(i, 'the list is too long');
      if (tries.some((t) => t.times > maxTimes)) refuse(i, 'too many repeats');
      const solvedAt = tries.findIndex((t) => run(puzzle, t).outcome === 'goal');
      if (solvedAt === -1 && tries.length < MAX_TRIES) refuse(i, 'given up too early');
      if (solvedAt !== -1 && solvedAt < tries.length - 1) refuse(i, 'a try after the goal');
    }
  });

export type RobotResult = z.infer<typeof robotResult>;
export type RobotPuzzleResult = RobotResult['puzzles'][number];

/** Whether the robot reached the goal. Only the last try can (see `robotResult`). */
export const isSolved = (level: number, { n, tries }: RobotPuzzleResult): boolean =>
  run(makePuzzle(level, n), tries.at(-1)!).outcome === 'goal';

/**
 * Two route points a puzzle, as answers for the shared scoring: one for solving it, one for
 * solving it in the first or second try.
 */
export function pointsOf(level: number, puzzle: RobotPuzzleResult): GameAnswer[] {
  const solved = isSolved(level, puzzle);
  const { ms } = puzzle;
  return [
    { right: solved, ms },
    { right: solved && puzzle.tries.length <= FULL_POINTS_TRIES, ms },
  ];
}

/**
 * Shape version of `RobotData` (the manifest `version`), the same fields as Measuring
 * lab's data. `best`, `last` and `bestStreak` count route points (10 a round).
 */
export const ROBOT_DATA_VERSION = 1;

export interface RobotData {
  rounds: number;
  /** Most route points in one round. */
  best: number;
  /** Route points in the last round. */
  last: number;
  /** Route points in the last round that counted (not too fast), as in Math (ENH-0037). */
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
  /** Longest run of route points in one round, ever. */
  bestStreak: number;
}

export function initialData(): RobotData {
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

/** Any stored data (`{}` or junk) as valid `RobotData`. Never throws. */
export function normalizeData(value: unknown): RobotData {
  const d = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const last = count(d.last, MAX_POINTS);
  return {
    rounds: count(d.rounds),
    best: count(d.best, MAX_POINTS),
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
    bestStreak: count(d.bestStreak, MAX_POINTS),
  };
}

export const robotServer: AppServer<RobotResult, RobotData> = {
  resultSchema: robotResult,
  initialProgress: () => ({ xp: 0, level: 1, data: initialData() }),
  applyResult(prev: AppProgress<RobotData>, result: RobotResult, now: Date) {
    const data = normalizeData(prev.data);
    const score = scoreRound(result.puzzles.flatMap((p) => pointsOf(result.level, p)));
    const step = nextLevelState(
      {
        level: clampRobotLevel(prev.level),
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
