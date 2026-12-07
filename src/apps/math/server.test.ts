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
    expect(at({ a: 21 })).toContain('answers.3.a');
    expect(at({ chosen: -1 })).toContain('answers.3.chosen');
    expect(at({ a: 3, op: '-', b: 8 })).toEqual(['answers.3']);
    expect(at({ a: 15, op: '+', b: 9 })).toEqual(['answers.3']);
    expect(at({ a: 2.5 })).toContain('answers.3.a');
    expect(at({ op: '*' as never })).toContain('answers.3.op');
    expect(at({ blank: 'x' as never })).toContain('answers.3.blank');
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

  it('stays on level 5 at the top', () => {
    let p = { ...start, level: 5 };
    for (let i = 0; i < 3; i++)
      p = mathServer.applyResult(p, { answers: round('RRRRRRRRRR', 5) }, NOW).next;
    expect(p.level).toBe(5);
    expect(p.data.lastNote).toBe('top');
  });

  it('normalizes junk stored data and migrates', () => {
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ rounds: -1, goodRounds: 7, lastNote: 'x', lastStars: 9 })).toEqual(
      initialData(),
    );
    expect(mathServer.migrate!(0, { rounds: 3 }).rounds).toBe(3);
  });
});
