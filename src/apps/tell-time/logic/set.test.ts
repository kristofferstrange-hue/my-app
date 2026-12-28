import { describe, expect, it } from 'vitest';
import { handAngles, sameTime, toMinuteOfHalfDay } from './clock';
import { is24Hour } from './digital';
import { MAX_LEVEL } from './levels';
import { minutesForLevel, roundTimes, seededRng, timesForLevel } from './questions';
import {
  handFromPoint,
  makeSetRound,
  minuteMark,
  minuteStep,
  startTime,
  stepHour,
  stepMinute,
} from './set';

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

/** The point `r` from the centre at `angle` degrees clockwise from 12. */
const at = (angle: number, r = 60): [number, number] => [
  r * Math.sin((angle * Math.PI) / 180),
  -r * Math.cos((angle * Math.PI) / 180),
];

describe('setting the hands (ENH-0019)', () => {
  it('levels 1-4 move the minutes by 5, level 5 by 1, and every time asked can be reached', () => {
    expect(LEVELS.map(minuteStep)).toEqual([5, 5, 5, 5, 1]);
    for (const level of LEVELS)
      for (const m of minutesForLevel(level)) expect(m % minuteStep(level)).toBe(0);
  });

  it('hours go round the face and keep the minutes', () => {
    expect(stepHour({ h: 12, m: 45 }, 1)).toEqual({ h: 1, m: 45 });
    expect(stepHour({ h: 1, m: 45 }, -1)).toEqual({ h: 12, m: 45 });
  });

  it('minutes go round the face and never change the hour', () => {
    expect(stepMinute({ h: 3, m: 55 }, 5)).toEqual({ h: 3, m: 0 });
    expect(stepMinute({ h: 3, m: 0 }, -5)).toEqual({ h: 3, m: 55 });
    expect(stepMinute({ h: 3, m: 59 }, 1)).toEqual({ h: 3, m: 0 });
    expect(stepMinute({ h: 3, m: 0 }, -1)).toEqual({ h: 3, m: 59 });
  });

  it('the hour hand moves along with the minutes', () => {
    expect(handAngles(stepMinute({ h: 3, m: 25 }, 5)).hour).toBe(105);
  });

  it('never starts on the right answer', () => {
    expect(startTime({ h: 3, m: 45 })).toEqual({ h: 12, m: 0 });
    expect(startTime({ h: 12, m: 30 })).toEqual({ h: 12, m: 0 });
    expect(startTime({ h: 12, m: 0 })).toEqual({ h: 6, m: 0 });
    for (const t of timesForLevel(5)) {
      expect(sameTime(startTime(t), t)).toBe(false);
      const late = { h: (t.h + 12) % 24, m: t.m };
      expect(sameTime(startTime(late), late)).toBe(false);
    }
  });

  it('dragging to where a hand points gives that time, for every hour and minute', () => {
    for (const t of timesForLevel(5)) {
      const { hour, minute } = handAngles(t);
      expect(handFromPoint('minute', ...at(minute), { h: t.h, m: 0 }, 1)).toEqual(t);
      expect(handFromPoint('hour', ...at(hour), { h: 6, m: t.m }, 1)).toEqual(t);
    }
  });

  it('the minute hand snaps to every 5 minutes, also just before 12', () => {
    const now = { h: 3, m: 20 };
    for (let m = 0; m < 60; m += 5)
      for (const off of [-14, 0, 14])
        expect(handFromPoint('minute', ...at(m * 6 + off), now, 5)).toEqual({ h: 3, m });
  });

  it('a point on the centre has no direction and changes nothing', () => {
    expect(handFromPoint('minute', 3, 3, { h: 3, m: 20 }, 5)).toEqual({ h: 3, m: 20 });
  });

  it('says where the long hand points, by number and small marks', () => {
    expect(minuteMark(0)).toEqual({ number: 12, marks: 0 });
    expect(minuteMark(45)).toEqual({ number: 9, marks: 0 });
    expect(minuteMark(47)).toEqual({ number: 9, marks: 2 });
    expect(minuteMark(3)).toEqual({ number: 12, marks: 3 });
  });
});

describe('makeSetRound (ENH-0019)', () => {
  it.each(LEVELS)('level %i: 10 different times, words and digital in turn', (level) => {
    for (const seed of SEEDS) {
      const round = makeSetRound(level, seededRng(seed));
      expect(round.map((q) => q.show)).toEqual(
        Array.from({ length: 10 }, (_, i) => (i % 2 ? 'digital' : 'words')),
      );
      expect(new Set(round.map((q) => toMinuteOfHalfDay(q.time))).size).toBe(10);
      for (const q of round) expect(minutesForLevel(level)).toContain(q.time.m);
    }
  });

  it('24-hour times: none on levels 1-3; about half from level 4, always digital', () => {
    for (const level of LEVELS) {
      let late = 0;
      for (const seed of SEEDS)
        for (const q of makeSetRound(level, seededRng(seed))) {
          expect(q.time.h).toBeGreaterThanOrEqual(1);
          expect(q.time.h).toBeLessThanOrEqual(23);
          if (!is24Hour(q.time)) continue;
          expect(q.show).toBe('digital');
          late++;
        }
      const share = late / (SEEDS.length * 10);
      if (level < 4) expect(share).toBe(0);
      else expect(share).toBeGreaterThan(0.4);
      expect(share).toBeLessThanOrEqual(0.5);
    }
  });

  it('asks the times of a read-the-clock round, with due tricky times tagged', () => {
    const tricky = [{ h: 3, m: 45, need: 2, right: 0, due: 2 }];
    const round = makeSetRound(4, seededRng(7), tricky, 2);
    const times = roundTimes(4, seededRng(7), tricky, 2);
    expect(round.map((q) => toMinuteOfHalfDay(q.time))).toEqual(
      times.map((t) => toMinuteOfHalfDay(t.time)),
    );
    expect(round.filter((q) => q.retry).map((q) => toMinuteOfHalfDay(q.time))).toEqual([225]);
  });
});
