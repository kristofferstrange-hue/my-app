import { describe, expect, it } from 'vitest';
import { sameTime, toMinuteOfHalfDay, type ClockTime } from './clock';
import { faceTime, is24Hour } from './digital';
import { makeMatchRound, matchMistakes, MATCH_24H_FROM, wrongClocks } from './match';
import {
  makeRound,
  minutesForLevel,
  OPTION_COUNT,
  ROUND_LENGTH,
  roundTimes,
  seededRng,
  wrongOptions,
} from './questions';
import type { TrickyTime } from './tricky';

const SEEDS = Array.from({ length: 200 }, (_, i) => 1000 + i * 7919);
const key = (t: ClockTime) => `${t.h}:${t.m}`;

describe('matchMistakes: the typical mistakes for a 24-hour time (ENH-0011)', () => {
  it('15:45: last digit as hour (5:45), quarter past vs to (3:15), one hour off (4:45) first', () => {
    expect(matchMistakes({ h: 15, m: 45 }).slice(0, 3)).toEqual([
      { h: 5, m: 45 },
      { h: 3, m: 15 },
      { h: 4, m: 45 },
    ]);
  });

  it('20:xx has no last-digit hour (no 0 on the face); :00 and :30 have no mirrored minute', () => {
    expect(matchMistakes({ h: 20, m: 10 }).slice(0, 2)).toEqual([
      { h: 8, m: 50 },
      { h: 9, m: 10 },
    ]);
    expect(matchMistakes({ h: 14, m: 0 }).slice(0, 2)).toEqual([
      { h: 4, m: 0 },
      { h: 3, m: 0 },
    ]);
  });

  it('every mistake is a clock face (h 1..12) and never the right clock', () => {
    for (let h = 13; h <= 23; h++)
      for (let m = 0; m < 60; m++) {
        for (const t of matchMistakes({ h, m })) {
          expect(t.h).toBeGreaterThanOrEqual(1);
          expect(t.h).toBeLessThanOrEqual(12);
        }
        expect(matchMistakes({ h, m }).slice(0, 3).map(key)).not.toContain(key(faceTime({ h, m })));
      }
  });
});

describe('wrongClocks', () => {
  it('a 24-hour time at level 4 shows exactly the three typical mistakes', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      expect(wrongClocks({ h: 15, m: 45 }, 4, seededRng(seed))).toEqual([
        { h: 5, m: 45 },
        { h: 3, m: 15 },
        { h: 4, m: 45 },
      ]);
    }
  });

  it('a 12-hour time gets the read-the-clock wrong options (same RNG, same options)', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      expect(wrongClocks({ h: 3, m: 45 }, 3, seededRng(seed))).toEqual(
        wrongOptions({ h: 3, m: 45 }, 3, seededRng(seed)),
      );
    }
  });

  it('every 24-hour time at levels 4 and 5: 3 different clocks on the level’s minutes', () => {
    for (const level of [4, 5]) {
      const allowed = new Set(minutesForLevel(level));
      for (let h = 13; h <= 23; h++)
        for (const m of minutesForLevel(level)) {
          const wrong = wrongClocks({ h, m }, level, seededRng(h * 60 + m));
          expect(wrong).toHaveLength(OPTION_COUNT - 1);
          const keys = new Set([...wrong, faceTime({ h, m })].map(toMinuteOfHalfDay));
          expect(keys.size).toBe(OPTION_COUNT);
          for (const t of wrong) expect(allowed.has(t.m)).toBe(true);
        }
    }
  });
});

