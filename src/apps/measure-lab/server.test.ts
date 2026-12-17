import { describe, expect, it } from 'vitest';
import { scoreRound } from '../../shared/game/scoring';
import { isRightChoice, makeRound, seededRng } from './logic/generate';
import {
  initialData,
  measureResult,
  measureServer,
  normalizeData,
  type MeasureAnswer,
} from './server';

const NOW = new Date('2026-12-17T12:00:00.000Z');

/** A real level-`level` round; 'R' right, 'W' wrong, 'F' right but too fast. */
function round(pattern: string, level = 1, seed = 42): MeasureAnswer[] {
  const qs = makeRound(level, seededRng(seed));
  return [...pattern].map((ch, i) => {
    const { options, ...q } = qs[i]!;
    const right = options.find((o) => isRightChoice(q, o))!;
    const wrong = options.find((o) => !isRightChoice(q, o))!;
    return { ...q, chosen: ch === 'W' ? wrong : right, ms: ch === 'F' ? 299 : 2500 };
  });
}

const fields = (body: unknown) => {
  const r = measureResult.safeParse(body);
  return r.success ? null : r.error.issues.map((i) => i.path.join('.'));
};

/** A real round with answer `i` replaced (its other fields kept unless given). */
function patched(level: number, i: number, patch: Record<string, unknown>) {
  const a: Record<string, unknown>[] = round('RRRRRRRRRR', level);
  a[i] = { ...a[i], ...patch };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete a[i]![k];
  return { answers: a };
}

describe('measureResult (forged results get 400 VALIDATION)', () => {
  it('accepts real rounds on every level, over many seeds', () => {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 0; seed < 100; seed++) {
        expect(fields({ answers: round('RWRRWRRRRW', level, seed) })).toBeNull();
      }
    }
  });

  it('refuses anything but 10 answers', () => {
    expect(fields({ answers: round('RRRRRRRRR') })).not.toBeNull();
    expect(fields({ answers: [...round('RRRRRRRRRR'), round('R', 1, 7)[0]] })).not.toBeNull();
    expect(fields({})).toEqual(['answers']);
  });

  it('refuses a question asked twice, also a compare pair in mirror order', () => {
    const a = round('RRRRRRRRRR');
    a[9] = { ...a[0]! };
    expect(fields({ answers: a })).toEqual(['answers']);
    const c = round('RRRRRRRRRR', 4);
    const { q, b } = c[0]!;
    const mirror = { ...c[0]!, q: b!, b: q, chosen: 'same' as const };
    expect(fields({ answers: [...c.slice(0, 9), mirror] })).not.toBeNull();
  });

  it('refuses units the game does not know, mixed kinds and out-of-range amounts', () => {
    expect(fields(patched(1, 0, { q: { base: 3000, unit: 'yd' } }))).not.toBeNull();
    expect(fields(patched(1, 0, { to: 'inch' }))).not.toBeNull();
    // kg vs ml on level 4.
    expect(
      fields(
        patched(4, 0, {
          q: { base: 800, unit: 'kg' },
          b: { base: 750, unit: 'ml' },
          chosen: 'left',
        }),
      ),
    ).not.toBeNull();
    // Level 1 in grams.
    expect(
      fields(patched(1, 0, { q: { base: 3000, unit: 'kg' }, to: 'g', chosen: 3000 })),
    ).not.toBeNull();
    // 99 km on a level that shows at most 10 km; 0 and negative amounts.
    expect(
      fields(patched(3, 0, { q: { base: 99_500_000, unit: 'km' }, to: 'm', chosen: 99_500_000 })),
    ).not.toBeNull();
    expect(fields(patched(1, 0, { q: { base: 0, unit: 'm' }, chosen: 0 }))).not.toBeNull();
    expect(fields(patched(1, 0, { q: { base: -3000, unit: 'm' } }))).not.toBeNull();
  });

  it('refuses floats anywhere: amounts and picks are whole base units', () => {
    expect(fields(patched(3, 0, { q: { base: 1.5, unit: 'm' } }))).not.toBeNull();
    expect(fields(patched(1, 0, { chosen: 300.5 }))).not.toBeNull();
  });

  it('refuses a pick the level cannot show, and a compare pick that is not a side', () => {
    const a = round('RRRRRRRRRR', 1);
    const i = a.findIndex((x) => x.to === 'cm');
    expect(fields(patched(1, i, { chosen: (a[i]!.chosen as number) + 5 }))).not.toBeNull(); // 4,5 cm
    expect(fields(patched(4, 0, { chosen: 'bigger' }))).not.toBeNull();
    expect(fields(patched(1, 0, { chosen: 'left' }))).not.toBeNull();
  });

  it('refuses a round mixing levels, and the wrong kind for a level', () => {
    const one = round('RRRRRRRRRR', 1);
    const two = round('RRRRRRRRRR', 2);
    expect(fields({ answers: [...one.slice(0, 9), two[0]] })).toEqual(['answers']);
    // A time question sent as "convert".
    expect(fields(patched(5, 0, { kind: 'convert' }))).not.toBeNull();
    expect(fields(patched(1, 0, { b: { base: 300, unit: 'cm' } }))).not.toBeNull();
  });
});

describe('applyResult (the server decides everything)', () => {
  const start = measureServer.initialProgress();

  it('scores right answers from the parameters, never a claimed score', () => {
    const answers = round('RRRWRRRRRR');
    const { next, xpAwarded } = measureServer.applyResult(
      start,
      measureResult.parse({ answers, correct: 10, xp: 1000 }),
      NOW,
    );
    const score = scoreRound(answers.map((a, i) => ({ right: i !== 3, ms: a.ms })));
    expect(xpAwarded).toBe(score.xp);
    expect(next.xp).toBe(score.xp);
    expect(next.data).toMatchObject({
      rounds: 1,
      last: 9,
      best: 9,
      lastPlayedAt: NOW.toISOString(),
    });
  });

  it('too-fast answers count for nothing', () => {
    const { next, xpAwarded } = measureServer.applyResult(
      start,
      measureResult.parse({ answers: round('FFFFFFFFFF') }),
      NOW,
    );
    expect(xpAwarded).toBe(0);
    expect(next.data.lastCounted).toBe(0);
  });

  it('levels up after 2 good rounds, down after 2 hard rounds, XP kept, top level 5', () => {
    let p = start;
    for (let i = 0; i < 2; i++) {
      p = measureServer.applyResult(
        p,
        measureResult.parse({ answers: round('RRRRRRRRRR', p.level, i) }),
        NOW,
      ).next;
    }
    expect(p.level).toBe(2);
    const xp = p.xp;
    for (let i = 0; i < 2; i++) {
      p = measureServer.applyResult(
        p,
        measureResult.parse({ answers: round('WWWWWWRRRR', p.level, i) }),
        NOW,
      ).next;
    }
    expect(p.level).toBe(1);
    expect(p.xp).toBeGreaterThanOrEqual(xp);
    const top = { ...start, level: 5 };
    const after = measureServer.applyResult(
      top,
      measureResult.parse({ answers: round('RRRRRRRRRR', 5) }),
      NOW,
    ).next;
    expect(after.level).toBe(5);
  });

  it('reads any stored data safely', () => {
    expect(normalizeData(null)).toEqual(initialData());
    expect(normalizeData({ rounds: -1, best: 99, lastNote: 'nope' })).toEqual(initialData());
    expect(measureServer.migrate!(0, { rounds: 3 })).toMatchObject({ rounds: 3 });
  });
});
