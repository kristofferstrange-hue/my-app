/**
 * The robot (ENH-0062). `run()` is the only place that decides whether a list of steps brings
 * the robot to its goal; the client animates its answer and the server scores with it.
 */

/** F = forward one square, L / R = a quarter turn on the spot. */
export type Step = 'F' | 'L' | 'R';
/** 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;

export interface Pose {
  /** Square number, row by row from the top left (`y * size + x`). */
  cell: number;
  dir: Dir;
}

export interface Grid {
  size: number;
  start: Pose;
  goal: number;
  /** Squares with a rock, in ascending order. */
  rocks: readonly number[];
}

/** What the kid builds: a list like "FFRF", done `times` times. */
export interface Program {
  steps: string;
  times: number;
}

export type Outcome = 'goal' | 'rock' | 'edge' | 'end';

export interface Run {
  outcome: Outcome;
  /** Steps carried out, counted over all repeats; the last one is where the robot stopped. */
  step: number;
  /** The start, then the pose after each step (a bump leaves the robot where it was). */
  path: Pose[];
}

const DX = [0, 1, 0, -1] as const;
const DY = [-1, 0, 1, 0] as const;

/** Stops at the goal (also before the list ends), at a rock or edge, or when the list ends. */
export function run(grid: Grid, { steps, times }: Program): Run {
  const { size, goal, rocks } = grid;
  let { cell, dir } = grid.start;
  const path: Pose[] = [{ cell, dir }];
  const total = steps.length * times;
  for (let i = 0; i < total; i++) {
    const step = steps[i % steps.length];
    if (step === 'F') {
      const x = (cell % size) + DX[dir];
      const y = Math.floor(cell / size) + DY[dir];
      const out = x < 0 || y < 0 || x >= size || y >= size;
      if (out || rocks.includes(y * size + x)) {
        path.push({ cell, dir });
        return { outcome: out ? 'edge' : 'rock', step: i + 1, path };
      }
      cell = y * size + x;
    } else {
      dir = ((dir + (step === 'R' ? 1 : 3)) % 4) as Dir;
    }
    path.push({ cell, dir });
    if (cell === goal) return { outcome: 'goal', step: i + 1, path };
  }
  return { outcome: 'end', step: total, path };
}

/** Where in the list step number `step` (counted over all repeats) is: both from 1. */
export function placeInList(step: number, length: number): { step: number; lap: number } {
  return { step: ((step - 1) % length) + 1, lap: Math.floor((step - 1) / length) + 1 };
}