describe('makeMatchRound', () => {
  for (let level = 1; level <= 5; level++) {
    it(`level ${level}: 10 questions, no clock twice, 4 different clocks with one right`, () => {
      const allowed = new Set(minutesForLevel(level));
      for (const seed of SEEDS) {
        const round = makeMatchRound(level, seededRng(seed));
        expect(round).toHaveLength(ROUND_LENGTH);
        expect(new Set(round.map((q) => toMinuteOfHalfDay(q.time))).size).toBe(ROUND_LENGTH);
        for (const q of round) {
          expect(allowed.has(q.time.m)).toBe(true);
          expect(q.options).toHaveLength(OPTION_COUNT);
          expect(new Set(q.options.map(toMinuteOfHalfDay)).size).toBe(OPTION_COUNT);
          expect(q.options.filter((o) => sameTime(o, q.time))).toHaveLength(1);
          for (const o of q.options) {
            expect(o.h).toBeGreaterThanOrEqual(1);
            expect(o.h).toBeLessThanOrEqual(12);
            expect(allowed.has(o.m)).toBe(true);
          }
        }
      }
    });
  }

  it('levels 1-3: 12-hour times only (01:00-12:59)', () => {
    for (const level of [1, 2, 3])
      for (const seed of SEEDS)
        for (const q of makeMatchRound(level, seededRng(seed))) {
          expect(q.time.h).toBeGreaterThanOrEqual(1);
          expect(q.time.h).toBeLessThanOrEqual(12);
        }
  });

  it('levels 4-5: about half the times are 24-hour (13:00-23:59), the rest 12-hour', () => {
    expect(MATCH_24H_FROM).toBe(4);
    for (const level of [4, 5]) {
      let total = 0;
      for (const seed of SEEDS) {
        const round = makeMatchRound(level, seededRng(seed));
        const late = round.filter((q) => is24Hour(q.time));
        for (const q of late) {
          expect(q.time.h).toBeGreaterThanOrEqual(13);
          expect(q.time.h).toBeLessThanOrEqual(23);
        }
        // 5 of 10, or fewer only when a round has fewer than 5 times before noon.
        const morning = roundTimes(level, seededRng(seed)).filter((t) => t.time.h < 12).length;
        expect(late).toHaveLength(Math.min(5, morning));
        total += late.length;
      }
      expect(total / SEEDS.length).toBeGreaterThan(4.5);
    }
  });

  it('a 24-hour question always includes its typical mistakes (when on the level)', () => {
    for (const seed of SEEDS)
      for (const q of makeMatchRound(4, seededRng(seed)).filter((x) => is24Hour(x.time))) {
        const keys = q.options.map(key);
        const typical = matchMistakes(q.time).slice(0, 3);
        for (const t of typical.slice(0, 2)) expect(keys).toContain(key(t));
      }
  });

  it('is seeded: the same seed gives the same round', () => {
    expect(makeMatchRound(5, seededRng(42))).toEqual(makeMatchRound(5, seededRng(42)));
    expect(makeMatchRound(5, seededRng(42))).not.toEqual(makeMatchRound(5, seededRng(43)));
  });

  it('asks the same times as a read-the-clock round on levels 1-3 (one round generator)', () => {
    for (const seed of SEEDS.slice(0, 30)) {
      const times = makeMatchRound(3, seededRng(seed)).map((q) => key(q.time));
      expect(times).toEqual(roundTimes(3, seededRng(seed)).map((t) => key(t.time)));
    }
  });

  it('mixes in due tricky times, tagged retry (ENH-0032)', () => {
    const tricky: TrickyTime[] = [
      { h: 4, m: 30, need: 2, right: 0, due: 2 },
      { h: 7, m: 0, need: 2, right: 0, due: 2 },
    ];
    const round = makeMatchRound(2, seededRng(7), tricky, 2);
    const tagged = round.filter((q) => q.retry).map((q) => key(faceTime(q.time)));
    expect(tagged.sort()).toEqual(['4:30', '7:0']);
  });
});

describe('makeRound is unchanged by the roundTimes split', () => {
  it('asks roundTimes’ times in the same order', () => {
    for (const seed of SEEDS.slice(0, 30))
      for (let level = 1; level <= 5; level++) {
        expect(makeRound(level, seededRng(seed)).map((q) => key(q.time))).toEqual(
          roundTimes(level, seededRng(seed)).map((t) => key(t.time)),
        );
      }
  });
});
