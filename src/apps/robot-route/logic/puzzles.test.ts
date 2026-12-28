import { describe, expect, it } from 'vitest';
import {
  gridKey,
  LEVELS,
  makePuzzle,
  makeRound,
  PUZZLE_COUNT,
  ROUND_LENGTH,
  seededRng,
  shortestRoute,
  type Puzzle,
} from './puzzles';
import { run } from './simulate';

const LEVEL_NOS = [1, 2, 3, 4, 5];
const allOf = (level: number): Puzzle[] =>
  Array.from({ length: PUZZLE_COUNT }, (_, n) => makePuzzle(level, n));

describe('makePuzzle: every puzzle of every level', () => {
  it.each(LEVEL_NOS)('level %i: inside its rules and solvable within its limits', (level) => {
    const rules = LEVELS[level]!;
    for (const p of allOf(level)) {
      const what = `level ${level}, n ${p.n}`;
      const cells = p.size * p.size;
      expect(p.size, what).toBe(rules.size);
      const used = [p.start.cell, p.goal, ...p.rocks];
      expect(new Set(used).size, `${what}: everything on its own square`).toBe(used.length);
      expect(
        used.every((c) => Number.isInteger(c) && c >= 0 && c < cells),
        what,
      ).toBe(true);
      expect(p.rocks.length, what).toBeGreaterThanOrEqual(rules.rocks[0]);
      expect(p.rocks.length, what).toBeLessThanOrEqual(rules.rocks[1]);

      // The route we show really works, and the kid could have built it.
      expect(run(p, p.solution).outcome, what).toBe('goal');
      expect(p.solution.steps.length, what).toBeLessThanOrEqual(rules.maxSteps);
      expect(p.solution.times, what).toBeLessThanOrEqual(rules.maxTimes);

      const shortest = shortestRoute(p)!;
      expect(run(p, { steps: shortest, times: 1 }).outcome, what).toBe('goal');
      if (rules.route) {
        expect(shortest.length, what).toBeGreaterThanOrEqual(rules.route[0]);
        expect(shortest.length, what).toBeLessThanOrEqual(rules.route[1]);
      } else {
        // Repeat is really needed.
        expect(shortest.length, what).toBeGreaterThan(rules.maxSteps);
        expect(p.solution.times, what).toBeGreaterThan(1);
      }
    }
  });

  it('is pure: the same puzzle every time', () => {
    for (const level of LEVEL_NOS) expect(makePuzzle(level, 17)).toEqual(makePuzzle(level, 17));
  });

  it('refuses levels and numbers it does not have', () => {
    for (const [level, n] of [
      [0, 0],
      [6, 0],
      [1, -1],
      [1, 200],
      [1, 1.5],
    ] as const) {
      expect(() => makePuzzle(level, n), `${level}/${n}`).toThrow(RangeError);
    }
  });

  // A change to the generator changes grids that open rounds are played on: make it on purpose.
  it('a few grids per level are pinned', () => {
    expect(
      LEVEL_NOS.flatMap((l) => [0, 99, 199].map((n) => `${l}/${n} ${gridKey(makePuzzle(l, n))}`)),
    ).toMatchInlineSnapshot(`
      [
        "1/0 4:14:3:5:",
        "1/99 4:2:1:14:",
        "1/199 4:8:1:1:",
        "2/0 4:15:1:5:3.10",
        "2/99 4:14:3:2:0.6.8.11",
        "2/199 4:7:1:4:3.9.12.14",
        "3/0 5:24:1:16:2.3.8.9.17.21",
        "3/99 5:24:2:14:0.11.12.17.19.21.22",
        "3/199 5:20:2:18:5.8.10.15.22.23",
        "4/0 5:4:3:14:1.2.9.22.23.24",
        "4/99 5:24:2:6:0.3.5.7.15",
        "4/199 5:10:0:2:0.5.23",
        "5/0 6:33:3:21:0.4.14.15.18.26.27",
        "5/99 6:15:3:17:2.7.8.9.16.25.31.34",
        "5/199 6:35:0:0:3.10.11.16.17.23.25.33",
      ]
    `);
  });
});

describe('makeRound', () => {
  it('5 different grids of the level, also on level 1 where some numbers share a grid', () => {
    expect(new Set(allOf(1).map(gridKey)).size).toBeLessThan(PUZZLE_COUNT);
    for (const level of LEVEL_NOS) {
      for (let seed = 0; seed < 100; seed++) {
        const round = makeRound(level, seededRng(seed));
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(round.every((p) => p.level === level)).toBe(true);
        expect(new Set(round.map(gridKey)).size).toBe(ROUND_LENGTH);
      }
    }
  });
});

describe('shortestRoute', () => {
  it('goes around rocks, and says null when there is no way', () => {
    // Robot top left facing right, flag top right, a rock between them.
    const grid = { size: 3, start: { cell: 0, dir: 1 as const }, goal: 2, rocks: [1] };
    expect(shortestRoute(grid)).toBe('RFLFFLF');
    expect(shortestRoute({ ...grid, rocks: [1, 3] })).toBeNull();
  });
});
