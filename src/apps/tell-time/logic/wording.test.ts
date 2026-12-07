import { describe, expect, it } from 'vitest';
import { fromMinuteOfHalfDay, MINUTES_PER_HALF_DAY } from './clock';
import { FR_RULES, frNumber, timeInWords, wordingFr, type FrRules } from './wording';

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

describe('timeInWords: nb off the five-minute marks (stakeholder final rule, TASK-0038)', () => {
  it.each([
    [3, 1, 'ett minutt over tre'],
    [3, 2, 'to minutter over tre'],
    [3, 7, 'sju minutter over tre'],
    [3, 14, 'fjorten minutter over tre'],
    [3, 16, 'fjorten minutter på halv fire'],
    [3, 23, 'sju minutter på halv fire'],
    [3, 29, 'ett minutt på halv fire'],
    [3, 31, 'ett minutt over halv fire'],
    [3, 38, 'åtte minutter over halv fire'],
    [3, 44, 'fjorten minutter over halv fire'],
    [3, 46, 'fjorten minutter på fire'],
    [3, 53, 'sju minutter på fire'],
    [3, 59, 'ett minutt på fire'],
    [12, 29, 'ett minutt på halv ett'],
    [12, 44, 'fjorten minutter over halv ett'],
  ])('%i:%i is "%s"', (h, m, words) => {
    expect(timeInWords(at(h, m), 'nb')).toBe(words);
  });

  it('always says "minutt"/"minutter" off the five-minute marks', () => {
    for (let m = 1; m < 60; m++) {
      if (m % 5 === 0) continue;
      expect(timeInWords(at(3, m), 'nb'), `3:${m}`).toMatch(/ minutt(er)? /);
    }
  });

  it('the five-minute marks keep the halv system without "minutter"', () => {
    for (let m = 5; m < 60; m += 5) {
      expect(timeInWords(at(3, m), 'nb'), `3:${m}`).not.toContain('minutt');
    }
  });
});

