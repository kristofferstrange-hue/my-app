import { describe, expect, it } from 'vitest';
import { scoreRound } from '../../shared/game/scoring';
import { gridKey, LEVELS, makePuzzle, makeRound, PUZZLE_COUNT, seededRng } from './logic/puzzles';
import { run, type Program } from './logic/simulate';
import {
  initialData,
  normalizeData,
  robotResult,
  robotServer,
  type RobotPuzzleResult,
  type RobotResult,
} from './server';

const NOW = new Date('2026-12-28T12:00:00.000Z');

/** A list that never reaches the flag: turning on the spot. */
const MISS: Program = { steps: 'L', times: 1 };

/** A real round; per puzzle '1' '2' '3' = solved in that try, 'x' = never, 'f' = too fast. */
function round(pattern = '11111', level = 1, seed = 42): RobotResult {
  const puzzles = makeRound(level, seededRng(seed)).map((p, i): RobotPuzzleResult => {
    const ch = pattern[i]!;
    const misses = ch === 'x' ? 3 : ch === 'f' ? 0 : Number(ch) - 1;
    const tries = Array.from({ length: misses }, () => MISS);
    if (ch !== 'x') tries.push(p.solution);
    return { n: p.n, tries, ms: ch === 'f' ? 299 : 9000 };
  });
  return { level, puzzles };
}

const ok = (body: unknown) => robotResult.safeParse(body).success;

/** A real round with puzzle `i` changed. */
function patched(patch: (p: RobotPuzzleResult) => object, level = 1, i = 2) {
  const r = round('11111', level);
  return { ...r, puzzles: r.puzzles.map((p, at) => (at === i ? { ...p, ...patch(p) } : p)) };
}

describe('robotResult: real rounds', () => {
  it('accepts every pattern of tries on every level', () => {
    for (let level = 1; level <= 5; level++)
      for (let seed = 0; seed < 40; seed++) {
        expect(ok(round('123x1', level, seed)), `level ${level} seed ${seed}`).toBe(true);
      }
  });

  it('two different lists that both reach the flag are both right, also a detour', () => {
    for (const p of makeRound(1, seededRng(42))) {
      const detour = { steps: `LR${p.solution.steps}`, times: 1 };
      expect(run(p, p.solution).outcome).toBe('goal');
      expect(run(p, detour).outcome).toBe('goal');
    }
    const straight = round();
    const around = {
      ...straight,
      puzzles: straight.puzzles.map((p) => ({
        ...p,
        tries: [{ steps: `LR${p.tries[0]!.steps}`, times: 1 }],
      })),
    };
    const xp = (r: RobotResult) =>
      robotServer.applyResult(robotServer.initialProgress(), robotResult.parse(r), NOW).xpAwarded;
    expect(xp(around)).toBe(116);
    expect(xp(around)).toBe(xp(straight));
  });

  it('steps after the flag do no harm: passing onto it counts', () => {
    expect(ok(patched((p) => ({ tries: [{ steps: `${p.tries[0]!.steps}LL`, times: 1 }] })))).toBe(
      true,
    );
  });
});

