import { describe, expect, it } from 'vitest';
import { placeInList, run, type Grid } from './simulate';

/**
 *   0 1 2      robot on 6 facing up, flag on 2, rock on 4
 *   3 # 5
 *   ^ 7 8
 */
const grid: Grid = { size: 3, start: { cell: 6, dir: 0 }, goal: 2, rocks: [4] };
const go = (steps: string, times = 1) => run(grid, { steps, times });

describe('run', () => {
  it('goal: the shortest route, and a detour', () => {
    expect(go('FFRFF')).toMatchObject({ outcome: 'goal', step: 5 });
    expect(go('RFFLFF')).toMatchObject({ outcome: 'goal', step: 6 });
  });

  it('goal in the middle of the list: the robot stops there', () => {
    const r = go('FFRFFFFF');
    expect(r).toMatchObject({ outcome: 'goal', step: 5 });
    expect(r.path).toHaveLength(6);
    expect(r.path.at(-1)).toEqual({ cell: 2, dir: 1 });
  });

  it('rock: stops at that step, on the square before the rock', () => {
    const r = go('FRFF');
    expect(r).toMatchObject({ outcome: 'rock', step: 3 });
    expect(r.path.at(-1)).toEqual({ cell: 3, dir: 1 });
  });

  it('edge: on all four sides', () => {
    expect(go('FFF')).toMatchObject({ outcome: 'edge', step: 3 });
    expect(go('LF')).toMatchObject({ outcome: 'edge', step: 2 });
    expect(go('RRF')).toMatchObject({ outcome: 'edge', step: 3 });
    expect(go('RFFF')).toMatchObject({ outcome: 'edge', step: 4 });
  });

  it('end: the list runs out', () => {
    expect(go('FF')).toMatchObject({ outcome: 'end', step: 2 });
    expect(go('LLLL').path.map((p) => p.dir)).toEqual([0, 3, 2, 1, 0]);
  });

  it('repeat: the list again and again, steps counted on', () => {
    // FFR, FFR reaches the flag in the second time through.
    expect(go('FFR', 2)).toMatchObject({ outcome: 'goal', step: 5 });
    expect(go('F', 4)).toMatchObject({ outcome: 'edge', step: 3 });
    expect(go('R', 3)).toMatchObject({ outcome: 'end', step: 3 });
  });
});

it('placeInList: the step in the list and the time through it', () => {
  expect(placeInList(3, 5)).toEqual({ step: 3, lap: 1 });
  expect(placeInList(4, 4)).toEqual({ step: 4, lap: 1 });
  expect(placeInList(5, 4)).toEqual({ step: 1, lap: 2 });
});
