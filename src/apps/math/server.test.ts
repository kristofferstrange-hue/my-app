import { describe, expect, it } from 'vitest';
import { scoreRound } from '../../shared/game/scoring';
import { answerOf, makeRound, seededRng } from './logic/problems';
import { initialData, mathResult, mathServer, normalizeData, type MathAnswer } from './server';

const NOW = new Date('2026-12-07T12:00:00.000Z');

/** A real level-`level` round; 'R' right, 'W' wrong, 'F' right but too fast. */
function round(pattern: string, level = 3): MathAnswer[] {
  const qs = makeRound(level, seededRng(42));
  return [...pattern].map((c, i) => {
    const { a, op, b, blank } = qs[i]!;
    const right = answerOf(qs[i]!);
    return {
      a,
      op,
      b,
      blank,
      chosen: c === 'W' ? qs[i]!.options.find((o) => o !== right)! : right,
      ms: c === 'F' ? 299 : 2500,
    };
  });
}

const fields = (body: unknown) => {
  const r = mathResult.safeParse(body);
  return r.success ? null : r.error.issues.map((i) => i.path.join('.'));
};

describe('mathResult (forged results get 400 VALIDATION)', () => {
  it('accepts a real round', () => {
    expect(fields({ answers: round('RRRRRRRRRR') })).toBeNull();
    expect(fields({ answers: round('RWRWRWRWRW', 5) })).toBeNull();
  });

  it('refuses the wrong length', () => {
    expect(fields({ answers: round('RRRRRRRRR') })).toEqual(['answers']);
    expect(fields({ answers: [...round('RRRRRRRRRR'), round('R')[0]] })).toEqual(['answers']);
  });

  it('refuses a question asked twice', () => {
    const a = round('RRRRRRRRRR');
    a[9] = { ...a[0]! };
    expect(fields({ answers: a })).toEqual(['answers']);
  });

  it('refuses numbers out of range and negative or too big results', () => {
    const at = (patch: Partial<MathAnswer>) => {
      const a = round('RRRRRRRRRR');
      a[3] = { ...a[3]!, ...patch };
      return fields({ answers: a });
    };
    // Above 1000 is refused by the schema (ENH-0039); 21 in an add/subtract by the problem check.
    expect(at({ a: 1001 })).toContain('answers.3.a');
    expect(at({ a: 21, op: '+', b: 0 })).toEqual(['answers.3']);
    expect(at({ chosen: -1 })).toContain('answers.3.chosen');
    expect(at({ a: 3, op: '-', b: 8 })).toEqual(['answers.3']);
    expect(at({ a: 15, op: '+', b: 9 })).toEqual(['answers.3']);
    expect(at({ a: 2.5 })).toContain('answers.3.a');
    expect(at({ op: '*' as never })).toContain('answers.3.op');
    expect(at({ op: '/' as never })).toContain('answers.3.op');
    expect(at({ blank: 'x' as never })).toContain('answers.3.blank');
  });

  it('accepts real tables and division rounds (ENH-0038)', () => {
    expect(fields({ answers: round('RWRWRWRWRW', 6) })).toBeNull();
    expect(fields({ answers: round('RRRRRRRRRR', 7) })).toBeNull();
    expect(fields({ answers: round('RRRRRRRRRR', 8) })).toBeNull();
  });

  it('refuses forged tables and division questions (ENH-0038)', () => {
    const at = (patch: Partial<MathAnswer>) => {
      const a = round('RRRRRRRRRR', 8);
      a[3] = { ...a[3]!, ...patch };
      return fields({ answers: a });
    };
    expect(at({ a: 5, op: ':', b: 0, chosen: 0 })).toEqual(['answers.3']); // by 0
    expect(at({ a: 0, op: ':', b: 0, chosen: 0 })).toEqual(['answers.3']);
    expect(at({ a: 57, op: ':', b: 8, chosen: 7 })).toEqual(['answers.3']); // not whole
    expect(at({ a: 100, op: ':', b: 5, chosen: 20 })).toEqual(['answers.3']); // beyond the table
    expect(at({ a: 11, op: 'x', b: 9, chosen: 99 })).toEqual(['answers.3']); // not a table 1-10
    expect(at({ a: 0, op: 'x', b: 9, chosen: 0 })).toEqual(['answers.3']);
    expect(at({ a: 7, op: 'x', b: 8, blank: 'a', chosen: 7 })).toEqual(['answers.3']);
    expect(at({ chosen: 1001 })).toContain('answers.3.chosen');
    expect(at({ chosen: -1 })).toContain('answers.3.chosen');
  });

  it('drops a claimed score', () => {
    const r = mathResult.parse({ answers: round('WWWWWWWWWW'), xp: 999, correct: 10 });
    expect(r).not.toHaveProperty('xp');
  });
});

