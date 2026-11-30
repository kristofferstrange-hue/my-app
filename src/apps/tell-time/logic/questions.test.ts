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
import { TRICKY_PER_ROUND } from './levels';
import type { TrickyTime } from './tricky';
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

  it('level 5 wrong options are plausible: hour off, past vs to, nearest five, one tick off', () => {
    const wrong = wrongOptions({ h: 3, m: 7 }, 5, seededRng(3));
    const plausible = new Set(['4:07', '2:07', '3:53', '4:53', '3:05', '3:10', '3:06', '3:08']);
    expect(wrong.every((t) => plausible.has(fmt(t)))).toBe(true);
  });
});

const fmt = (t: ClockTime) => `${t.h}:${String(t.m).padStart(2, '0')}`;

describe('level-5 mistakes (ENH-0031)', () => {
  it('3:17: the minute hand read to the nearest five (3:15, 3:20) and one tick off (3:16, 3:18)', () => {
    const mistakes = plausibleMistakes({ h: 3, m: 17 }).map(fmt);
    expect(mistakes).toEqual(expect.arrayContaining(['3:15', '3:20', '3:16', '3:18']));
    // The older kinds are still there.
    expect(mistakes).toEqual(expect.arrayContaining(['4:17', '2:17', '3:43']));
  });

  it('wraps across the hour: 3:58 -> 3:55 / 4:00, 3:59 / 3:57; 4:00 -> 3:59 / 4:01', () => {
    expect(plausibleMistakes({ h: 3, m: 58 }).map(fmt)).toEqual(
      expect.arrayContaining(['3:55', '4:00', '3:57', '3:59']),
    );
    expect(plausibleMistakes({ h: 12, m: 0 }).map(fmt)).toEqual(
      expect.arrayContaining(['11:59', '12:01']),
    );
  });

  it('every wrong option for 3:17 at level 5 is a typical mistake, never a random time', () => {
    const plausible = new Set(plausibleMistakes({ h: 3, m: 17 }).map(fmt));
    for (let seed = 0; seed < 50; seed++) {
      const wrong = wrongOptions({ h: 3, m: 17 }, 5, seededRng(seed));
      expect(wrong).toHaveLength(OPTION_COUNT - 1);
      expect(wrong.every((t) => plausible.has(fmt(t)))).toBe(true);
    }
  });

  it('shows up at level 5 for 3:17 in some rounds (nearest five and one tick off)', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 50; seed++) {
      wrongOptions({ h: 3, m: 17 }, 5, seededRng(seed)).forEach((t) => seen.add(fmt(t)));
    }
    for (const t of ['3:15', '3:20', '3:16', '3:18']) expect(seen).toContain(t);
  });

  it('level 4 is unaffected: only five-minute options', () => {
    for (let seed = 0; seed < 20; seed++) {
      const wrong = wrongOptions({ h: 3, m: 20 }, 4, seededRng(seed));
      expect(wrong.every((t) => t.m % 5 === 0)).toBe(true);
    }
  });
});

describe('makeRound with tricky times (ENH-0032)', () => {
  const tricky = (h: number, m: number, due: number): TrickyTime => ({
    h,
    m,
    need: 2,
    right: 0,
    due,
  });
  const fiveDue = [
    tricky(7, 30, 4),
    tricky(2, 0, 2),
    tricky(9, 30, 3),
    tricky(4, 30, 1),
    tricky(11, 0, 5),
  ];

  it('0 tricky times: the same round as before ENH-0032', () => {
    for (let seed = 0; seed < 10; seed++) {
      expect(makeRound(3, seededRng(seed), [], 1)).toEqual(makeRound(3, seededRng(seed)));
      expect(makeRound(3, seededRng(seed)).some((q) => q.retry)).toBe(false);
    }
  });

  it('2 due tricky times: both asked, tagged retry, 10 different times', () => {
    const list = [tricky(4, 30, 1), tricky(9, 0, 2)];
    for (let seed = 0; seed < 30; seed++) {
      const round = makeRound(2, seededRng(seed), list, 2);
      expect(round).toHaveLength(ROUND_LENGTH);
      expect(new Set(round.map((q) => key(q.time))).size).toBe(ROUND_LENGTH);
      const retried = round.filter((q) => q.retry).map((q) => q.time);
      expect(retried).toHaveLength(2);
      expect(retried).toEqual(
        expect.arrayContaining([
          { h: 4, m: 30 },
          { h: 9, m: 0 },
        ]),
      );
    }
  });

  it('5 due tricky times: exactly the 3 oldest, no repeats', () => {
    for (let seed = 0; seed < 30; seed++) {
      const round = makeRound(2, seededRng(seed), fiveDue, 5);
      expect(round).toHaveLength(ROUND_LENGTH);
      expect(new Set(round.map((q) => key(q.time))).size).toBe(ROUND_LENGTH);
      const retried = round.filter((q) => q.retry).map((q) => q.time);
      expect(retried).toHaveLength(TRICKY_PER_ROUND);
      expect(retried).toEqual(
        expect.arrayContaining([
          { h: 4, m: 30 },
          { h: 2, m: 0 },
          { h: 9, m: 30 },
        ]),
      );
      // A retried time is a normal question: 4 options, one right.
      for (const q of round.filter((x) => x.retry)) {
        expect(q.options).toHaveLength(OPTION_COUNT);
        expect(q.options.filter((o) => sameTime(o, q.time))).toHaveLength(1);
      }
    }
  });

  it('only times that are due by this round number', () => {
    const retried = makeRound(2, seededRng(1), fiveDue, 2).filter((q) => q.retry);
    expect(retried.map((q) => q.time)).toEqual(
      expect.arrayContaining([
        { h: 4, m: 30 },
        { h: 2, m: 0 },
      ]),
    );
    expect(retried).toHaveLength(2);
  });

  it('level fit: 3:20 is not asked at level 3, and comes back at level 4', () => {
    const list = [tricky(3, 20, 1)];
    for (let seed = 0; seed < 20; seed++) {
      const l3 = makeRound(3, seededRng(seed), list, 5);
      expect(l3.some((q) => q.retry)).toBe(false);
      expect(l3.some((q) => sameTime(q.time, { h: 3, m: 20 }))).toBe(false);
      const l4 = makeRound(4, seededRng(seed), list, 5);
      expect(l4.filter((q) => q.retry).map((q) => q.time)).toEqual([{ h: 3, m: 20 }]);
    }
  });

  it('with k tricky times at least half of the other 10 - k are fresh minutes', () => {
    for (const level of [2, 3, 4, 5]) {
      const older = new Set(minutesForLevel(level - 1));
      for (const k of [0, 1, 2, 3]) {
        const list = fiveDue.slice(0, k).map((t) => ({ ...t, due: 1 }));
        for (let seed = 0; seed < 20; seed++) {
          const others = makeRound(level, seededRng(seed), list, 1).filter((q) => !q.retry);
          expect(others).toHaveLength(ROUND_LENGTH - k);
          const freshCount = others.filter((q) => !older.has(q.time.m)).length;
          expect(freshCount).toBeGreaterThanOrEqual(Math.ceil((ROUND_LENGTH - k) / 2));
        }
      }
    }
  });
});
