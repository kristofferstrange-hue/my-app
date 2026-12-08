import { describe, expect, it } from 'vitest';
import { scoreRound } from '../../shared/game/scoring';
import { makeRound, nextOf, SHAPE_BLOCKS, seededRng } from './logic/patterns';
import {
  initialData,
  normalizeData,
  patternResult,
  patternServer,
  type PatternAnswer,
} from './server';

const NOW = new Date('2026-12-08T12:00:00.000Z');

/** A real level-`level` round; 'R' right, 'W' wrong, 'F' right but too fast. */
function round(pattern: string, level = 1, seed = 42): PatternAnswer[] {
  const qs = makeRound(level, seededRng(seed));
  return [...pattern].map((ch, i) => {
    const { kind, a, b, c } = qs[i]!;
    const right = nextOf(qs[i]!);
    return {
      kind,
      a,
      b,
      ...(c === undefined ? {} : { c }),
      chosen: ch === 'W' ? qs[i]!.options.find((o) => o !== right)! : right,
      ms: ch === 'F' ? 299 : 2500,
    };
  });
}

const fields = (body: unknown) => {
  const r = patternResult.safeParse(body);
  return r.success ? null : r.error.issues.map((i) => i.path.join('.'));
};

describe('patternResult (forged results get 400 VALIDATION)', () => {
  it('accepts real rounds on every level', () => {
    for (let level = 1; level <= 5; level++) {
      expect(fields({ answers: round('RRRRRRRRRR', level) })).toBeNull();
      expect(fields({ answers: round('RWRWRWRWRW', level) })).toBeNull();
    }
  });

  it('refuses anything but 10 answers', () => {
    expect(fields({ answers: round('RRRRRRRRR') })).toEqual(['answers']);
    expect(fields({ answers: [...round('RRRRRRRRRR'), round('R', 1, 7)[0]] })).toEqual(['answers']);
    expect(fields({})).toEqual(['answers']);
  });

  it('refuses a question asked twice', () => {
    const a = round('RRRRRRRRRR');
    a[9] = { ...a[0]! };
    expect(fields({ answers: a })).toEqual(['answers']);
  });

  it('refuses questions the game cannot ask', () => {
    const at = (patch: Partial<PatternAnswer> & Record<string, unknown>) => {
      const a = round('RRRRRRRRRR', 3);
      a[3] = { ...a[3]!, ...patch } as PatternAnswer;
      return fields({ answers: a });
    };
    const only = (q: Omit<PatternAnswer, 'ms'>) => at({ c: undefined, ...q });
    expect(only({ kind: 'add', a: 990, b: 5, chosen: 1020 })).toContain('answers.3.chosen');
    expect(only({ kind: 'add', a: 990, b: 5, chosen: 1000 })).toEqual(['answers.3']);
    expect(only({ kind: 'sub', a: 20, b: 5, chosen: 0 })).toEqual(['answers.3']);
    expect(only({ kind: 'mul', a: 1, b: 10, chosen: 0 })).toEqual(['answers.3']);
    expect(only({ kind: 'half', a: 50, b: 0, chosen: 0 })).toEqual(['answers.3']);
    expect(only({ kind: 'alt', a: 1, b: 3, c: 3, chosen: 0 })).toEqual(['answers.3']);
    expect(only({ kind: 'shape', a: 5, b: 0, chosen: 0 })).toEqual(['answers.3']);
    expect(only({ kind: 'shape', a: 2, b: SHAPE_BLOCKS[2]!.length, chosen: 0 })).toEqual([
      'answers.3',
    ]);
    expect(only({ kind: 'shape', a: 2, b: 0, chosen: 4 })).toEqual(['answers.3']);
    expect(at({ a: -1 })).toContain('answers.3.a');
    expect(at({ a: 2.5 })).toContain('answers.3.a');
    expect(at({ kind: 'cube' as never })).toContain('answers.3.kind');
    expect(at({ chosen: -1 })).toContain('answers.3.chosen');
    expect(at({ ms: -5 })).toContain('answers.3.ms');
  });

  it('drops a claimed score and free strings', () => {
    const r = patternResult.parse({
      answers: round('WWWWWWWWWW'),
      xp: 999,
      correct: 10,
    });
    expect(r).not.toHaveProperty('xp');
    expect(r).not.toHaveProperty('correct');
  });
});