describe('timeInWords: fr (ENH-0041 draft rule, checked by TASK-0046)', () => {
  it('uses the draft choices', () => {
    expect(FR_RULES).toEqual({ twelve: 'douze heures', oddAfterHalf: 'moins', minuteWord: false });
  });

  it.each([
    [3, 0, 'trois heures'],
    [3, 1, 'trois heures une'],
    [3, 5, 'trois heures cinq'],
    [3, 10, 'trois heures dix'],
    [3, 15, 'trois heures et quart'],
    [3, 20, 'trois heures vingt'],
    [3, 21, 'trois heures vingt et une'],
    [3, 25, 'trois heures vingt-cinq'],
    [3, 29, 'trois heures vingt-neuf'],
    [3, 30, 'trois heures et demie'],
    [3, 31, 'quatre heures moins vingt-neuf'],
    [3, 35, 'quatre heures moins vingt-cinq'],
    [3, 37, 'quatre heures moins vingt-trois'],
    [3, 39, 'quatre heures moins vingt et une'],
    [3, 40, 'quatre heures moins vingt'],
    [3, 45, 'quatre heures moins le quart'],
    [3, 50, 'quatre heures moins dix'],
    [3, 55, 'quatre heures moins cinq'],
    [3, 59, 'quatre heures moins une'],
    [1, 0, 'une heure'],
    [1, 15, 'une heure et quart'],
    [1, 30, 'une heure et demie'],
    [12, 0, 'douze heures'],
    [0, 0, 'douze heures'],
    [12, 5, 'douze heures cinq'],
    [12, 30, 'douze heures et demie'],
    [12, 45, 'une heure moins le quart'],
    [12, 35, 'une heure moins vingt-cinq'],
    [11, 40, 'douze heures moins vingt'],
    [11, 45, 'douze heures moins le quart'],
    [2, 45, 'trois heures moins le quart'],
    [7, 17, 'sept heures dix-sept'],
  ])('%i:%i is "%s"', (h, m, words) => {
    expect(timeInWords(at(h, m), 'fr')).toBe(words);
  });

  it('counts 1..59 like French schoolbooks (feminine "une", "et une" only for 21, 31, 41, 51)', () => {
    expect([1, 11, 16, 17, 20, 21, 22, 30, 31, 37, 41, 44, 51, 59].map(frNumber)).toEqual([
      'une',
      'onze',
      'seize',
      'dix-sept',
      'vingt',
      'vingt et une',
      'vingt-deux',
      'trente',
      'trente et une',
      'trente-sept',
      'quarante et une',
      'quarante-quatre',
      'cinquante et une',
      'cinquante-neuf',
    ]);
  });

  it('"moins" starts after the half hour, never before (unlike nb "på halv")', () => {
    for (let m = 1; m < 30; m++) expect(timeInWords(at(3, m), 'fr')).toMatch(/^trois heures /);
    for (let m = 31; m < 60; m++)
      expect(timeInWords(at(3, m), 'fr')).toMatch(/^quatre heures moins /);
  });

  describe('the other TASK-0046 answers are one-line changes in FR_RULES', () => {
    const rules = (change: Partial<FrRules>): FrRules => ({ ...FR_RULES, ...change });

    it('twelve = midi: "midi", "midi et demi" (masculine), "midi moins le quart"', () => {
      const midi = rules({ twelve: 'midi' });
      expect(wordingFr(12, 0, midi)).toBe('midi');
      expect(wordingFr(12, 15, midi)).toBe('midi et quart');
      expect(wordingFr(12, 30, midi)).toBe('midi et demi');
      expect(wordingFr(11, 45, midi)).toBe('midi moins le quart');
      expect(wordingFr(11, 40, midi)).toBe('midi moins vingt');
      expect(wordingFr(12, 45, midi)).toBe('une heure moins le quart');
      expect(wordingFr(3, 30, midi)).toBe('trois heures et demie');
    });

    it('oddAfterHalf = past: 3:37 is "trois heures trente-sept", 3:40 stays "moins vingt"', () => {
      const past = rules({ oddAfterHalf: 'past' });
      expect(wordingFr(3, 37, past)).toBe('trois heures trente-sept');
      expect(wordingFr(3, 31, past)).toBe('trois heures trente et une');
      expect(wordingFr(3, 59, past)).toBe('trois heures cinquante-neuf');
      expect(wordingFr(3, 40, past)).toBe('quatre heures moins vingt');
      expect(wordingFr(3, 45, past)).toBe('quatre heures moins le quart');
    });

    it('minuteWord = true: "trois heures une minute", only off the five-minute marks', () => {
      const word = rules({ minuteWord: true });
      expect(wordingFr(3, 1, word)).toBe('trois heures une minute');
      expect(wordingFr(3, 7, word)).toBe('trois heures sept minutes');
      expect(wordingFr(3, 59, word)).toBe('quatre heures moins une minute');
      expect(wordingFr(3, 5, word)).toBe('trois heures cinq');
      expect(wordingFr(3, 15, word)).toBe('trois heures et quart');
    });

    it('every combination of choices names all 720 minutes uniquely', () => {
      for (const twelve of ['douze heures', 'midi'] as const) {
        for (const oddAfterHalf of ['moins', 'past'] as const) {
          for (const minuteWord of [false, true]) {
            const r = { twelve, oddAfterHalf, minuteWord };
            const all = Array.from({ length: MINUTES_PER_HALF_DAY }, (_, i) => {
              const t = fromMinuteOfHalfDay(i);
              return wordingFr(t.h, t.m, r);
            });
            expect(new Set(all).size, JSON.stringify(r)).toBe(MINUTES_PER_HALF_DAY);
            expect(all.some((w) => w.includes('undefined') || w.includes('  '))).toBe(false);
          }
        }
      }
    });
  });
});

describe('timeInWords: every minute of a 12-hour clock', () => {
  for (const locale of ['en', 'nb', 'fr'] as const) {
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
