import { describe, expect, it } from 'vitest';
import { MAX_XP_PER_ROUND } from '../types';
import { MAX_LEVEL, tellTimeServer, type TellTimeResult } from './server';

const T = new Date('2026-11-27T12:00:00.000Z');

/** A round of 10 at 3:00 .. 12:00 with the first `right` answers right. */
function round(right: number): TellTimeResult {
  return {
    answers: Array.from({ length: 10 }, (_, i) => {
      const h = (i % 12) + 1;
      return { h, m: 30, chosen: i < right ? { h, m: 30 } : { h: (h % 12) + 1, m: 30 }, ms: 2500 };
    }),
  };
}

const parse = (body: unknown) => tellTimeServer.resultSchema.safeParse(body);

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

  it('drops a claimed score', () => {
    const parsed = parse({ ...round(1), correct: 10, xp: 999 });
    expect(parsed.success && Object.keys(parsed.data)).toEqual(['answers']);
  });
});

describe('tell-time applyResult', () => {
  const start = tellTimeServer.initialProgress();

  it('starts at level 1 with no XP', () => {
    expect(start).toEqual({
      xp: 0,
      level: 1,
      data: { rounds: 0, best: 0, last: 0, lastPlayedAt: null },
    });
  });

  it('recomputes correctness and awards 10 XP per right answer', () => {
    const { next, xpAwarded } = tellTimeServer.applyResult(start, round(6), T);
    expect(xpAwarded).toBe(60);
    expect(next).toEqual({
      xp: 60,
      level: 1,
      data: { rounds: 1, best: 6, last: 6, lastPlayedAt: T.toISOString() },
    });
  });

  it('is bounded: at most 100 XP per round', () => {
    const { xpAwarded } = tellTimeServer.applyResult(start, round(10), T);
    expect(xpAwarded).toBe(100);
    expect(xpAwarded).toBeLessThanOrEqual(MAX_XP_PER_ROUND);
  });

  it('levels up after 8 of 10 or better, up to level 5 (ENH-0031)', () => {
    expect(MAX_LEVEL).toBe(5);
    expect(tellTimeServer.applyResult(start, round(7), T).next.level).toBe(1);
    expect(tellTimeServer.applyResult(start, round(8), T).next.level).toBe(2);
    expect(tellTimeServer.applyResult({ ...start, level: 2 }, round(10), T).next.level).toBe(3);
    expect(tellTimeServer.applyResult({ ...start, level: 3 }, round(8), T).next.level).toBe(4);
    expect(tellTimeServer.applyResult({ ...start, level: 4 }, round(8), T).next.level).toBe(5);
    expect(tellTimeServer.applyResult({ ...start, level: 4 }, round(7), T).next.level).toBe(4);
    expect(tellTimeServer.applyResult({ ...start, level: 5 }, round(10), T).next.level).toBe(5);
  });

  it('climbs from level 1 to 5 in four good rounds and stays there', () => {
    let progress = start;
    const levels: number[] = [];
    for (let i = 0; i < 6; i++) {
      progress = tellTimeServer.applyResult(progress, round(9), T).next;
      levels.push(progress.level);
    }
    expect(levels).toEqual([2, 3, 4, 5, 5, 5]);
  });

  it('clamps a stored level outside 1..5 before levelling', () => {
    expect(tellTimeServer.applyResult({ ...start, level: 9 }, round(10), T).next.level).toBe(5);
    expect(tellTimeServer.applyResult({ ...start, level: 0 }, round(0), T).next.level).toBe(1);
  });

  it('keeps the best round', () => {
    const prev = { xp: 50, level: 2, data: { rounds: 3, best: 9, last: 9, lastPlayedAt: null } };
    const { next } = tellTimeServer.applyResult(prev, round(4), T);
    expect(next.data).toMatchObject({ rounds: 4, best: 9, last: 4 });
    expect(next.xp).toBe(90);
    expect(next.level).toBe(2);
  });
});
