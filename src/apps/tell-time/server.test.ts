import { describe, expect, it } from 'vitest';
import { MAX_XP_PER_ROUND, type AppProgress } from '../types';
import { MIN_PLAUSIBLE_MS, TRICKY_MAX } from './logic/levels';
import { tellTime } from './manifest';
import {
  initialData,
  MAX_LEVEL,
  normalizeData,
  TELL_TIME_DATA_VERSION,
  tellTimeServer,
  type TellTimeData,
  type TellTimeResult,
} from './server';

const T = new Date('2026-11-27T12:00:00.000Z');

type Answer = TellTimeResult['answers'][number];

/** A round of 10 at 1:30 .. 10:30 with the first `right` answers right. */
function round(right: number, ms = 2500): TellTimeResult {
  return {
    answers: Array.from({ length: 10 }, (_, i) => {
      const h = (i % 12) + 1;
      return { h, m: 30, chosen: i < right ? { h, m: 30 } : { h: (h % 12) + 1, m: 30 }, ms };
    }),
  };
}

/** A round from explicit answers, topped up with right answers at 11:00 .. (never tricky). */
function roundOf(answers: Answer[], ms = 2500): TellTimeResult {
  const filler = Array.from({ length: 10 - answers.length }, (_, i) => {
    const t = { h: ((i + 10) % 12) + 1, m: 0 };
    return { ...t, chosen: t, ms };
  });
  return { answers: [...answers, ...filler] };
}

const right = (h: number, m: number, ms = 2500): Answer => ({ h, m, chosen: { h, m }, ms });
const wrong = (h: number, m: number, ms = 2500): Answer => ({
  h,
  m,
  chosen: { h: (h % 12) + 1, m },
  ms,
});

const parse = (body: unknown) => tellTimeServer.resultSchema.safeParse(body);
const apply = (prev: AppProgress<TellTimeData>, result: TellTimeResult) =>
  tellTimeServer.applyResult(prev, result, T);
const start = tellTimeServer.initialProgress();
const at = (level: number, data: Partial<TellTimeData> = {}): AppProgress<TellTimeData> => ({
  xp: 500,
  level,
  data: { ...initialData(), ...data },
});

/** Plays `scores` in order from `prev`, returning every progress. */
function play(prev: AppProgress<TellTimeData>, scores: number[]) {
  const out: AppProgress<TellTimeData>[] = [];
  let p = prev;
  for (const s of scores) {
    p = apply(p, round(s)).next;
    out.push(p);
  }
  return out;
}

describe('tell-time resultSchema', () => {
  it('accepts exactly 10 answers {h, m, chosen, ms}', () => {
    expect(parse(round(5)).success).toBe(true);
    expect(parse({ answers: round(5).answers.slice(0, 9) }).success).toBe(false);
    expect(parse({ answers: [...round(5).answers, round(5).answers[0]] }).success).toBe(false);
  });

  it('bounds every number', () => {
    const one = (patch: object) => ({
      answers: round(5).answers.map((a, i) => (i ? a : { ...a, ...patch })),
    });
    expect(parse(one({ h: 0 })).success).toBe(false);
    expect(parse(one({ h: 13 })).success).toBe(false);
    expect(parse(one({ m: 60 })).success).toBe(false);
    expect(parse(one({ m: 1.5 })).success).toBe(false);
    expect(parse(one({ ms: -1 })).success).toBe(false);
    expect(parse(one({ ms: 600_001 })).success).toBe(false);
    expect(parse(one({ chosen: { h: 3 } })).success).toBe(false);
  });

  it('drops a claimed score and a claimed tricky list (the client never sends it)', () => {
    const parsed = parse({ ...round(1), correct: 10, xp: 999, tricky: [{ h: 1, m: 0 }] });
    expect(parsed.success && Object.keys(parsed.data)).toEqual(['answers']);
  });
});