describe('mathServer.applyResult', () => {
  const start = mathServer.initialProgress();

  it('scores exactly like Tell the time: 116 XP, 3 stars for a perfect round', () => {
    const { next, xpAwarded } = mathServer.applyResult(
      start,
      { answers: round('RRRRRRRRRR') },
      NOW,
    );
    expect(xpAwarded).toBe(116);
    expect(next.data).toMatchObject({
      rounds: 1,
      last: 10,
      best: 10,
      lastStars: 3,
      lastBonus: 16,
      bestStreak: 10,
      goodRounds: 1,
      lastNote: 'oneMore',
      lastPlayedAt: NOW.toISOString(),
    });
  });

  it('the server decides what is right from the question and the chosen number', () => {
    const answers = round('RRWRRRWRRR');
    const { xpAwarded } = mathServer.applyResult(start, { answers }, NOW);
    const expected = scoreRound(
      answers.map((a) => ({ right: a.chosen === answerOf(a), ms: a.ms })),
    );
    expect(xpAwarded).toBe(expected.xp);
    expect(xpAwarded).toBe(84);
  });

  it('too fast answers (under 300 ms) earn nothing and do not count for levels', () => {
    const { xpAwarded, next } = mathServer.applyResult(
      start,
      { answers: round('FFFFFFFFFF') },
      NOW,
    );
    expect(xpAwarded).toBe(0);
    expect(next.data).toMatchObject({ last: 10, lastStars: 0 });
    expect(next.data.goodRounds).toBe(0);
  });

  it('ENH-0037: stores how many right answers counted (lastCounted)', () => {
    const { next } = mathServer.applyResult(start, { answers: round('RRFRRFRRRW') }, NOW);
    expect(next.data).toMatchObject({ last: 9, lastCounted: 7 });
    expect(normalizeData({ last: 6 }).lastCounted).toBe(6); // older data: nothing too fast
    expect(normalizeData({ last: 6, lastCounted: 2 }).lastCounted).toBe(2);
    expect(normalizeData({ last: 6, lastCounted: 7 }).lastCounted).toBe(6);
    expect(normalizeData({ last: 6, lastCounted: '2' }).lastCounted).toBe(6);
  });

  it('two good rounds level up, two hard rounds level down (XP kept)', () => {
    let p = { ...start, level: 2 };
    p = mathServer.applyResult(p, { answers: round('RRRRRRRRRW') }, NOW).next;
    p = mathServer.applyResult(p, { answers: round('RRRRRRRRRR') }, NOW).next;
    expect(p.level).toBe(3);
    expect(p.data.lastNote).toBe('up');
    const xp = p.xp;
    p = mathServer.applyResult(p, { answers: round('WWWWWWWWWW') }, NOW).next;
    p = mathServer.applyResult(p, { answers: round('RWRWRWRWRW') }, NOW).next;
    expect(p.level).toBe(2);
    expect(p.data.lastNote).toBe('down');
    expect(p.xp).toBe(xp + 50);
  });

  it('after level 5 come tables 2, 5, 10 (6), all tables (7), division (8) (ENH-0038)', () => {
    let p = { ...start, level: 5 };
    const levels: number[] = [];
    for (let i = 0; i < 6; i++) {
      p = mathServer.applyResult(p, { answers: round('RRRRRRRRRR', p.level) }, NOW).next;
      levels.push(p.level);
    }
    expect(levels).toEqual([5, 6, 6, 7, 7, 8]);
  });

  it('after level 8 come within 100 (9), with carrying (10), within 1000 (11) (ENH-0039)', () => {
    let p = { ...start, level: 8 };
    const levels: number[] = [];
    for (let i = 0; i < 8; i++) {
      p = mathServer.applyResult(p, { answers: round('RRRRRRRRRR', p.level) }, NOW).next;
      levels.push(p.level);
    }
    expect(levels).toEqual([8, 9, 9, 10, 10, 11, 11, 11]);
    expect(p.data.lastNote).toBe('top');
  });

  it('a kid saved at the old top (level 8, "top") is not finished: on to level 9', () => {
    const saved = {
      xp: 900,
      level: 8,
      data: { ...initialData(), rounds: 12, lastNote: 'top' as const, goodRounds: 0 },
    };
    let p = mathServer.applyResult(saved, { answers: round('RRRRRRRRRR', 8) }, NOW).next;
    expect(p).toMatchObject({ level: 8, data: { lastNote: 'oneMore', goodRounds: 1 } });
    p = mathServer.applyResult(p, { answers: round('RRRRRRRRRR', 8) }, NOW).next;
    expect(p).toMatchObject({ level: 9, xp: 900 + 232, data: { lastNote: 'up', rounds: 14 } });
  });

  it('kids below level 8 move on as before (no progress lost)', () => {
    for (const level of [1, 5, 7]) {
      const p = mathServer.applyResult(
        { xp: 50, level, data: { ...initialData(), goodRounds: 1 } },
        { answers: round('RRRRRRRRRR', level) },
        NOW,
      ).next;
      expect(p).toMatchObject({ level: level + 1, xp: 50 + 116 });
    }
  });

  it('accepts real level 9-11 rounds, scores them on the server, refuses forged ones', () => {
    for (const level of [9, 10, 11]) {
      expect(fields({ answers: round('RWRWRWRWRW', level) })).toBeNull();
      const answers = round('RRWRRRWRRR', level);
      expect(mathServer.applyResult(start, { answers }, NOW).xpAwarded).toBe(84);
    }
    const at = (patch: Partial<MathAnswer>) => {
      const a = round('RRRRRRRRRR', 11);
      a[3] = { ...a[3]!, ...patch };
      return fields({ answers: a });
    };
    expect(at({ a: 38, op: '-', b: 72, chosen: 0 })).toEqual(['answers.3']); // negative
    expect(at({ a: 600, op: '+', b: 401, chosen: 1000 })).toEqual(['answers.3']); // above 1000
    expect(at({ a: 347, op: '+', b: 285, blank: 'a', chosen: 347 })).toEqual(['answers.3']);
    expect(at({ a: 1000, op: '-', b: 10, chosen: 990 })).toEqual(['answers.3']);
    expect(at({ chosen: 1001 })).toContain('answers.3.chosen');
    // A forged "right" answer earns nothing: the server works the sum out itself.
    const forged = round('RRRRRRRRRR', 10).map((a) => ({ ...a, chosen: a.chosen + 10 }));
    expect(mathServer.applyResult(start, { answers: forged }, NOW).xpAwarded).toBe(0);
  });

  it('scores a tables round exactly like slice 1, deciding what is right itself', () => {
    const answers = round('RRWRRRWRRR', 7);
    expect(answers.every((a) => a.op === 'x')).toBe(true);
    const { xpAwarded } = mathServer.applyResult(start, { answers }, NOW);
    expect(xpAwarded).toBe(84);
    // A division answer is right only when chosen x divisor = dividend.
    const div = round('RRRRRRRRRR', 8);
    expect(div.every((a) => a.op === ':' && a.chosen * a.b === a.a)).toBe(true);
    expect(mathServer.applyResult(start, { answers: div }, NOW).xpAwarded).toBe(116);
    const forgedRight = div.map((a) => ({ ...a, chosen: a.chosen === 1 ? 2 : 1 }));
    expect(mathServer.applyResult(start, { answers: forgedRight }, NOW).xpAwarded).toBe(0);
  });

  it('a kid on level 6-8 keeps working with the same data shape (no new data version)', () => {
    expect(mathServer.migrate!(1, { rounds: 4, goodRounds: 1 })).toMatchObject({
      rounds: 4,
      goodRounds: 1,
    });
    const p = mathServer.applyResult(
      { xp: 500, level: 8, data: initialData() },
      { answers: round('RRRRRRRRRW', 8) },
      NOW,
    ).next;
    expect(p).toMatchObject({ level: 8, xp: 500 + 104 }); // 9 right in a row: 90 + 7 x 2
  });

  it('normalizes junk stored data and migrates', () => {
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ rounds: -1, goodRounds: 7, lastNote: 'x', lastStars: 9 })).toEqual(
      initialData(),
    );
    expect(mathServer.migrate!(0, { rounds: 3 }).rounds).toBe(3);
  });
});