describe('patternServer.applyResult', () => {
  const start = patternServer.initialProgress();

  it('starts on level 1 with no rounds', () => {
    expect(start).toEqual({ xp: 0, level: 1, data: initialData() });
  });

  it('scores exactly like Math: 116 XP, 3 stars for a perfect round', () => {
    const { next, xpAwarded } = patternServer.applyResult(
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

  it('the server decides what is right from the parameters and the choice', () => {
    for (let level = 1; level <= 5; level++) {
      const answers = round('RRWRRRWRRR', level);
      const { xpAwarded } = patternServer.applyResult(start, { answers }, NOW);
      const expected = scoreRound(
        answers.map((a) => ({ right: a.chosen === nextOf(a), ms: a.ms })),
      );
      expect(xpAwarded).toBe(expected.xp);
      expect(xpAwarded).toBe(84);
      // Every pick moved one away: nothing is right, whatever the client believes.
      const forged = answers.map((a) => ({ ...a, chosen: nextOf(a) === 0 ? 1 : nextOf(a) - 1 }));
      expect(patternServer.applyResult(start, { answers: forged }, NOW).xpAwarded).toBe(0);
    }
  });

  it('too fast answers (under 300 ms) earn nothing and do not count for levels', () => {
    const { xpAwarded, next } = patternServer.applyResult(
      start,
      { answers: round('FFFFFFFFFF') },
      NOW,
    );
    expect(xpAwarded).toBe(0);
    expect(next.data).toMatchObject({ last: 10, lastStars: 0, goodRounds: 0 });
  });

  it('stores how many right answers counted (lastCounted, as in Math ENH-0037)', () => {
    const { next } = patternServer.applyResult(start, { answers: round('RRFRRFRRRW') }, NOW);
    expect(next.data).toMatchObject({ last: 9, lastCounted: 7 });
    expect(normalizeData({ last: 6 }).lastCounted).toBe(6);
    expect(normalizeData({ last: 6, lastCounted: 2 }).lastCounted).toBe(2);
    expect(normalizeData({ last: 6, lastCounted: 7 }).lastCounted).toBe(6);
  });

  it('two good rounds level up, two hard rounds level down (XP kept), top is 5', () => {
    let p = { ...start, level: 2 };
    p = patternServer.applyResult(p, { answers: round('RRRRRRRRRW', 2) }, NOW).next;
    p = patternServer.applyResult(p, { answers: round('RRRRRRRRRR', 2) }, NOW).next;
    expect(p.level).toBe(3);
    expect(p.data.lastNote).toBe('up');
    const xp = p.xp;
    p = patternServer.applyResult(p, { answers: round('WWWWWWWWWW', 3) }, NOW).next;
    p = patternServer.applyResult(p, { answers: round('RWRWRWRWRW', 3) }, NOW).next;
    expect(p.level).toBe(2);
    expect(p.data.lastNote).toBe('down');
    expect(p.xp).toBe(xp + 50);

    let top = { ...start, level: 5 };
    for (let i = 0; i < 3; i++) {
      top = patternServer.applyResult(top, { answers: round('RRRRRRRRRR', 5, i) }, NOW).next;
    }
    expect(top.level).toBe(5);
    expect(top.data.lastNote).toBe('top');
  });

  it('a stored level above 5 is clamped (no 500)', () => {
    const p = patternServer.applyResult(
      { xp: 10, level: 9, data: initialData() },
      { answers: round('RWRWRWRWRW', 5) },
      NOW,
    ).next;
    expect(p.level).toBe(5);
  });

  it('normalizes junk stored data and migrates', () => {
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ rounds: -1, goodRounds: 7, lastNote: 'x', lastStars: 9 })).toEqual(
      initialData(),
    );
    expect(patternServer.migrate!(0, { rounds: 3 }).rounds).toBe(3);
  });
});