describe('robotResult: forged rounds get 400 VALIDATION', () => {
  const good = round();
  const twins = (() => {
    // Two numbers on level 1 with the same grid.
    const seen = new Map<string, number>();
    for (let n = 0; n < PUZZLE_COUNT; n++) {
      const key = gridKey(makePuzzle(1, n));
      if (seen.has(key)) return [seen.get(key)!, n] as const;
      seen.set(key, n);
    }
    throw new Error('level 1 has no twins');
  })();
  const solvedIn1 = (n: number, level = 1): RobotPuzzleResult => ({
    n,
    tries: [makePuzzle(level, n).solution],
    ms: 9000,
  });

  it.each<[string, unknown]>([
    ['an extra field on the round', { ...good, score: 10 }],
    ['an extra field on a puzzle: solved', patched(() => ({ solved: true }))],
    ['an extra field on a puzzle: a grid', patched((p) => ({ grid: makePuzzle(1, p.n) }))],
    ['an extra field on a try', patched((p) => ({ tries: [{ ...p.tries[0], outcome: 'goal' }] }))],
    ['level 0', { ...good, level: 0 }],
    ['level 6', { ...good, level: 6 }],
    ['no level', { puzzles: good.puzzles }],
    ['puzzle number -1', patched(() => ({ n: -1 }))],
    ['puzzle number 200', patched(() => ({ n: 200 }))],
    ['puzzle number 1.5', patched(() => ({ n: 1.5 }))],
    ['the same puzzle twice', { ...good, puzzles: [...good.puzzles.slice(1), good.puzzles[1]] }],
    ['4 puzzles', { ...good, puzzles: good.puzzles.slice(1) }],
    ['6 puzzles', { ...good, puzzles: [...good.puzzles, solvedIn1(twins[0])] }],
    ['an empty list', patched(() => ({ tries: [{ steps: '', times: 1 }] }))],
    [
      'an unknown step',
      patched((p) => ({ tries: [{ steps: `${p.tries[0]!.steps}B`, times: 1 }] })),
    ],
    ['no tries', patched(() => ({ tries: [] }))],
    ['4 tries', patched((p) => ({ tries: [MISS, MISS, MISS, p.tries[0]] }))],
    ['a try after the goal', patched((p) => ({ tries: [p.tries[0], MISS] }))],
    ['two tries at the goal', patched((p) => ({ tries: [p.tries[0], p.tries[0]] }))],
    ['given up after 1 try', patched(() => ({ tries: [MISS] }))],
    ['given up after 2 tries', patched(() => ({ tries: [MISS, MISS] }))],
    ['a billion repeats', patched(() => ({ tries: [{ steps: 'L', times: 1e9 }] }), 5)],
    ['times 0', patched((p) => ({ tries: [{ ...p.tries[0], times: 0 }] }))],
    ['a negative time', patched(() => ({ ms: -1 }))],
    ['no time', patched(() => ({ ms: undefined }))],
    ['nothing', {}],
    ['null', null],
  ])('%s', (_what, body) => {
    expect(ok(good)).toBe(true);
    expect(ok(body)).toBe(false);
  });

  it('two numbers with the same grid count as the same puzzle', () => {
    const others = Array.from({ length: PUZZLE_COUNT }, (_, n) => n)
      .filter((n) => gridKey(makePuzzle(1, n)) !== gridKey(makePuzzle(1, twins[0])))
      .slice(0, 3)
      .map((n) => solvedIn1(n));
    const body = (n: number) => ({
      level: 1,
      puzzles: [solvedIn1(twins[0]), solvedIn1(n), ...others],
    });
    expect(ok(body(twins[1]))).toBe(false);
    expect(ok(body(150))).toBe(true);
  });

  it.each([1, 2, 3, 4, 5])('level %i: a list over its limit, repeat over its limit', (level) => {
    const { maxSteps, maxTimes } = LEVELS[level]!;
    const three = (t: Program) => patched(() => ({ tries: [t, t, t] }), level);
    expect(ok(three({ steps: 'L'.repeat(maxSteps), times: maxTimes }))).toBe(true);
    expect(ok(three({ steps: 'L'.repeat(maxSteps + 1), times: 1 }))).toBe(false);
    // On levels 1-3 the limit is 1: any repeat is refused.
    expect(ok(three({ steps: 'L', times: maxTimes + 1 }))).toBe(false);
  });
});

describe('applyResult (the server decides everything)', () => {
  const start = robotServer.initialProgress();
  const play = (r: RobotResult, prev = start) =>
    robotServer.applyResult(prev, robotResult.parse(r), NOW);

  it('a perfect round: 10 route points, 116 XP, 3 stars', () => {
    const { next, xpAwarded } = play(round('12121'));
    expect(xpAwarded).toBe(116);
    expect(next.data).toMatchObject({ last: 10, best: 10, lastStars: 3, bestStreak: 10 });
  });

  it('2 points in the first or second try, 1 in the third, 0 when not solved', () => {
    const { next, xpAwarded } = play(round('123x1'));
    const r = { right: true, ms: 9000 };
    const w = { right: false, ms: 9000 };
    expect(xpAwarded).toBe(scoreRound([r, r, r, r, r, w, w, w, r, r]).xp);
    expect(next.data).toMatchObject({ rounds: 1, last: 7, lastPlayedAt: NOW.toISOString() });
  });

  it('too fast counts for nothing', () => {
    const { next, xpAwarded } = play(round('fffff'));
    expect(xpAwarded).toBe(0);
    expect(next.data).toMatchObject({ last: 10, lastCounted: 0 });
  });

  it('9 of 10 twice = up, 5 or fewer twice = down with XP kept, level 5 is the top', () => {
    let p = play(round('11113')).next;
    expect(p).toMatchObject({ level: 1, data: { last: 9, lastNote: 'oneMore' } });
    p = play(round('11113', 1, 7), p).next;
    expect(p).toMatchObject({ level: 2, data: { lastNote: 'up' } });
    const { xp } = p;
    p = play(round('11xxx', 2), p).next;
    p = play(round('11xxx', 2, 7), p).next;
    expect(p).toMatchObject({ level: 1, data: { lastNote: 'down' } });
    expect(p.xp).toBeGreaterThan(xp);
    expect(play(round('11111', 5), { ...start, level: 5 }).next.level).toBe(5);
  });

  it('a round from another level than the stored one is kept (level changed in another tab)', () => {
    expect(play(round('11111', 3), { ...start, level: 2 }).xpAwarded).toBe(116);
  });

  it('reads any stored data safely', () => {
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ rounds: -1, best: 99, lastNote: 'nope' })).toEqual(initialData());
    expect(robotServer.migrate!(0, { rounds: 3 })).toMatchObject({ rounds: 3 });
  });
});
