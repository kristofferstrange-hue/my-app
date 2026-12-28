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

  it('rejects a round that asks the same time twice, on "answers" (ENH-0012)', () => {
    const answers = round(10).answers;
    const twice = { answers: answers.map((a, i) => (i === 9 ? { ...answers[0]! } : a)) };
    const parsed = parse(twice);
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues.map((i) => i.path)).toEqual([['answers']]);
    // 3:30 and 3:30 again with a different pick is still the same time asked.
    const picked = {
      answers: answers.map((a, i) => (i === 9 ? { ...answers[0]!, chosen: { h: 4, m: 30 } } : a)),
    };
    expect(parse(picked).success).toBe(false);
  });

  it('drops a claimed score and a claimed tricky list (the client never sends it)', () => {
    const parsed = parse({ ...round(1), correct: 10, xp: 999, tricky: [{ h: 1, m: 0 }] });
    expect(parsed.success && Object.keys(parsed.data)).toEqual(['answers']);
  });
});

describe('tell-time applyResult', () => {
  it('starts at level 1 with no XP, no counters and no tricky times (data version 3)', () => {
    expect(TELL_TIME_DATA_VERSION).toBe(3);
    expect(tellTime.version).toBe(TELL_TIME_DATA_VERSION);
    expect(start).toEqual({
      xp: 0,
      level: 1,
      data: {
        rounds: 0,
        best: 0,
        last: 0,
        lastCounted: 0,
        lastPlayedAt: null,
        goodRounds: 0,
        hardRounds: 0,
        tricky: [],
        lastChange: null,
        lastNote: null,
        lastWrong: [],
        lastLearned: 0,
        lastStars: 0,
        lastBonus: 0,
        bestStreak: 0,
      },
    });
  });

  it('recomputes correctness and awards 10 XP per right answer plus the streak bonus', () => {
    // 6 right in a row: 60 + 2 for the 3rd, 4th, 5th and 6th = 68 (ENH-0012).
    const { next, xpAwarded } = apply(start, round(6));
    expect(xpAwarded).toBe(68);
    expect(next).toMatchObject({
      xp: 68,
      level: 1,
      data: { rounds: 1, best: 6, last: 6, lastPlayedAt: T.toISOString(), lastNote: 'stay' },
    });
  });

  it('is bounded: a perfect round is 116 XP, at most 150 (ENH-0012)', () => {
    const { xpAwarded, next } = apply(start, round(10));
    expect(xpAwarded).toBe(116);
    expect(next.data).toMatchObject({ lastStars: 3, lastBonus: 16, bestStreak: 10 });
    expect(xpAwarded).toBeLessThanOrEqual(150);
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
    // 5 in a row (50 + 6) then 3 in a row (30 + 2).
    expect(second!.xp).toBe(before.xp + 88);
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

  it('answers under 300 ms never count as right for levels, and earn no XP (ENH-0012)', () => {
    const fast = round(10, MIN_PLAUSIBLE_MS - 1);
    const [a, b] = [apply(at(2), fast), apply(at(2, { hardRounds: 1 }), fast)];
    expect(a.xpAwarded).toBe(0);
    expect(a.next.data).toMatchObject({ last: 10, lastCounted: 0, lastStars: 0, lastBonus: 0 });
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
    expect(next.xp).toBe(544);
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

describe('tell-time stars and streak bonus on the server (ENH-0012)', () => {
  it('stars come from the server count of right answers that count', () => {
    const stars = [4, 5, 7, 8, 9, 10].map((n) => apply(start, round(n)).next.data.lastStars);
    expect(stars).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it('stores the streak bonus and the best streak ever', () => {
    let p = apply(start, round(10)).next;
    expect(p.data).toMatchObject({ lastBonus: 16, bestStreak: 10 });
    p = apply(p, round(4)).next;
    expect(p.data).toMatchObject({ lastBonus: 4, bestStreak: 10, lastStars: 0 });
  });

  it('a fast answer in the middle: 0 XP for it, the rest of the round still counts', () => {
    const answers = round(10).answers.map((a, i) => (i === 4 ? { ...a, ms: 100 } : a));
    const { xpAwarded, next } = apply(start, { answers });
    // Runs of 4 and 5 that count: 90 + 10.
    expect(xpAwarded).toBe(100);
    expect(next.data).toMatchObject({ last: 10, lastStars: 2, lastBonus: 10, bestStreak: 5 });
    expect(next.data.lastCounted).toBe(9); // ENH-0037: one too fast to count
  });

  it('applyResult never reads a level from the scoring (levels stay ENH-0032)', () => {
    // 10 right at level 2 without a good round before: still level 2 ("one more").
    expect(apply(at(2), round(10)).next).toMatchObject({ level: 2, data: { lastNote: 'oneMore' } });
  });
});

describe('tell-time migrate (data version 2 -> 3, ENH-0012)', () => {
  const v2 = {
    rounds: 7,
    best: 10,
    last: 9,
    lastPlayedAt: '2026-11-30T10:00:00.000Z',
    goodRounds: 1,
    hardRounds: 0,
    tricky: [{ h: 3, m: 30, need: 2, right: 1, due: 9 }],
    lastChange: null,
    lastNote: 'oneMore',
    lastWrong: [{ h: 3, m: 30 }],
    lastLearned: 0,
  };

  it('keeps every v2 field and starts stars, bonus and best streak at 0', () => {
    expect(tellTimeServer.migrate!(2, v2)).toEqual({
      ...v2,
      lastCounted: 9, // ENH-0037: old data reads as "all counted"
      lastStars: 0,
      lastBonus: 0,
      bestStreak: 0,
    });
  });

  it('keeps valid v3 fields and resets broken ones, never throws', () => {
    expect(normalizeData({ ...v2, lastStars: 2, lastBonus: 16, bestStreak: 7 })).toMatchObject({
      lastStars: 2,
      lastBonus: 16,
      bestStreak: 7,
    });
    expect(normalizeData({ ...v2, lastStars: 4, lastBonus: -1, bestStreak: 11 })).toMatchObject({
      lastStars: 0,
      lastBonus: 0,
      bestStreak: 0,
    });
    expect(
      normalizeData({ ...v2, lastStars: '3', lastBonus: 1.5, bestStreak: null }),
    ).toMatchObject({ lastStars: 0, lastBonus: 0, bestStreak: 0 });
    for (const junk of [undefined, null, 0, 'x', [], { lastStars: {} }]) {
      expect(() => tellTimeServer.migrate!(2, junk)).not.toThrow();
      expect(tellTimeServer.migrate!(2, junk)).toEqual(initialData());
    }
  });

  it('ENH-0037: lastCounted is kept when valid (0..last), else read as last', () => {
    expect(normalizeData({ ...v2, lastCounted: 4 }).lastCounted).toBe(4);
    expect(normalizeData({ ...v2, lastCounted: 0 }).lastCounted).toBe(0);
    for (const junk of [undefined, null, -1, 1.5, '3', 10]) {
      expect(normalizeData({ ...v2, lastCounted: junk }).lastCounted).toBe(9);
    }
  });

  it('a stored v2 row plays on with its level counter kept', () => {
    const progress = { xp: 700, level: 3, data: tellTimeServer.migrate!(2, v2) };
    const { next } = apply(progress, round(9));
    // The v2 good round still counts: 9 of 10 again moves up.
    expect(next).toMatchObject({ xp: 700 + 104, level: 4, data: { lastNote: 'up', lastStars: 2 } });
  });
});

describe('tell-time migrate (data version 1 -> 3)', () => {
  it('keeps the v1 round stats and starts with no tricky times and 0 counters', () => {
    const v1 = { rounds: 3, best: 9, last: 7, lastPlayedAt: '2026-11-20T10:00:00.000Z' };
    expect(tellTimeServer.migrate!(1, v1)).toEqual({ ...initialData(), ...v1, lastCounted: 7 });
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
    expect(next).toMatchObject({ xp: 416, level: 4, data: { rounds: 4, goodRounds: 1 } });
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

describe('tell-time "Match the clock" results (ENH-0011)', () => {
  /** A match round: the digital times 13:45 .. 22:45 (h 13-22), the first `right` right. */
  function matchRound(right: number, ms = 2500) {
    return {
      mode: 'match-clock' as const,
      answers: Array.from({ length: 10 }, (_, i) => {
        const h = 13 + i;
        const face = h - 12;
        return {
          h,
          m: 45,
          chosen: i < right ? { h: face, m: 45 } : { h: (face % 12) + 1, m: 45 },
          ms,
        };
      }),
    };
  }

  it('mode: missing and "read-clock" are the existing game; "match-clock" is accepted', () => {
    expect(parse(round(10)).success).toBe(true);
    expect(parse({ ...round(10), mode: 'read-clock' }).success).toBe(true);
    expect(parse(matchRound(10)).success).toBe(true);
    expect(parse({ ...round(10), mode: 'match-clock' }).success).toBe(true);
  });

  it('an unknown mode is a bad shape', () => {
    for (const mode of ['draw-clock', '', 1, null]) {
      expect(parse({ ...round(10), mode }).success, String(mode)).toBe(false);
    }
  });

  it('h 0-23 only in match-clock; read-clock stays 1-12; the chosen clock is always 1-12', () => {
    const asked = (h: number) => roundOf([{ h, m: 45, chosen: { h: 3, m: 45 }, ms: 2500 }]);
    for (const h of [0, 13, 15, 23]) {
      expect(parse(asked(h)).success, `read-clock h ${h}`).toBe(false);
      expect(parse({ ...asked(h), mode: 'read-clock' }).success).toBe(false);
      expect(parse({ ...asked(h), mode: 'match-clock' }).success, `match h ${h}`).toBe(true);
    }
    expect(parse({ ...asked(24), mode: 'match-clock' }).success).toBe(false);
    expect(parse({ ...asked(-1), mode: 'match-clock' }).success).toBe(false);
    const chose = (h: number) => {
      const r = matchRound(10);
      r.answers[0] = { ...r.answers[0]!, chosen: { h, m: 45 } };
      return r;
    };
    expect(parse(chose(0)).success).toBe(false);
    expect(parse(chose(13)).success).toBe(false);
    expect(parse(chose(12)).success).toBe(true);
  });

  it('bad shapes are refused: 9 answers, a missing field, a claimed score is ignored', () => {
    const r = matchRound(10);
    expect(parse({ ...r, answers: r.answers.slice(0, 9) }).success).toBe(false);
    const noMs: Partial<Answer> = { ...r.answers[0]! };
    delete noMs.ms;
    expect(parse({ ...r, answers: [noMs, ...r.answers.slice(1)] }).success).toBe(false);
    const claimed = parse({ ...r, score: 10, xp: 999 });
    expect(claimed.success).toBe(true);
    expect(Object.keys(claimed.data!)).toEqual(['mode', 'answers']);
  });

  it('3:45 and 15:45 are the same clock: asked twice in one round is refused', () => {
    const r = matchRound(10);
    r.answers[1] = { h: 1, m: 45, chosen: { h: 1, m: 45 }, ms: 2500 }; // 13:45 is answers[0]
    const res = parse(r);
    expect(res.success).toBe(false);
    expect(res.error!.issues.map((i) => i.path[0])).toContain('answers');
  });

  it('the server re-checks every answer: 15:45 matches the 3:45 clock, not 5:45 or 4:45', () => {
    const one = (chosen: { h: number; m: number }) =>
      apply(start, {
        mode: 'match-clock',
        answers: [{ h: 15, m: 45, chosen, ms: 2500 }, ...matchRound(10).answers.slice(1)],
      });
    expect(one({ h: 3, m: 45 }).next.data.last).toBe(10);
    expect(one({ h: 5, m: 45 }).next.data.last).toBe(9);
    expect(one({ h: 4, m: 45 }).next.data.last).toBe(9);
    expect(one({ h: 3, m: 15 }).next.data.last).toBe(9);
  });

  it('same XP, streak, stars and level rules as read-clock (ENH-0012, ENH-0032)', () => {
    for (const right of [0, 4, 7, 9, 10]) {
      const read = apply(at(4, { goodRounds: 1 }), round(right));
      const match = apply(at(4, { goodRounds: 1 }), matchRound(right));
      expect(match.xpAwarded, `${right} right`).toBe(read.xpAwarded);
      expect(match.next.level).toBe(read.next.level);
      expect(match.next.xp).toBe(read.next.xp);
      expect(match.next.data.lastStars).toBe(read.next.data.lastStars);
      expect(match.next.data.lastBonus).toBe(read.next.data.lastBonus);
    }
    // 300 ms rule: a right answer faster than that counts for nothing in either mode.
    expect(apply(start, matchRound(10, MIN_PLAUSIBLE_MS - 1)).xpAwarded).toBe(0);
  });

  it('both modes share one level and one XP total', () => {
    let p = at(2);
    p = apply(p, matchRound(10)).next; // good round 1
    expect(p.level).toBe(2);
    p = apply(p, round(10)).next; // good round 2, in the other mode: level up
    expect(p.level).toBe(3);
    expect(p.xp).toBe(500 + 116 + 116);
    expect(p.data.rounds).toBe(2);
  });

  it('rollback-safe: stored times are clock faces (1-12), and v0.12.x normalizeData keeps it all', () => {
    // A hard match round: every 24-hour time wrong, so it goes on the tricky list and lastWrong.
    const { next } = apply(start, matchRound(0));
    const times = [...next.data.tricky, ...next.data.lastWrong];
    expect(times.length).toBeGreaterThan(0);
    for (const t of times) {
      expect(t.h).toBeGreaterThanOrEqual(1);
      expect(t.h).toBeLessThanOrEqual(12);
    }
    expect(next.data.lastWrong[0]).toEqual({ h: 1, m: 45 }); // 13:45 stored as 1:45
    // No new fields and no version bump: the data shape is the v3 one v0.12.x reads, and its
    // normalizeData (unchanged by ENH-0011) keeps every stored value.
    expect(TELL_TIME_DATA_VERSION).toBe(3);
    expect(Object.keys(next.data).sort()).toEqual(Object.keys(initialData()).sort());
    expect(normalizeData(JSON.parse(JSON.stringify(next.data)))).toEqual(next.data);
  });

  it('a tricky time learned in match-clock: 15:45 right twice takes 3:45 off the list', () => {
    const listed = at(4, {
      rounds: 4,
      tricky: [{ h: 3, m: 45, need: 2, right: 1, due: 5 }],
    });
    const r = matchRound(10);
    r.answers[2] = { h: 15, m: 45, chosen: { h: 3, m: 45 }, ms: 2500 }; // replaces 15:45 itself
    const { next } = apply(listed, r);
    expect(next.data.tricky).toEqual([]);
    expect(next.data.lastLearned).toBe(1);
  });
});

describe('tell-time "Set the clock" results (ENH-0019)', () => {
  const now = new Date('2026-12-28T12:00:00.000Z');

  /** 13:45 .. 22:45, the first `right` set right, the others one hour off. */
  function setRound(right: number) {
    return {
      mode: 'set-clock' as const,
      answers: Array.from({ length: 10 }, (_, i) => ({
        h: 13 + i,
        m: 45,
        chosen: { h: i < right ? 1 + i : ((1 + i) % 12) + 1, m: 45 },
        ms: 2500,
      })),
    };
  }
  const withFirst = (first: object) => {
    const r = setRound(10);
    return { ...r, answers: [{ ...r.answers[0]!, ...first }, ...r.answers.slice(1)] };
  };

  it('a full round scores like the other modes; 15:45 is the 3:45 clock', () => {
    for (const right of [0, 4, 7, 9, 10]) {
      const set = tellTimeServer.applyResult(
        start,
        tellTimeServer.resultSchema.parse(setRound(right)),
        now,
      );
      const match = tellTimeServer.applyResult(
        start,
        tellTimeServer.resultSchema.parse({ ...setRound(right), mode: 'match-clock' }),
        now,
      );
      expect(set, `${right} right`).toEqual(match);
      expect(set.next.data.last).toBe(right);
    }
  });

  it('wrong 24-hour times are stored as clock faces (h 1..12), data version 3', () => {
    const { next } = tellTimeServer.applyResult(
      start,
      tellTimeServer.resultSchema.parse(setRound(0)),
      now,
    );
    expect(TELL_TIME_DATA_VERSION).toBe(3);
    expect(next.data.tricky.map((t) => t.h)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(next.data.lastWrong.every((t) => t.h >= 1 && t.h <= 12)).toBe(true);
    expect(normalizeData(JSON.parse(JSON.stringify(next.data)))).toEqual(next.data);
  });

  it('forged rounds are refused', () => {
    expect(parse(setRound(10)).success).toBe(true);
    const bad: Record<string, unknown> = {
      'unknown mode': { ...setRound(10), mode: 'set-clocks' },
      'hour 24': withFirst({ h: 24 }),
      'hour -1': withFirst({ h: -1 }),
      'minute 60': withFirst({ m: 60 }),
      'set to hour 13': withFirst({ chosen: { h: 13, m: 45 } }),
      'set to minute 60': withFirst({ chosen: { h: 1, m: 60 } }),
      'the same time twice': withFirst({ h: 14 }),
      'the same clock twice': withFirst({ h: 2 }),
      '9 answers': { ...setRound(10), answers: setRound(10).answers.slice(0, 9) },
      '11 answers': {
        ...setRound(10),
        answers: [...setRound(10).answers, { h: 1, m: 0, chosen: { h: 1, m: 0 }, ms: 2500 }],
      },
    };
    for (const [what, body] of Object.entries(bad)) expect(parse(body).success, what).toBe(false);
  });
});
