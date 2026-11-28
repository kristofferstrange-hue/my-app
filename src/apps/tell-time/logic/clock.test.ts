import { describe, expect, it } from 'vitest';
import {
  fromMinuteOfHalfDay,
  handAngles,
  isValidTime,
  nextHour,
  normalizeHour,
  sameTime,
  toMinuteOfHalfDay,
} from './clock';

describe('clock math', () => {
  it('normalizes hours to 1..12', () => {
    expect([0, 1, 11, 12, 13, -1, 24].map(normalizeHour)).toEqual([12, 1, 11, 12, 1, 11, 12]);
    expect(nextHour(12)).toBe(1);
    expect(nextHour(3)).toBe(4);
  });

  it('round-trips every minute of the half day', () => {
    for (let i = 0; i < 720; i++) {
      const t = fromMinuteOfHalfDay(i);
      expect(isValidTime(t)).toBe(true);
      expect(toMinuteOfHalfDay(t)).toBe(i);
    }
    expect(sameTime({ h: 12, m: 5 }, { h: 0, m: 5 })).toBe(true);
    expect(sameTime({ h: 3, m: 15 }, { h: 3, m: 45 })).toBe(false);
  });

  it('places the hour hand proportionally (3:30 is halfway between 3 and 4)', () => {
    expect(handAngles({ h: 3, m: 0 })).toEqual({ hour: 90, minute: 0 });
    expect(handAngles({ h: 3, m: 30 })).toEqual({ hour: 105, minute: 180 });
    expect(handAngles({ h: 12, m: 15 })).toEqual({ hour: 7.5, minute: 90 });
    expect(handAngles({ h: 9, m: 45 })).toEqual({ hour: 292.5, minute: 270 });
  });
});
