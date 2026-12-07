import { describe, expect, it } from 'vitest';
import { fromMinuteOfHalfDay, handAngles, MINUTES_PER_HALF_DAY, normalizeHour } from './clock';
import { explain, explanationCategory, minuteCount, type ExplanationCategory } from './explain';
import { FR_RULES, timeInWords, wordingFr, type FrRules } from './wording';

/**
 * Property checks for `explain` (tech-lead review of ENH-0013). Exhaustive over all 720 times in
 * en, nb and fr (ENH-0041): the rule the explanation names must be the rule the spoken words use, the count it
 * gives must be the number in the words, and what it says about the hands must match where
 * `handAngles` actually draws them.
 */

const LOCALES = ['en', 'nb', 'fr'] as const;
const ALL_TIMES = Array.from({ length: MINUTES_PER_HALF_DAY }, (_, i) => fromMinuteOfHalfDay(i));

const EN_COUNT_WORDS = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];
const NB_COUNT_WORDS = [
  '',
  'ett',
  'to',
  'tre',
  'fire',
  'fem',
  'seks',
  'sju',
  'åtte',
  'ni',
  'ti',
  'elleve',
  'tolv',
  'tretten',
  'fjorten',
];

function enCount(word: string): number {
  if (word.startsWith('twenty-')) return 20 + EN_COUNT_WORDS.indexOf(word.slice(7));
  return EN_COUNT_WORDS.indexOf(word);
}

/** French counts 1..59 spelled out independently of `frNumber`, for reading words back. */
const FR_SMALL =
  'une deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(
    ' ',
  );
function frCount(word: string): number {
  const small = FR_SMALL.indexOf(word);
  if (small >= 0) return small + 1;
  const tens = { vingt: 20, trente: 30, quarante: 40, cinquante: 50 } as const;
  const m = /^(vingt|trente|quarante|cinquante)(?:( et une)|-(.+))?$/.exec(word);
  if (!m) return NaN;
  const base = tens[m[1] as keyof typeof tens];
  if (m[2]) return base + 1;
  if (!m[3]) return base;
  const unit = FR_SMALL.indexOf(m[3]) + 1; // "-deux" .. "-neuf" only
  return unit >= 2 && unit <= 9 ? base + unit : NaN;
}

const FR_HOUR = '(?:une heure|[a-z-]+ heures|midi)';

function ruleFromFrWords(words: string): [ExplanationCategory, number] {
  if (new RegExp(`^${FR_HOUR}$`).test(words)) return ['oclock', 0];
  if (new RegExp(`^${FR_HOUR} et quart$`).test(words)) return ['quarterPast', 0];
  if (new RegExp(`^${FR_HOUR} et demie?$`).test(words)) return ['half', 0];
  if (new RegExp(`^${FR_HOUR} moins le quart$`).test(words)) return ['quarterTo', 0];
  const to = new RegExp(`^${FR_HOUR} moins (.+?)(?: minutes?)?$`).exec(words);
  if (to) return ['to', frCount(to[1]!)];
  const past = new RegExp(`^${FR_HOUR} (.+?)(?: minutes?)?$`).exec(words);
  if (past) return ['past', frCount(past[1]!)];
  throw new Error(`unparsed fr: ${words}`);
}

/** The rule and the minute count, read back from the words alone. */
function ruleFromWords(words: string, locale: 'en' | 'nb' | 'fr'): [ExplanationCategory, number] {
  if (locale === 'fr') return ruleFromFrWords(words);
  if (locale === 'en') {
    if (words.endsWith("o'clock")) return ['oclock', 0];
    if (words.startsWith('quarter past ')) return ['quarterPast', 0];
    if (words.startsWith('half past ')) return ['half', 0];
    if (words.startsWith('quarter to ')) return ['quarterTo', 0];
    const m = /^([a-z-]+)(?: minutes?)? (past|to) [a-z]+$/.exec(words);
    if (!m) throw new Error(`unparsed en: ${words}`);
    return [m[2] === 'past' ? 'past' : 'to', enCount(m[1]!)];
  }
  if (words.startsWith('klokka ')) return ['oclock', 0];
  if (words.startsWith('kvart over ')) return ['quarterPast', 0];
  if (words.startsWith('kvart på ')) return ['quarterTo', 0];
  if (/^halv [a-zå]+$/.test(words)) return ['half', 0];
  const m = /^([a-zå]+)(?: minutt| minutter)? (over halv|på halv|over|på) [a-zå]+$/.exec(words);
  if (!m) throw new Error(`unparsed nb: ${words}`);
  const kind = { 'over halv': 'pastHalf', 'på halv': 'toHalf', over: 'past', på: 'to' } as const;
  return [kind[m[2] as keyof typeof kind], NB_COUNT_WORDS.indexOf(m[1]!)];
}

