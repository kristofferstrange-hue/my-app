import { clampLevel } from '../../../shared/game/levels';
import { run, type Dir, type Grid, type Program, type Step } from './simulate';

/**
 * The puzzles of "Robot route" (ENH-0062). `makePuzzle(level, n)` is a pure seeded function used
 * by BOTH sides: the client draws the grid, the server rebuilds the same grid from `{level, n}`,
 * so a grid is never sent. Changing anything here changes the grids: `puzzles.test.ts` has a
 * snapshot that will notice (an open round in a tab would then be judged on another grid).
 */

export const MAX_LEVEL = 5;
/** Puzzles per level: n is 0 .. PUZZLE_COUNT - 1. */
export const PUZZLE_COUNT = 200;
/** Puzzles in one round. */
export const ROUND_LENGTH = 5;
/** Tries on each puzzle. */
export const MAX_TRIES = 3;
/** Solving in this many tries or fewer gives the second route point. */
export const FULL_POINTS_TRIES = 2;
/** Two route points a puzzle: what `scoreRound` sees as "10 answers". */
export const MAX_POINTS = ROUND_LENGTH * 2;
const MAX_ATTEMPTS = 5000;

export interface LevelRules {
  /** The grid is `size` x `size`. */
  size: number;
  rocks: readonly [number, number];
  /** Shortest route in steps (levels without repeat). */
  route?: readonly [number, number];
  /** Longest list. On repeat levels every plain route is longer than this. */
  maxSteps: number;
  /** "Do the list N times": 1 = no repeat on this level. */
  maxTimes: number;
}

export const LEVELS: Record<number, LevelRules> = {
  1: { size: 4, rocks: [0, 0], route: [3, 5], maxSteps: 8, maxTimes: 1 },
  2: { size: 4, rocks: [2, 4], route: [4, 7], maxSteps: 10, maxTimes: 1 },
  3: { size: 5, rocks: [5, 8], route: [7, 11], maxSteps: 14, maxTimes: 1 },
  4: { size: 5, rocks: [3, 6], maxSteps: 4, maxTimes: 4 },
  5: { size: 6, rocks: [6, 10], maxSteps: 6, maxTimes: 5 },
};

export interface Puzzle extends Grid {
  level: number;
  n: number;
  maxSteps: number;
  maxTimes: number;
  /** One way that works, shown after the third miss. Never the only one that counts. */
  solution: Program;
}

export const clampRobotLevel = (level: number): number => clampLevel(level, MAX_LEVEL);
export const rulesOf = (level: number): LevelRules => LEVELS[clampRobotLevel(level)]!;

export type Rng = () => number;

/** mulberry32, as in the other games. */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

const STEP_LIST: readonly Step[] = ['F', 'L', 'R'];

/**
 * A shortest plain route (no repeat) as a list of steps, or null when there is none:
 * breadth-first over cell + direction. Forward is tried first, so routes look natural.
 */
export function shortestRoute(grid: Grid): string | null {
  const { size, start, goal } = grid;
  const rocks = new Set(grid.rocks);
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const first = start.cell * 4 + start.dir;
  const from = new Map<number, { prev: number; step: Step } | null>([[first, null]]);
  const queue = [first];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!;
    const cell = at >> 2;
    const dir = at & 3;
    for (const step of STEP_LIST) {
      let next: number;
      if (step === 'F') {
        const x = (cell % size) + DX[dir]!;
        const y = Math.floor(cell / size) + DY[dir]!;
        if (x < 0 || y < 0 || x >= size || y >= size || rocks.has(y * size + x)) continue;
        next = (y * size + x) * 4 + dir;
      } else {
        next = cell * 4 + ((dir + (step === 'R' ? 1 : 3)) & 3);
      }
      if (from.has(next)) continue;
      from.set(next, { prev: at, step });
      if (next >> 2 === goal) {
        let steps = '';
        for (let s = from.get(next); s; s = from.get(s.prev)) steps = s.step + steps;
        return steps;
      }
      queue.push(next);
    }
  }
  return null;
}

