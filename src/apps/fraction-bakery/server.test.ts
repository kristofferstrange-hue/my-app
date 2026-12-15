import { describe, expect, it } from 'vitest';
import { scoreRound } from '../../shared/game/scoring';
import {
  choiceKey,
  isRightChoice,
  makeRound,
  seededRng,
  type Choice,
  type Question,
} from './logic/fractions';
import {
  fractionResult,
  fractionServer,
  initialData,
  normalizeData,
  type FractionAnswer,
} from './server';

const NOW = new Date('2026-12-09T12:00:00.000Z');

/** A real level-`level` round; 'R' right, 'W' wrong, 'F' right but too fast. */
function round(pattern: string, level = 1, seed = 42): FractionAnswer[] {
  const qs = makeRound(level, seededRng(seed));
  return [...pattern].map((ch, i) => {
    const { options, ...q } = qs[i]!;
    const right = options.find((o) => isRightChoice(q, o))!;
    const wrong = options.find((o) => !isRightChoice(q, o))!;
    return { ...q, chosen: ch === 'W' ? wrong : right, ms: ch === 'F' ? 299 : 2500 };
  });
}

const fields = (body: unknown) => {
  const r = fractionResult.safeParse(body);
  return r.success ? null : r.error.issues.map((i) => i.path.join('.'));
};

