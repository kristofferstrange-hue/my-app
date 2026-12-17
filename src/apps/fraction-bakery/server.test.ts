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
  isRight,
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
    for (let level = 1; level <= 7; level++) {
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
    for (let level = 1; level <= 7; level++) {
      for (let seed = 0; seed < 200; seed++) {
        expect(fields({ answers: round('RWRRWRRRRW', level, seed) })).toBeNull();
      }
    }
  });

  it('refuses an equal-fraction pair asked twice in another form (ENH-0048)', () => {
    const a = round('RRRRRRRRRR', 4);
    const first = a.find((x) => x.blank === 'n')!;
    const i = a.findIndex((x) => x.blank === 'd');
    a[i] = { ...first, blank: 'd', chosen: { n: first.n, d: first.d } };
    expect(fields({ answers: a })).toEqual(['answers']);
  });

  it('refuses equal-fraction and simplest-form questions the game cannot ask (ENH-0048)', () => {
    const at = (patch: Record<string, unknown>) => {
      const a = round('RRRRRRRRRR', 5);
      const i = a.findIndex((x) => x.kind === 'simplify');
      const rest: Record<string, unknown> = { ...a[i]! };
      delete rest.k;
      delete rest.blank;
      a[i] = { ...rest, ...patch } as FractionAnswer;
      return { got: fields({ answers: a }), i };
    };
    const refused = (patch: Record<string, unknown>) => {
      const { got, i } = at(patch);
      expect(got, JSON.stringify(patch)).not.toBeNull();
      expect(got!.some((p) => p.startsWith(`answers.${i}`))).toBe(true);
    };
    refused({ kind: 'simplify', n: 3, d: 4, chosen: { n: 3, d: 4 } }); // nothing to divide
    refused({ kind: 'simplify', n: 6, d: 8, chosen: 'eq' });
    refused({ kind: 'simplify', n: 6, d: 8, chosen: { n: 49, d: 64 } });
    refused({ kind: 'simplify', n: 6, d: 8, k: 2, chosen: { n: 3, d: 4 } });
    refused({ kind: 'equiv', n: 5, d: 6, k: 3, blank: 'n', chosen: { n: 15, d: 18 } });
    refused({ kind: 'equiv', n: 1, d: 2, k: 5, blank: 'n', chosen: { n: 5, d: 10 } });
    refused({ kind: 'equiv', n: 1, d: 2, k: 2, chosen: { n: 2, d: 4 } }); // no blank
    refused({ kind: 'equiv', n: 1, d: 2, k: 2, blank: 'n', chosen: { n: 2, d: 6 } });
    refused({ kind: 'equiv', n: 1, d: 2, k: 2, blank: 'd', chosen: { n: 2, d: 4 } });
    refused({ kind: 'equiv', n: 1, d: 2, k: 2, blank: 'pic', chosen: { n: 2, d: 7 } });
    refused({ kind: 'equiv', n: 1, d: 2, k: 2, blank: 'all', chosen: { n: 2, d: 4 } });
    expect(at({ kind: 'simplify', n: 6, d: 8, chosen: { n: 12, d: 16 } }).got).toBeNull();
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
    // ENH-0049: n and d may reach 100 in the schema (7/100); the game check refuses 13/8.
    expect(at({ kind: 'name', shape: 'pizza', n: 13, d: 8 })).toEqual(['answers.3']);
    expect(at({ kind: 'name', shape: 'pizza', n: 101, d: 8 })).toContain('answers.3.n');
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

describe('percent and decimals (ENH-0049): the server works out the answer in hundredths', () => {
  /** A real level-7 round with answer `i` replaced by `patch` (its k/blank/n2/d2 dropped). */
  const at = (patch: Record<string, unknown>, level = 7) => {
    const a = round('RRRRRRRRRR', level);
    const i = 3;
    a[i] = { kind: a[i]!.kind, shape: 'bar', n: a[i]!.n, d: a[i]!.d, ms: 2500, ...patch } as never;
    return { got: fields({ answers: a }), a, i };
  };
  const refused = (patch: Record<string, unknown>) => {
    const { got, i } = at(patch);
    expect(got, JSON.stringify(patch)).not.toBeNull();
    expect(got!.some((p) => p === 'answers' || p.startsWith(`answers.${i}`))).toBe(true);
  };

  it('refuses what the game cannot ask or answer (400 VALIDATION, nothing stored)', () => {
    refused({ kind: 'toPercent', n: 1, d: 3, chosen: 33 }); // not whole hundredths
    refused({ kind: 'toPercent', n: 2, d: 4, chosen: 50 }); // not simplest (1/2 is asked)
    refused({ kind: 'toPercent', n: 3, d: 8, chosen: 38 });
    refused({ kind: 'toPercent', n: 1, d: 20, chosen: 5 });
    refused({ kind: 'toPercent', shape: 'pizza', n: 3, d: 4, chosen: 75 });
    refused({ kind: 'toPercent', n: 3, d: 4, chosen: 75.5 }); // no floats
    refused({ kind: 'toPercent', n: 3, d: 4, chosen: 0 });
    refused({ kind: 'toPercent', n: 3, d: 4, chosen: 100 });
    refused({ kind: 'toPercent', n: 3, d: 4, chosen: 101 });
    refused({ kind: 'toPercent', n: 3, d: 4, chosen: '75' });
    refused({ kind: 'toPercent', n: 3, d: 4, chosen: { n: 3, d: 4 } });
    refused({ kind: 'toDecimal', n: 3, d: 4, chosen: 0.75 });
    refused({ kind: 'toDecimal', n: 3, d: 4, k: 2, chosen: 75 });
    refused({ kind: 'fromPercent', n: 3, d: 4, chosen: 75 });
    refused({ kind: 'fromPercent', n: 3, d: 4, chosen: { n: 1, d: 3 } });
    refused({ kind: 'fromDecimal', n: 3, d: 4, chosen: { n: 75, d: 101 } });
    refused({ kind: 'fromDecimal', n: 3, d: 4, chosen: 'eq' });
    refused({ kind: 'fromDecimal', n: 101, d: 100, chosen: { n: 1, d: 2 } });
  });

  it('a forged "right" is scored by the server: only exact hundredths count', () => {
    const score = (patch: Record<string, unknown>) => {
      const { got, a, i } = at(patch);
      expect(got, JSON.stringify(patch)).toBeNull();
      return isRight(fractionResult.parse({ answers: a }).answers[i]!);
    };
    expect(score({ kind: 'toPercent', n: 3, d: 4, chosen: 75 })).toBe(true);
    expect(score({ kind: 'toPercent', n: 3, d: 4, chosen: 76 })).toBe(false);
    expect(score({ kind: 'toDecimal', n: 3, d: 5, chosen: 6 })).toBe(false); // 0.06 for 0.6
    expect(score({ kind: 'fromPercent', n: 3, d: 4, chosen: { n: 75, d: 100 } })).toBe(true);
    expect(score({ kind: 'fromDecimal', n: 3, d: 5, chosen: { n: 6, d: 100 } })).toBe(false);
    expect(score({ kind: 'fromDecimal', n: 3, d: 5, chosen: { n: 6, d: 10 } })).toBe(true);
  });

  it('refuses one fraction asked twice in another kind (75 % and 3/4 = ? %)', () => {
    const a = round('RRRRRRRRRR', 6);
    const first = a.find((x) => x.kind === 'toPercent')!;
    const i = a.findIndex((x) => x.kind === 'fromPercent');
    a[i] = { ...first, kind: 'fromPercent', chosen: { n: first.n, d: first.d } };
    expect(fields({ answers: a })).toEqual(['answers']);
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
    for (let level = 1; level <= 5; level++) {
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

    // ENH-0048: 12/16 for 6/8 is the right size but not simplest: wrong. 3/4 is right.
    const simplify = round('RRRRRRRRRR', 5).map((a) =>
      a.kind === 'simplify' ? { ...a, chosen: { n: a.n * 2, d: a.d * 2 } } : a,
    );
    expect(fractionResult.safeParse({ answers: simplify }).success).toBe(true);
    const r = fractionServer.applyResult(start, { answers: simplify }, NOW);
    expect(r.next.data.last).toBe(3);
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

  it('two good rounds level up, two hard rounds level down (XP kept), top is 7', () => {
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

    // ENH-0048: level 3 mastered moves up to 4, then 5; 5 is the top.
    let top = { ...start, level: 3 };
    for (let i = 0; i < 2; i++) {
      top = fractionServer.applyResult(top, { answers: round('RRRRRRRRRR', 3, i) }, NOW).next;
    }
    expect(top.level).toBe(4);
    for (let i = 0; i < 2; i++) {
      top = fractionServer.applyResult(top, { answers: round('RRRRRRRRRR', 4, i) }, NOW).next;
    }
    expect(top.level).toBe(5);
    // ENH-0049: level 5 mastered moves up to 6 (percent), then 7 (decimals); 7 is the top.
    for (let i = 0; i < 2; i++) {
      top = fractionServer.applyResult(top, { answers: round('RRRRRRRRRR', 5, i) }, NOW).next;
    }
    expect(top.level).toBe(6);
    for (let i = 0; i < 2; i++) {
      top = fractionServer.applyResult(top, { answers: round('RRRRRRRRRR', 6, i) }, NOW).next;
    }
    expect(top.level).toBe(7);
    for (let i = 0; i < 3; i++) {
      top = fractionServer.applyResult(top, { answers: round('RRRRRRRRRR', 7, i) }, NOW).next;
    }
    expect(top.level).toBe(7);
    expect(top.data.lastNote).toBe('top');
    // Two hard rounds on 7 go back to 6, XP kept.
    const xp7 = top.xp;
    top = fractionServer.applyResult(top, { answers: round('WWWWWWWWWW', 7) }, NOW).next;
    top = fractionServer.applyResult(top, { answers: round('WWWWWWWWWW', 7, 1) }, NOW).next;
    expect(top.level).toBe(6);
    expect(top.data.lastNote).toBe('down');
    expect(top.xp).toBe(xp7);
  });

  it('a stored level above 7 (a later slice rolled back) is clamped (no 500)', () => {
    const p = fractionServer.applyResult(
      { xp: 10, level: 9, data: initialData() },
      { answers: round('RWRWRWRWRW', 7) },
      NOW,
    ).next;
    expect(p.level).toBe(7);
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
    expect(choiceKey(75)).toBe('75');
  });
});
