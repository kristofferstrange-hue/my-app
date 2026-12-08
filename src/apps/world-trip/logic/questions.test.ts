import { describe, expect, it } from 'vitest';
import { CAPITAL_CODES } from '../data/europe';
import { lookalikesOf } from '../data/lookalikes';
import {
  clampLevel,
  LEVEL_ADDS,
  makeOptions,
  makeRound,
  MAX_LEVEL,
  NEW_PER_ROUND,
  newForLevel,
  OPTION_COUNT,
  poolForLevel,
  ROUND_LENGTH,
  seededRng,
} from './questions';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

describe('levels', () => {
  it('add up to the 41 countries with a capital question, each once', () => {
    const all = Object.values(LEVEL_ADDS).flat();
    expect(all).toHaveLength(41);
    expect([...all].sort()).toEqual([...CAPITAL_CODES].sort());
    expect(poolForLevel(1)).toHaveLength(16);
    expect(poolForLevel(2)).toHaveLength(25);
    expect(poolForLevel(3)).toHaveLength(39);
    expect(poolForLevel(4)).toHaveLength(41);
    expect(newForLevel(4)).toEqual(['AD', 'LI']);
  });

  it('clamp to 1..4', () => {
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(9)).toBe(MAX_LEVEL);
    expect(clampLevel(Number.NaN)).toBe(1);
    expect(clampLevel(2.7)).toBe(2);
  });
});

describe('makeRound', () => {
  it.each([1, 2, 3, 4])('level %i: 10 different countries from the level, both kinds', (level) => {
    for (const seed of SEEDS) {
      const round = makeRound(level, seededRng(seed));
      expect(round).toHaveLength(ROUND_LENGTH);
      expect(new Set(round.map((q) => q.country)).size).toBe(ROUND_LENGTH);
      expect(round.filter((q) => q.kind === 'capitalOf')).toHaveLength(5);
      expect(round.filter((q) => q.kind === 'countryOf')).toHaveLength(5);
      const pool = poolForLevel(level);
      for (const q of round) {
        expect(pool).toContain(q.country);
        expect(q.options).toHaveLength(OPTION_COUNT);
        expect(new Set(q.options).size).toBe(OPTION_COUNT);
        expect(q.options.filter((o) => o === q.country)).toHaveLength(1);
        for (const o of q.options) expect(CAPITAL_CODES).toContain(o);
      }
    }
  });

  it.each([2, 3])('level %i: at least 6 new countries, the rest review', (level) => {
    for (const seed of SEEDS) {
      const round = makeRound(level, seededRng(seed));
      const fresh = round.filter((q) => newForLevel(level).includes(q.country));
      expect(fresh.length).toBeGreaterThanOrEqual(NEW_PER_ROUND);
    }
  });

  it('levels 1-3 take options from the level pool only', () => {
    for (const level of [1, 2, 3]) {
      const pool = poolForLevel(level);
      for (const seed of SEEDS) {
        for (const q of makeRound(level, seededRng(seed))) {
          for (const o of q.options) expect(pool).toContain(o);
        }
      }
    }
  });

  it('is the same for the same seed', () => {
    expect(makeRound(3, seededRng(7))).toEqual(makeRound(3, seededRng(7)));
  });
});

describe('makeOptions on level 4 (look-alikes first)', () => {
  it('uses every look-alike that has a capital question before any other country', () => {
    for (const seed of SEEDS) {
      const sk = makeOptions('SK', 4, seededRng(seed));
      expect(sk).toEqual(expect.arrayContaining(['SK', 'SI', 'CZ']));
      const no = makeOptions('NO', 4, seededRng(seed));
      expect([...no].sort()).toEqual(['DK', 'FI', 'NO', 'SE']);
      const rs = makeOptions('RS', 4, seededRng(seed));
      expect([...rs].sort()).toEqual(['BA', 'HR', 'ME', 'RS']);
      // Belgium: NL is a look-alike; LU (no capital question) never is an option.
      const be = makeOptions('BE', 4, seededRng(seed));
      expect(be).toContain('NL');
      expect(be).not.toContain('LU');
    }
  });

  it('fills up with other countries when there are fewer than 3 look-alikes', () => {
    for (const seed of SEEDS) {
      const al = makeOptions('AL', 4, seededRng(seed));
      expect(al).toHaveLength(4);
      expect(lookalikesOf('AL')).toEqual([]);
    }
  });
});