describe('fractionResult (forged results get 400 VALIDATION)', () => {
  it('accepts real rounds on every level', () => {
    for (let level = 1; level <= 3; level++) {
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

  it('refuses a compare question asked twice in reverse order (BUG-0039)', () => {
    const a = round('RRRRRRRRRR');
    const at = (i: number, q: Question, chosen: Choice) => {
      a[i] = { ...q, chosen, ms: 2500 } as FractionAnswer;
    };
    at(0, { kind: 'compare', shape: 'bar', n: 3, d: 8, n2: 5, d2: 8 }, 'lt');
    at(1, { kind: 'compare', shape: 'bar', n: 5, d: 8, n2: 3, d2: 8 }, 'gt');
    // Make sure the other 8 are not compare questions that could clash by chance.
    expect(a.slice(2).every((x) => x.kind !== 'compare')).toBe(true);
    expect(fields({ answers: a })).toEqual(['answers']);
  });

  it('never sees a false duplicate in 200 seeded rounds per level', () => {
    for (let level = 1; level <= 3; level++) {
      for (let seed = 0; seed < 200; seed++) {
        expect(fields({ answers: round('RWRRWRRRRW', level, seed) })).toBeNull();
      }
    }
  });

  it('refuses questions and answers the game cannot ask', () => {
    const at = (patch: Partial<FractionAnswer> & Record<string, unknown>) => {
      const a = round('RRRRRRRRRR', 2);
      const rest: Record<string, unknown> = { ...a[3]! };
      delete rest.n2;
      delete rest.d2;
      a[3] = { ...rest, ...patch } as FractionAnswer;
      return fields({ answers: a });
    };
    expect(at({ kind: 'name', shape: 'pizza', n: 3, d: 7, chosen: { n: 3, d: 7 } })).toEqual([
      'answers.3',
    ]);
    expect(at({ kind: 'name', shape: 'pizza', n: 8, d: 8, chosen: { n: 8, d: 8 } })).toEqual([
      'answers.3',
    ]);
    expect(at({ kind: 'half', shape: 'bar', n: 3, d: 8, chosen: { n: 1, d: 2 } })).toEqual([
      'answers.3',
    ]);
    expect(at({ kind: 'pick', shape: 'bar', n: 3, d: 8, chosen: { n: 8, d: 3 } })).toEqual([
      'answers.3',
    ]);
    expect(at({ kind: 'name', shape: 'pizza', n: 3, d: 8, chosen: 'gt' })).toEqual(['answers.3']);
    expect(at({ kind: 'compare', shape: 'bar', n: 2, d: 3, n2: 3, d2: 4, chosen: 'gt' })).toEqual([
      'answers.3',
    ]);
    expect(at({ kind: 'name', shape: 'pizza', n: 13, d: 8 })).toContain('answers.3.n');
    expect(at({ n: 1.5 })).toContain('answers.3.n');
    expect(at({ shape: 'cake' as never })).toContain('answers.3.shape');
    expect(at({ kind: 'percent' as never })).toContain('answers.3.kind');
    expect(at({ chosen: 'bigger' as never })).toContain('answers.3.chosen');
    expect(at({ ms: -5 })).toContain('answers.3.ms');
  });

  it('drops a claimed score', () => {
    const r = fractionResult.parse({ answers: round('WWWWWWWWWW'), xp: 999, correct: 10 });
    expect(r).not.toHaveProperty('xp');
    expect(r).not.toHaveProperty('correct');
  });
});

describe('fractionServer.applyResult', () => {
  const start = fractionServer.initialProgress();

  it('starts on level 1 with no rounds', () => {
    expect(start).toEqual({ xp: 0, level: 1, data: initialData() });
  });

  it('scores exactly like Math: 116 XP, 3 stars for a perfect round', () => {
    const { next, xpAwarded } = fractionServer.applyResult(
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
    for (let level = 1; level <= 3; level++) {
      const answers = round('RRWRRRWRRR', level);
      const { xpAwarded } = fractionServer.applyResult(start, { answers }, NOW);
      const expected = scoreRound(
        answers.map((a) => ({ right: isRightChoice(a, a.chosen), ms: a.ms })),
      );
      expect(xpAwarded).toBe(expected.xp);
      expect(xpAwarded).toBe(84);
    }
    // "Name it" with the right size but not the exact n/d (1/2 for 2 of 4) is wrong.
    const qs = makeRound(1, seededRng(3)).map((q): Question => ({
      kind: q.kind,
      shape: q.shape,
      n: q.n,
      d: q.d,
    }));
    const forged = qs.map((q) => {
      const other: Choice =
        q.kind === 'name' || q.kind === 'pick' ? { n: q.n * 2, d: q.d * 2 } : 'eq';
      return { ...q, chosen: other, ms: 2500 };
    });
    const valid = forged.filter((a) => fractionResult.shape.answers.element.safeParse(a).success);
    expect(valid.length).toBeGreaterThan(4);
    for (const a of valid) expect(isRightChoice(a, a.chosen)).toBe(false);
  });

  it('too fast answers (under 300 ms) earn nothing and do not count for levels', () => {
    const { xpAwarded, next } = fractionServer.applyResult(
      start,
      { answers: round('FFFFFFFFFF') },
      NOW,
    );
    expect(xpAwarded).toBe(0);
    expect(next.data).toMatchObject({ last: 10, lastStars: 0, goodRounds: 0, lastCounted: 0 });
  });

  it('two good rounds level up, two hard rounds level down (XP kept), top is 3', () => {
    let p = { ...start, level: 1 };
    p = fractionServer.applyResult(p, { answers: round('RRRRRRRRRW', 1) }, NOW).next;
    p = fractionServer.applyResult(p, { answers: round('RRRRRRRRRR', 1) }, NOW).next;
    expect(p.level).toBe(2);
    expect(p.data.lastNote).toBe('up');
    const xp = p.xp;
    p = fractionServer.applyResult(p, { answers: round('WWWWWWWWWW', 2) }, NOW).next;
    p = fractionServer.applyResult(p, { answers: round('RWRWRWRWRW', 2) }, NOW).next;
    expect(p.level).toBe(1);
    expect(p.data.lastNote).toBe('down');
    expect(p.xp).toBe(xp + 50);

    let top = { ...start, level: 3 };
    for (let i = 0; i < 3; i++) {
      top = fractionServer.applyResult(top, { answers: round('RRRRRRRRRR', 3, i) }, NOW).next;
    }
    expect(top.level).toBe(3);
    expect(top.data.lastNote).toBe('top');
  });

  it('a stored level above 3 (after a rollback of ENH-0048/0049) is clamped (no 500)', () => {
    const p = fractionServer.applyResult(
      { xp: 10, level: 7, data: initialData() },
      { answers: round('RWRWRWRWRW', 3) },
      NOW,
    ).next;
    expect(p.level).toBe(3);
  });

  it('normalizes junk stored data and migrates', () => {
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ rounds: -1, goodRounds: 7, lastNote: 'x', lastStars: 9 })).toEqual(
      initialData(),
    );
    expect(fractionServer.migrate!(0, { rounds: 3 }).rounds).toBe(3);
  });

  it('answer keys are stable strings (the client marks buttons with them)', () => {
    expect(choiceKey({ n: 3, d: 8 })).toBe('3/8');
    expect(choiceKey('eq')).toBe('eq');
  });
});