/** `count` different cells that are not in `taken`, or null when there is no room. */
function placeRocks(rng: Rng, size: number, count: number, taken: ReadonlySet<number>) {
  const free = Array.from({ length: size * size }, (_, c) => c).filter((c) => !taken.has(c));
  if (free.length < count) return null;
  const rocks: number[] = [];
  for (let i = 0; i < count; i++) rocks.push(free.splice(int(rng, 0, free.length - 1), 1)[0]!);
  return rocks.sort((a, b) => a - b);
}

/** Levels 1-3: a random grid whose shortest route has a length in the level's range. */
function plainTry(rng: Rng, rules: LevelRules): (Grid & { solution: Program }) | null {
  const { size } = rules;
  const [lo, hi] = rules.route!;
  const start = { cell: int(rng, 0, size * size - 1), dir: int(rng, 0, 3) as Dir };
  const goal = int(rng, 0, size * size - 1);
  if (goal === start.cell) return null;
  const rocks = placeRocks(rng, size, int(rng, ...rules.rocks), new Set([start.cell, goal]));
  if (!rocks) return null;
  const grid = { size, start, goal, rocks };
  const steps = shortestRoute(grid);
  if (!steps || steps.length < lo || steps.length > hi) return null;
  return { ...grid, solution: { steps, times: 1 } };
}

/**
 * Levels 4-5: a random list done a number of times makes the route; the goal is where it ends and
 * the rocks lie off its path. Kept only when every plain route is longer than the list allows, so
 * repeat is really needed.
 */
function repeatTry(rng: Rng, rules: LevelRules): (Grid & { solution: Program }) | null {
  const { size, maxSteps, maxTimes } = rules;
  const start = { cell: int(rng, 0, size * size - 1), dir: int(rng, 0, 3) as Dir };
  const length = int(rng, 2, maxSteps);
  let steps = '';
  for (let i = 0; i < length; i++) steps += rng() < 0.55 ? 'F' : rng() < 0.5 ? 'L' : 'R';
  // A turn and straight back again teaches nothing.
  if (/LR|RL/.test(steps + steps)) return null;
  const times = int(rng, 2, maxTimes);
  const walk = run({ size, start, goal: -1, rocks: [] }, { steps, times });
  if (walk.outcome !== 'end') return null;
  const goal = walk.path.at(-1)!.cell;
  const before = walk.path.slice(0, 1 + (times - 1) * length);
  if (goal === start.cell || before.some((p) => p.cell === goal)) return null;
  const taken = new Set(walk.path.map((p) => p.cell));
  const rocks = placeRocks(rng, size, int(rng, ...rules.rocks), taken);
  if (!rocks) return null;
  const grid = { size, start, goal, rocks };
  const plain = shortestRoute(grid);
  if (!plain || plain.length <= maxSteps) return null;
  return { ...grid, solution: { steps, times } };
}

/** Puzzle `n` (0 .. 199) of `level` (1 .. 5): always the same grid, on every machine. */
export function makePuzzle(level: number, n: number): Puzzle {
  const rules = LEVELS[level];
  if (!rules || !Number.isInteger(n) || n < 0 || n >= PUZZLE_COUNT) {
    throw new RangeError(`no puzzle ${n} on level ${level}`);
  }
  const rng = seededRng(level * 1_000_003 + n * 7919);
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const made = rules.maxTimes > 1 ? repeatTry(rng, rules) : plainTry(rng, rules);
    if (made) {
      return { level, n, maxSteps: rules.maxSteps, maxTimes: rules.maxTimes, ...made };
    }
  }
  throw new Error(`robot-route: no puzzle for level ${level}, n ${n}`);
}

/** Two puzzles with the same key look the same to a kid (n can differ, level 1 has few grids). */
export const gridKey = (g: Grid): string =>
  [g.size, g.start.cell, g.start.dir, g.goal, g.rocks.join('.')].join(':');

/** A round: 5 puzzles of `level`, no grid twice. */
export function makeRound(level: number, rng: Rng): Puzzle[] {
  const at = clampRobotLevel(level);
  const seen = new Set<string>();
  const round: Puzzle[] = [];
  while (round.length < ROUND_LENGTH) {
    const puzzle = makePuzzle(at, int(rng, 0, PUZZLE_COUNT - 1));
    const key = gridKey(puzzle);
    if (seen.has(key)) continue;
    seen.add(key);
    round.push(puzzle);
  }
  return round;
}
