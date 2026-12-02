import { describe, expect, it } from 'vitest';
import { fromMinuteOfHalfDay, MINUTES_PER_HALF_DAY } from './clock';
import { timeInWords } from './wording';

const at = (h: number, m: number) => ({ h, m });

describe('timeInWords: en (ENH-0010 acceptance criteria)', () => {
  it.each([
    [3, 0, "three o'clock"],
    [3, 5, 'five past three'],
    [3, 15, 'quarter past three'],
    [3, 25, 'twenty-five past three'],
    [3, 30, 'half past three'],
    [3, 35, 'twenty-five to four'],
    [3, 45, 'quarter to four'],
    [3, 55, 'five to four'],
    [3, 7, 'seven minutes past three'],
    [3, 52, 'eight minutes to four'],
    [3, 10, 'ten past three'],
    [3, 20, 'twenty past three'],
    [3, 40, 'twenty to four'],
    [3, 50, 'ten to four'],
    [3, 1, 'one minute past three'],
    [3, 59, 'one minute to four'],
    [3, 23, 'twenty-three minutes past three'],
  ])('%i:%i is "%s"', (h, m, words) => {
    expect(timeInWords(at(h, m), 'en')).toBe(words);
  });

  it('12 and 0 read "twelve", and the hour after 12 is "one"', () => {
    expect(timeInWords(at(12, 0), 'en')).toBe("twelve o'clock");
    expect(timeInWords(at(0, 15), 'en')).toBe('quarter past twelve');
    expect(timeInWords(at(12, 45), 'en')).toBe('quarter to one');
    expect(timeInWords(at(11, 45), 'en')).toBe('quarter to twelve');
  });
});

describe('timeInWords: nb (ENH-0010 acceptance criteria)', () => {
  it.each([
    [3, 0, 'klokka tre'],
    [3, 5, 'fem over tre'],
    [3, 10, 'ti over tre'],
    [3, 15, 'kvart over tre'],
    [3, 20, 'ti på halv fire'],
    [3, 25, 'fem på halv fire'],
    [3, 30, 'halv fire'],
    [3, 35, 'fem over halv fire'],
    [3, 40, 'ti over halv fire'],
    [3, 45, 'kvart på fire'],
    [3, 50, 'ti på fire'],
    [3, 55, 'fem på fire'],
  ])('%i:%i is "%s"', (h, m, words) => {
    expect(timeInWords(at(h, m), 'nb')).toBe(words);
  });
});

describe('timeInWords: nb off the five-minute marks (stakeholder decision, TASK-0038)', () => {
  it.each([
    [3, 1, 'ett minutt over tre'],
    [3, 2, 'to minutter over tre'],
    [3, 7, 'sju minutter over tre'],
    [3, 14, 'fjorten minutter over tre'],
    [3, 16, 'seksten minutter over tre'],
    [3, 19, 'nitten minutter over tre'],
    [3, 21, 'tjueen minutter over tre'],
    [3, 23, 'tjuetre minutter over tre'],
    [3, 29, 'tjueni minutter over tre'],
    [3, 31, 'tjueni minutter på fire'],
    [3, 38, 'tjueto minutter på fire'],
    [3, 39, 'tjueen minutter på fire'],
    [3, 44, 'seksten minutter på fire'],
    [3, 53, 'sju minutter på fire'],
    [3, 59, 'ett minutt på fire'],
    [12, 29, 'tjueni minutter over tolv'],
    [12, 31, 'tjueni minutter på ett'],
  ])('%i:%i is "%s"', (h, m, words) => {
    expect(timeInWords(at(h, m), 'nb')).toBe(words);
  });

  it('never uses "halv" off the five-minute marks, and always says "minutt"/"minutter"', () => {
    for (let m = 1; m < 60; m++) {
      if (m % 5 === 0) continue;
      const words = timeInWords(at(3, m), 'nb');
      expect(words, `3:${m}`).not.toContain('halv');
      expect(words, `3:${m}`).toMatch(/ minutt(er)? (over tre|på fire)$/);
    }
  });

  it('the five-minute marks keep the halv system without "minutter"', () => {
    for (let m = 5; m < 60; m += 5) {
      expect(timeInWords(at(3, m), 'nb'), `3:${m}`).not.toContain('minutt');
    }
  });

  it('12:xx and 0:xx use "tolv", and the hour after 12 is "ett"', () => {
    expect(timeInWords(at(12, 0), 'nb')).toBe('klokka tolv');
    expect(timeInWords(at(0, 0), 'nb')).toBe('klokka tolv');
    expect(timeInWords(at(0, 15), 'nb')).toBe('kvart over tolv');
    expect(timeInWords(at(12, 30), 'nb')).toBe('halv ett');
    expect(timeInWords(at(12, 45), 'nb')).toBe('kvart på ett');
    expect(timeInWords(at(1, 0), 'nb')).toBe('klokka ett');
    expect(timeInWords(at(11, 30), 'nb')).toBe('halv tolv');
  });
});

describe('timeInWords: every minute of a 12-hour clock', () => {
  for (const locale of ['en', 'nb'] as const) {
    it(`${locale}: all 720 are non-empty and unique`, () => {
      const all = Array.from({ length: MINUTES_PER_HALF_DAY }, (_, i) =>
        timeInWords(fromMinuteOfHalfDay(i), locale),
      );
      for (const words of all) expect(words.trim()).not.toBe('');
      expect(all.every((w) => !w.includes('undefined'))).toBe(true);
      expect(new Set(all).size).toBe(MINUTES_PER_HALF_DAY);
    });
  }
});