/** Smallest angle between two directions, in degrees. */
const gap = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
};

describe('explain: properties over all 720 times', () => {
  for (const locale of LOCALES) {
    it(`${locale}: the rule and count match the spoken words`, () => {
      for (const time of ALL_TIMES) {
        const why = explain(time, locale);
        const words = timeInWords(time, locale);
        expect([why.category, why.count], `${locale} ${time.h}:${time.m} "${words}"`).toEqual(
          ruleFromWords(words, locale),
        );
      }
    });
  }

  it('fr: every combination of the TASK-0046 choices keeps the rule and count matching', () => {
    for (const twelve of ['douze heures', 'midi'] as const) {
      for (const oddAfterHalf of ['moins', 'past'] as const) {
        for (const minuteWord of [false, true]) {
          const rules: FrRules = { twelve, oddAfterHalf, minuteWord };
          for (const { h, m } of ALL_TIMES) {
            const words = wordingFr(h, m, rules);
            const category = explanationCategory(m, 'fr', rules);
            expect(
              [category, minuteCount(m, category)],
              `${JSON.stringify(rules)} ${words}`,
            ).toEqual(ruleFromFrWords(words));
          }
        }
      }
    }
    expect(FR_RULES.oddAfterHalf).toBe('moins');
  });

  it('the hands are described where the clock draws them (same in every language)', () => {
    for (const time of ALL_TIMES) {
      const why = explain(time, 'en');
      for (const other of ['nb', 'fr'] as const) {
        expect(explain(time, other).hour).toEqual(why.hour);
        expect(explain(time, other).minute).toEqual(why.minute);
      }
      const angles = handAngles(time);
      const label = `${time.h}:${time.m}`;

      // Short hand: on, nearer this hour, halfway, or nearer the next one.
      expect(why.hour.hour, label).toBe(normalizeHour(time.h));
      expect(why.hour.next, label).toBe(normalizeHour(time.h + 1));
      const toHour = gap(angles.hour, why.hour.hour * 30);
      const toNext = gap(angles.hour, why.hour.next * 30);
      if (why.hour.position === 'on') expect(toHour, label).toBe(0);
      if (why.hour.position === 'nearStart') expect(toHour, label).toBeLessThan(toNext);
      if (why.hour.position === 'middle') expect(toHour, label).toBe(toNext);
      if (why.hour.position === 'nearEnd') expect(toNext, label).toBeLessThan(toHour);
      if (why.hour.position !== 'on') expect(toHour + toNext, label).toBe(30);

      // Long hand: straight up, on a number, or between two neighbouring numbers.
      const markAngle = (n: number) => (n % 12) * 30;
      if (why.minute.position === 'top') expect(angles.minute % 360, label).toBe(0);
      if (why.minute.position === 'on') {
        expect(gap(angles.minute, markAngle(why.minute.number)), label).toBe(0);
        expect(why.minute.number, label).not.toBe(12);
      }
      if (why.minute.position === 'between') {
        expect(why.minute.to, label).toBe(normalizeHour(why.minute.from + 1));
        const a = gap(angles.minute, markAngle(why.minute.from));
        const b = gap(angles.minute, markAngle(why.minute.to));
        expect(a > 0 && b > 0 && a + b === 30, label).toBe(true);
      }
    }
  });

  it('3:16 draws the hour hand at 98 degrees and the minute hand on tick 16 (ENH-0031 AC)', () => {
    expect(handAngles({ h: 3, m: 16 })).toEqual({ hour: 98, minute: 96 });
  });
});
