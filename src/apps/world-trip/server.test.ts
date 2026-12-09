import { describe, expect, it } from 'vitest';
import { makeRound, seededRng } from './logic/questions';
import {
  initialData,
  normalizeData,
  worldTripResult,
  worldTripServer,
  type WorldTripAnswer,
} from './server';

const NOW = new Date('2026-12-08T12:00:00.000Z');

/** A real level-`level` round; 'R' right, 'W' wrong, 'F' right but too fast. */
function round(pattern: string, level = 1): WorldTripAnswer[] {
  const qs = makeRound(level, seededRng(42));
  return [...pattern].map((c, i) => {
    const q = qs[i]!;
    return {
      kind: q.kind,
      country: q.country,
      chosen: c === 'W' ? q.options.find((o) => o !== q.country)! : q.country,
      ms: c === 'F' ? 299 : 2500,
    };
  });
}

const fields = (body: unknown) => {
  const r = worldTripResult.safeParse(body);
  return r.success ? null : r.error.issues.map((i) => i.path.join('.'));
};

describe('worldTripResult (forged results get 400 VALIDATION)', () => {
  it('accepts real rounds on every level', () => {
    for (const level of [1, 2, 3, 4]) {
      expect(fields({ answers: round('RWRWRWRWRW', level) })).toBeNull();
    }
  });

  it('refuses the wrong length', () => {
    expect(fields({ answers: round('RRRRRRRRR') })).toEqual(['answers']);
    expect(fields({ answers: [...round('RRRRRRRRRR'), round('R', 2)[0]] })).toEqual(['answers']);
    expect(fields({ answers: [] })).toEqual(['answers']);
  });

  it('refuses a country asked twice (same or other kind)', () => {
    const a = round('RRRRRRRRRR');
    a[9] = { ...a[0]! };
    expect(fields({ answers: a })).toEqual(['answers']);
    const b = round('RRRRRRRRRR');
    b[9] = { ...b[0]!, kind: b[0]!.kind === 'flagToCountry' ? 'countryToFlag' : 'flagToCountry' };
    expect(fields({ answers: b })).toEqual(['answers']);
  });

  it('refuses codes outside the fixed list, city-states, bad kinds and times', () => {
    const at = (patch: Record<string, unknown>) => {
      const a: Record<string, unknown>[] = round('RRRRRRRRRR');
      a[3] = { ...a[3]!, kind: 'capitalOf', ...patch };
      return fields({ answers: a });
    };
    expect(at({ country: 'XK', chosen: 'XK' })).toEqual(['answers.3.country', 'answers.3.chosen']);
    expect(at({ country: 'US' })).toContain('answers.3.country');
    expect(at({ chosen: 'LU' })).toContain('answers.3.chosen'); // no capital question
    expect(at({ chosen: 'no' })).toContain('answers.3.chosen');
    expect(at({ chosen: 'Oslo' })).toContain('answers.3.chosen');
    expect(at({ kind: 'flagOf' })).toContain('answers.3.kind');
    expect(at({ ms: -1 })).toContain('answers.3.ms');
    expect(at({ ms: 1.5 })).toContain('answers.3.ms');
  });

  it('flag kinds (ENH-0050): accept all 45 codes, refuse forged ones', () => {
    const at = (patch: Record<string, unknown>) => {
      const a: Record<string, unknown>[] = round('RRRRRRRRRR');
      a[3] = { ...a[3]!, kind: 'flagToCountry', ...patch };
      return fields({ answers: a });
    };
    // City-states have flags: fine in a flag question, refused in a capital question.
    expect(at({ country: 'VA', chosen: 'VA' })).toBeNull();
    expect(at({ kind: 'countryToFlag', country: 'SM', chosen: 'GR' })).toBeNull();
    expect(at({ kind: 'countryOf', country: 'SM', chosen: 'SM' })).toEqual([
      'answers.3.country',
      'answers.3.chosen',
    ]);
    expect(at({ chosen: 'US' })).toContain('answers.3.chosen');
    expect(at({ country: 'XK' })).toContain('answers.3.country');
    expect(at({ chosen: 'Ireland' })).toContain('answers.3.chosen');
    expect(at({ chosen: 'Flag 2' })).toContain('answers.3.chosen');
    expect(at({ chosen: 2 })).toContain('answers.3.chosen');
    expect(at({ kind: 'flagOf' })).toContain('answers.3.kind');
  });

  it('scores flag answers by codes only: a forged "right" with another code is wrong', () => {
    const answers = round('RRRRRRRRRR').map((a) => ({
      ...a,
      kind: 'countryToFlag' as const,
    }));
    answers[0] = { ...answers[0]!, chosen: answers[1]!.country };
    const { next } = worldTripServer.applyResult(
      worldTripServer.initialProgress(),
      worldTripResult.parse({ answers }),
      NOW,
    );
    expect(next.data.last).toBe(9);
  });
});

describe('worldTripServer.applyResult (scoring and levels as Math)', () => {
  it('scores on the server: 9 right in a row after a wrong start = 104 XP, 2 stars', () => {
    const { xpAwarded, next } = worldTripServer.applyResult(
      worldTripServer.initialProgress(),
      { answers: round('WRRRRRRRRR') },
      NOW,
    );
    expect(xpAwarded).toBe(104);
    expect(next).toMatchObject({
      xp: 104,
      level: 1,
      data: { rounds: 1, best: 9, last: 9, lastStars: 2, lastPlayedAt: NOW.toISOString() },
    });
  });

  it('decides right/wrong from codes only: chosen === country', () => {
    const { next } = worldTripServer.applyResult(
      worldTripServer.initialProgress(),
      { answers: round('WWWWWWWWWW') },
      NOW,
    );
    expect(next.data.last).toBe(0);
  });

  it('two good rounds move up a level, at most to 4; two hard rounds move down', () => {
    let p = worldTripServer.initialProgress();
    for (let i = 0; i < 12; i++) {
      p = worldTripServer.applyResult(p, { answers: round('RRRRRRRRRR', p.level) }, NOW).next;
    }
    expect(p.level).toBe(4);
    for (let i = 0; i < 2; i++) {
      p = worldTripServer.applyResult(p, { answers: round('WWWWWWRRRR', p.level) }, NOW).next;
    }
    expect(p.level).toBe(3);
  });

  it('ENH-0037: stores how many right answers counted (lastCounted)', () => {
    const { next } = worldTripServer.applyResult(
      worldTripServer.initialProgress(),
      { answers: round('RRFRRFRRRW') },
      NOW,
    );
    expect(next.data).toMatchObject({ last: 9, lastCounted: 7 });
    expect(normalizeData({ last: 6 }).lastCounted).toBe(6);
    expect(normalizeData({ last: 6, lastCounted: 7 }).lastCounted).toBe(6);
  });

  it('answers under 300 ms earn no XP', () => {
    const { xpAwarded } = worldTripServer.applyResult(
      worldTripServer.initialProgress(),
      { answers: round('FFFFFFFFFF') },
      NOW,
    );
    expect(xpAwarded).toBe(0);
  });

  it('clamps a stored level from a later slice and reads junk data', () => {
    const { next } = worldTripServer.applyResult(
      { xp: 10, level: 9, data: 'junk' as never },
      { answers: round('RRRRRRRRRR') },
      NOW,
    );
    expect(next.level).toBeLessThanOrEqual(4);
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ best: 99, lastNote: 'x' })).toEqual(initialData());
  });
});