describe('tell-time applyResult', () => {
  it('starts at level 1 with no XP, no counters and no tricky times (data version 2)', () => {
    expect(TELL_TIME_DATA_VERSION).toBe(2);
    expect(tellTime.version).toBe(TELL_TIME_DATA_VERSION);
    expect(start).toEqual({
      xp: 0,
      level: 1,
      data: {
        rounds: 0,
        best: 0,
        last: 0,
        lastPlayedAt: null,
        goodRounds: 0,
        hardRounds: 0,
        tricky: [],
        lastChange: null,
        lastNote: null,
        lastWrong: [],
        lastLearned: 0,
      },
    });
  });

  it('recomputes correctness and awards 10 XP per right answer', () => {
    const { next, xpAwarded } = apply(start, round(6));
    expect(xpAwarded).toBe(60);
    expect(next).toMatchObject({
      xp: 60,
      level: 1,
      data: { rounds: 1, best: 6, last: 6, lastPlayedAt: T.toISOString(), lastNote: 'stay' },
    });
  });

  it('is bounded: at most 100 XP per round', () => {
    const { xpAwarded } = apply(start, round(10));
    expect(xpAwarded).toBe(100);
    expect(xpAwarded).toBeLessThanOrEqual(MAX_XP_PER_ROUND);
  });

  it('level 2: 9 right -> stays with "one more"; 9 or 10 again -> level 3', () => {
    const [first, second] = play(at(2), [9, 10]);
    expect(first).toMatchObject({ level: 2, data: { goodRounds: 1, lastNote: 'oneMore' } });
    expect(first!.data.lastChange).toBeNull();
    expect(second).toMatchObject({
      level: 3,
      data: { goodRounds: 0, hardRounds: 0, lastChange: 'up', lastNote: 'up' },
    });
  });

  it('8 right does not move up and resets the good-round count', () => {
    const levels = play(at(2), [9, 8, 9]).map((p) => [p.level, p.data.goodRounds]);
    expect(levels).toEqual([
      [2, 1],
      [2, 0],
      [2, 1],
    ]);
  });

  it('level 5 is the top: two good rounds stay on 5, no level-up', () => {
    expect(MAX_LEVEL).toBe(5);
    const [a, b, c] = play(at(5), [10, 10, 9]);
    expect([a, b, c].map((p) => p!.level)).toEqual([5, 5, 5]);
    expect([a, b, c].map((p) => p!.data.lastNote)).toEqual(['top', 'top', 'top']);
    expect([a, b, c].every((p) => p!.data.lastChange === null)).toBe(true);
  });

  it('climbs from level 1 to 5 with two good rounds per level and stays there', () => {
    expect(play(start, Array(10).fill(9)).map((p) => p.level)).toEqual([
      1, 2, 2, 3, 3, 4, 4, 5, 5, 5,
    ]);
  });

  it('level 3: two hard rounds drop to level 2, XP unchanged, kind note', () => {
    const before = at(3);
    const [first, second] = play(before, [5, 3]);
    expect(first).toMatchObject({ level: 3, data: { hardRounds: 1, lastNote: 'stay' } });
    expect(second).toMatchObject({
      level: 2,
      data: { goodRounds: 0, hardRounds: 0, lastChange: 'down', lastNote: 'down' },
    });
    expect(second!.xp).toBeGreaterThanOrEqual(before.xp);
    expect(second!.xp).toBe(before.xp + 80);
  });

  it('one hard round alone does not drop; 6-8 between two hard rounds resets the count', () => {
    expect(play(at(3), [5, 7, 5]).map((p) => p.level)).toEqual([3, 3, 3]);
    expect(play(at(3), [5, 7, 5]).map((p) => p.data.hardRounds)).toEqual([1, 0, 1]);
    expect(play(at(3), [4, 9, 4]).map((p) => p.level)).toEqual([3, 3, 3]);
  });

  it('never below level 1: two hard rounds on level 1 give the encouraging note', () => {
    const [a, b] = play(at(1), [0, 0]);
    expect([a!.level, b!.level]).toEqual([1, 1]);
    expect(b!.data).toMatchObject({ lastNote: 'floor', lastChange: null, hardRounds: 0 });
  });

  it('answers under 300 ms never count as right for levels (but XP stays as today)', () => {
    const fast = round(10, MIN_PLAUSIBLE_MS - 1);
    const [a, b] = [apply(at(2), fast), apply(at(2, { hardRounds: 1 }), fast)];
    expect(a.xpAwarded).toBe(100);
    // 0 plausible right answers: a hard round, not a good one.
    expect(a.next.data).toMatchObject({ goodRounds: 0, hardRounds: 1 });
    expect(b.next.level).toBe(1);
    // Exactly 300 ms is plausible.
    expect(apply(at(2), round(10, MIN_PLAUSIBLE_MS)).next.data.goodRounds).toBe(1);
  });

  it('clamps a stored level outside 1..5 before levelling', () => {
    expect(apply({ ...start, level: 9 }, round(10)).next.level).toBe(5);
    expect(apply({ ...start, level: 0 }, round(0)).next.level).toBe(1);
  });

  it('never takes XP away (any sequence of rounds)', () => {
    let p = at(3);
    for (let i = 0; i < 200; i++) {
      const next = apply(p, round((i * 7) % 11)).next;
      expect(next.xp).toBeGreaterThanOrEqual(p.xp);
      expect(next.level).toBeGreaterThanOrEqual(1);
      expect(next.level).toBeLessThanOrEqual(5);
      p = next;
    }
  });

  it('keeps the best round', () => {
    const prev = at(2, { rounds: 3, best: 9, last: 9 });
    const { next } = apply(prev, round(4));
    expect(next.data).toMatchObject({ rounds: 4, best: 9, last: 4 });
    expect(next.xp).toBe(540);
    expect(next.level).toBe(2);
  });
});

