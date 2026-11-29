import { describe, expect, it } from 'vitest';
import { sameTime, toMinuteOfHalfDay, type ClockTime } from './clock';
import {
  clampLevel,
  makeQuestion,
  makeRound,
  MAX_PLAYABLE_LEVEL,
  minutesForLevel,
  OPTION_COUNT,
  plausibleMistakes,
  ROUND_LENGTH,
  seededRng,
  timesForLevel,
  wrongOptions,
} from './questions';
import { timeInWords } from './wording';

const key = (t: ClockTime) => toMinuteOfHalfDay(t);

describe('seededRng', () => {
  it('is deterministic per seed and in [0, 1)', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seededRng(43)()).not.toBe(seededRng(42)());
  });
});

describe('levels', () => {
  it('L1 whole hours, L2 + half hours, L3 + quarters, L4 + 5 minutes, L5 any minute', () => {
    expect(minutesForLevel(1)).toEqual([0]);
    expect(minutesForLevel(2)).toEqual([0, 30]);
    expect(minutesForLevel(3)).toEqual([0, 15, 30, 45]);
    expect(minutesForLevel(4)).toHaveLength(12);
    expect(minutesForLevel(5)).toHaveLength(60);
    expect(timesForLevel(3)).toHaveLength(48);
  });

  it('plays levels 1 to 5 (ENH-0031)', () => {
    expect(MAX_PLAYABLE_LEVEL).toBe(5);
    expect([0, 1, 2, 3, 4, 5, 6, 9, 4.7, -2, Number.NaN].map(clampLevel)).toEqual([
      1, 1, 2, 3, 4, 5, 5, 5, 4, 1, 1,
    ]);
  });

  it('L4 asks every 5 minutes, L5 any minute', () => {
    expect(minutesForLevel(4)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
    expect(minutesForLevel(5)).toEqual(Array.from({ length: 60 }, (_, i) => i));
    expect(timesForLevel(4)).toHaveLength(144);
    expect(timesForLevel(5)).toHaveLength(720);
  });
});

describe('wrong options', () => {
  it('are plausible mistakes: hands swapped, one hour off, past vs to', () => {
    expect(plausibleMistakes({ h: 3, m: 0 })).toContainEqual({ h: 12, m: 15 });
    expect(plausibleMistakes({ h: 3, m: 30 })).toEqual(
      expect.arrayContaining([
        { h: 4, m: 30 },
        { h: 2, m: 30 },
      ]),
    );
    expect(plausibleMistakes({ h: 3, m: 15 })).toEqual(
      expect.arrayContaining([
        { h: 3, m: 45 },
        { h: 4, m: 45 },
      ]),
    );
    expect(plausibleMistakes({ h: 3, m: 45 })).toContainEqual({ h: 2, m: 15 });
  });

  it('L3 quarter past three offers quarter to / one hour off', () => {
    const wrong = wrongOptions({ h: 3, m: 15 }, 3, seededRng(1));
    const plausible = new Set(['3:45', '4:45', '4:15', '2:15']);
    expect(wrong.every((t) => plausible.has(`${t.h}:${String(t.m).padStart(2, '0')}`))).toBe(true);
  });

  for (const level of [1, 2, 3, 4, 5]) {
    it(`level ${level}: every time gets ${OPTION_COUNT} different options, one right, all in the level`, () => {
      const allowed = new Set(minutesForLevel(level));
      const rng = seededRng(level);
      for (const time of timesForLevel(level)) {
        const q = makeQuestion(time, level, rng);
        expect(q.options).toHaveLength(OPTION_COUNT);
        expect(new Set(q.options.map(key)).size).toBe(OPTION_COUNT);
        expect(q.options.filter((o) => sameTime(o, time))).toHaveLength(1);
        expect(q.options.every((o) => allowed.has(o.m))).toBe(true);
        // Different times also read differently, in both languages.
        for (const locale of ['en', 'nb'] as const) {
          expect(new Set(q.options.map((o) => timeInWords(o, locale))).size).toBe(OPTION_COUNT);
        }
      }
    });
  }
});

describe('makeRound', () => {
  it('is the same for the same seed', () => {
    expect(makeRound(2, seededRng(7))).toEqual(makeRound(2, seededRng(7)));
    expect(makeRound(2, seededRng(7))).not.toEqual(makeRound(2, seededRng(8)));
  });

  for (const level of [1, 2, 3, 4, 5]) {
    it(`level ${level}: ${ROUND_LENGTH} different times from the level`, () => {
      for (let seed = 0; seed < 50; seed++) {
        const round = makeRound(level, seededRng(seed));
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(new Set(round.map((q) => key(q.time))).size).toBe(ROUND_LENGTH);
        const allowed = new Set(minutesForLevel(level));
        expect(round.every((q) => allowed.has(q.time.m))).toBe(true);
      }
    });
  }

  it('practises what is new: at least half of a level-3 round is quarters', () => {
    for (let seed = 0; seed < 20; seed++) {
      const quarters = makeRound(3, seededRng(seed)).filter((q) => q.time.m % 30 !== 0);
      expect(quarters.length).toBeGreaterThanOrEqual(ROUND_LENGTH / 2);
    }
  });

  it('practises what is new at levels 4 and 5', () => {
    for (let seed = 0; seed < 20; seed++) {
      const fives = makeRound(4, seededRng(seed)).filter((q) => q.time.m % 15 !== 0);
      expect(fives.length).toBeGreaterThanOrEqual(ROUND_LENGTH / 2);
      const any = makeRound(5, seededRng(seed)).filter((q) => q.time.m % 5 !== 0);
      expect(any.length).toBeGreaterThanOrEqual(ROUND_LENGTH / 2);
    }
  });

  it('level 5 wrong options are still plausible: one hour off or past vs to', () => {
    const wrong = wrongOptions({ h: 3, m: 7 }, 5, seededRng(3));
    const plausible = new Set(['4:07', '2:07', '3:53', '4:53']);
    expect(wrong.every((t) => plausible.has(`${t.h}:${String(t.m).padStart(2, '0')}`))).toBe(true);
  });
});
