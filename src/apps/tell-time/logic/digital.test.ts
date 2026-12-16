import { describe, expect, it } from 'vitest';
import { digitalInWords, digitalTime, faceTime, is24Hour, partOfDay } from './digital';

describe('faceTime: 24 h -> the 12-hour clock face (ENH-0011)', () => {
  it.each([
    [0, 30, 12],
    [1, 0, 1],
    [11, 59, 11],
    [12, 15, 12],
    [13, 0, 1],
    [15, 45, 3],
    [20, 5, 8],
    [23, 59, 11],
  ])('%i:%i is the %i o’clock face', (h, m, face) => {
    expect(faceTime({ h, m })).toEqual({ h: face, m });
  });

  it('maps every hour 0..23 to 1..12, h and h + 12 to the same face', () => {
    for (let h = 0; h < 12; h++) {
      const f = faceTime({ h, m: 7 }).h;
      expect(f).toBeGreaterThanOrEqual(1);
      expect(f).toBeLessThanOrEqual(12);
      expect(faceTime({ h: h + 12, m: 7 }).h).toBe(f);
    }
  });
});

describe('is24Hour and digitalTime', () => {
  it('13:00-23:59 and 00:xx are 24-hour times; 01:00-12:59 are not', () => {
    for (let h = 0; h < 24; h++) expect(is24Hour({ h, m: 0 })).toBe(h === 0 || h >= 13);
  });

  it('shows two digits for hours and minutes', () => {
    expect(digitalTime({ h: 3, m: 45 })).toBe('03:45');
    expect(digitalTime({ h: 15, m: 5 })).toBe('15:05');
    expect(digitalTime({ h: 12, m: 0 })).toBe('12:00');
    expect(digitalTime({ h: 0, m: 9 })).toBe('00:09');
  });
});

/** The AC tables, hour by hour (ENH-0011 and the sprint-6 refinement for fr). */
const EXPECTED: Record<'en' | 'nb' | 'fr', string[]> = {
  en: [
    ...Array<string>(5).fill('at night'), // 00-04
    ...Array<string>(7).fill('in the morning'), // 05-11
    ...Array<string>(6).fill('in the afternoon'), // 12-17
    ...Array<string>(4).fill('in the evening'), // 18-21
    ...Array<string>(2).fill('at night'), // 22-23
  ],
  nb: [
    ...Array<string>(6).fill('om natta'), // 00-05
    ...Array<string>(4).fill('om morgenen'), // 06-09
    ...Array<string>(2).fill('om formiddagen'), // 10-11
    ...Array<string>(6).fill('om ettermiddagen'), // 12-17
    ...Array<string>(6).fill('om kvelden'), // 18-23
  ],
  fr: [
    ...Array<string>(12).fill('du matin'), // 00-11
    ...Array<string>(6).fill('de l’après-midi'), // 12-17
    ...Array<string>(6).fill('du soir'), // 18-23
  ],
};

describe('partOfDay: all 24 hours in en, nb and fr', () => {
  for (const locale of ['en', 'nb', 'fr'] as const) {
    it(`${locale}: the table has 24 rows`, () => expect(EXPECTED[locale]).toHaveLength(24));
    for (let h = 0; h < 24; h++) {
      it(`${locale} ${String(h).padStart(2, '0')}:00 -> "${EXPECTED[locale][h]}"`, () => {
        expect(partOfDay(h, locale)).toBe(EXPECTED[locale][h]);
      });
    }
  }
});

describe('digitalInWords', () => {
  it('a 24-hour time says the part of the day (the AC examples)', () => {
    expect(digitalInWords({ h: 15, m: 45 }, 'en')).toBe('quarter to four in the afternoon');
    expect(digitalInWords({ h: 15, m: 45 }, 'nb')).toBe('kvart på fire om ettermiddagen');
    expect(digitalInWords({ h: 15, m: 45 }, 'fr')).toBe(
      'quatre heures moins le quart de l’après-midi',
    );
    expect(digitalInWords({ h: 21, m: 30 }, 'nb')).toBe('halv ti om kvelden');
    expect(digitalInWords({ h: 22, m: 0 }, 'en')).toBe("ten o'clock at night");
  });

  it('a 12-hour time does not', () => {
    expect(digitalInWords({ h: 3, m: 45 }, 'en')).toBe('quarter to four');
    expect(digitalInWords({ h: 3, m: 45 }, 'nb')).toBe('kvart på fire');
    expect(digitalInWords({ h: 12, m: 30 }, 'fr')).toBe('douze heures et demie');
  });
});