describe('tell-time tricky times on the server (ENH-0032)', () => {
  it('a wrong 3:30 is stored as tricky, due next round; lastWrong lists it', () => {
    const { next } = apply(start, roundOf([wrong(3, 30)]));
    expect(next.data.tricky).toEqual([{ h: 3, m: 30, need: 2, right: 0, due: 2 }]);
    expect(next.data.lastWrong).toEqual([{ h: 3, m: 30 }]);
    expect(next.data.lastLearned).toBe(0);
  });

  it('learned after right answers in 2 different rounds: "learned 1"', () => {
    let p = apply(start, roundOf([wrong(3, 30)])).next; // round 1
    p = apply(p, roundOf([right(3, 30)])).next; // round 2
    expect(p.data.tricky).toEqual([{ h: 3, m: 30, need: 2, right: 1, due: 4 }]);
    expect(p.data.lastLearned).toBe(0);
    p = apply(p, roundOf([])).next; // round 3: not asked
    p = apply(p, roundOf([right(3, 30)])).next; // round 4
    expect(p.data.tricky).toEqual([]);
    expect(p.data.lastLearned).toBe(1);
  });

  it('a rushed wrong answer (under 2 s) needs 3 right answers', () => {
    let p = apply(start, roundOf([wrong(4, 15, 900)])).next;
    expect(p.data.tricky[0]).toMatchObject({ h: 4, m: 15, need: 3 });
    for (let i = 0; i < 2; i++) p = apply(p, roundOf([right(4, 15)])).next;
    expect(p.data.tricky).toHaveLength(1);
    p = apply(p, roundOf([right(4, 15)])).next;
    expect(p.data.tricky).toEqual([]);
  });

  it('a right answer under 300 ms does not count for learning', () => {
    let p = apply(start, roundOf([wrong(3, 30)])).next;
    p = apply(p, roundOf([right(3, 30, 100)])).next;
    expect(p.data.tricky[0]).toMatchObject({ right: 0, due: 2 });
  });

  it('keeps at most 20 tricky times, with only times, counts and round numbers', () => {
    let p = start;
    for (let r = 0; r < 3; r++) {
      const answers = Array.from({ length: 10 }, (_, i) => wrong((i % 12) + 1, r * 10 + i));
      p = apply(p, { answers }).next;
    }
    expect(p.data.tricky).toHaveLength(TRICKY_MAX);
    for (const t of p.data.tricky)
      expect(Object.keys(t).sort()).toEqual(['due', 'h', 'm', 'need', 'right']);
  });
});

describe('tell-time migrate (data version 1 -> 2)', () => {
  it('keeps the v1 round stats and starts with no tricky times and 0 counters', () => {
    const v1 = { rounds: 3, best: 9, last: 7, lastPlayedAt: '2026-11-20T10:00:00.000Z' };
    expect(tellTimeServer.migrate!(1, v1)).toEqual({ ...initialData(), ...v1 });
  });

  it('turns {} or junk into the initial data without errors', () => {
    expect(tellTimeServer.migrate!(1, {})).toEqual(initialData());
    expect(tellTimeServer.migrate!(1, null)).toEqual(initialData());
    expect(normalizeData('x')).toEqual(initialData());
    expect(
      normalizeData({ rounds: -1, goodRounds: 7, tricky: [{ h: 13, m: 0 }, 'x'], lastNote: 'no' }),
    ).toEqual(initialData());
  });

  it('a stored v1 row through the host keeps level and XP and plays on', () => {
    // What the host (src/worker/routes/apps-host.ts resolveProgress) does with an older row:
    // XP and level as stored, data through `migrate`.
    const progress: AppProgress<TellTimeData> = {
      xp: 300,
      level: 4,
      data: tellTimeServer.migrate!(1, { rounds: 3, best: 9, last: 9, lastPlayedAt: null }),
    };
    expect(progress).toMatchObject({ xp: 300, level: 4, data: { rounds: 3, tricky: [] } });
    const { next } = apply(progress, round(10));
    expect(next).toMatchObject({ xp: 400, level: 4, data: { rounds: 4, goodRounds: 1 } });
  });

  it('applyResult also copes with v1-shaped data passed straight in', () => {
    const prev = { xp: 50, level: 2, data: { rounds: 3, best: 9, last: 9, lastPlayedAt: null } };
    const { next } = apply(prev as never, round(4));
    expect(next.data).toMatchObject({ rounds: 4, best: 9, last: 4, hardRounds: 1 });
    // The 6 wrong times of this round, due in round 5.
    expect(next.data.tricky).toHaveLength(6);
    expect(next.data.tricky.every((t) => t.due === 5 && t.right === 0)).toBe(true);
  });
});
