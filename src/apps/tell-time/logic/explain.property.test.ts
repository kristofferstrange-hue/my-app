import { describe, expect, it } from 'vitest';
import { fromMinuteOfHalfDay, handAngles, MINUTES_PER_HALF_DAY, normalizeHour } from './clock';
import { explain, type ExplanationCategory } from './explain';
import { timeInWords } from './wording';

/**
 * Property checks for `explain` (tech-lead review of ENH-0013). Exhaustive over all 720 times in
 * en and nb: the rule the explanation names must be the rule the spoken words use, the count it
 * gives must be the number in the words, and what it says about the hands must match where
 * `handAngles` actually draws them.
 */

const LOCALES = ['en', 'nb'] as const;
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
  'femten',
  'seksten',
  'sytten',
  'atten',
  'nitten',
  'tjue',
  'tjueen',
  'tjueto',
  'tjuetre',
  'tjuefire',
  'tjuefem',
  'tjueseks',
  'tjuesju',
  'tjueåtte',
  'tjueni',
];

function enCount(word: string): number {
  if (word.startsWith('twenty-')) return 20 + EN_COUNT_WORDS.indexOf(word.slice(7));
  return EN_COUNT_WORDS.indexOf(word);
}

/** The rule and the minute count, read back from the words alone. */
function ruleFromWords(words: string, locale: 'en' | 'nb'): [ExplanationCategory, number] {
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

  it('the hands are described where the clock draws them (same in both languages)', () => {
    for (const time of ALL_TIMES) {
      const why = explain(time, 'en');
      expect(explain(time, 'nb').hour).toEqual(why.hour);
      expect(explain(time, 'nb').minute).toEqual(why.minute);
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
