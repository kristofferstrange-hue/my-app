import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../client/i18n';
import { explanationSentences } from '../client/Explanation';
import en from '../i18n/en.json';
import nb from '../i18n/nb.json';
import { tellTime } from '../manifest';
import { fromMinuteOfHalfDay, MINUTES_PER_HALF_DAY } from './clock';
import {
  COUNTED_CATEGORIES,
  EXPLANATION_CATEGORIES,
  explain,
  explanationCategory,
  minuteCount,
  type ExplanationCategory,
} from './explain';
import { timeInWords } from './wording';

const LOCALES = ['en', 'nb'] as const;
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function translator(locale: 'en' | 'nb') {
  const i18n = createI18n({ lng: locale, apps: [tellTime] });
  const t = i18n.getFixedT(locale, 'app.tell-time' as never);
  return t as unknown as (key: string, options?: Record<string, unknown>) => string;
}

describe('explanationCategory', () => {
  it('every minute 0-59 has a category, in both languages', () => {
    for (const locale of LOCALES) {
      for (const m of MINUTES) {
        expect(EXPLANATION_CATEGORIES).toContain(explanationCategory(m, locale));
      }
    }
  });

  it("en: o'clock, N past, quarter past, half past, N to, quarter to", () => {
    const en = (m: number) => explanationCategory(m, 'en');
    expect(en(0)).toBe('oclock');
    expect(MINUTES.filter((m) => en(m) === 'past')).toEqual(
      MINUTES.filter((m) => m >= 1 && m <= 29 && m !== 15),
    );
    expect(en(15)).toBe('quarterPast');
    expect(en(30)).toBe('half');
    expect(MINUTES.filter((m) => en(m) === 'to')).toEqual(
      MINUTES.filter((m) => m >= 31 && m !== 45),
    );
    expect(en(45)).toBe('quarterTo');
  });

  it('nb: halv system on the five-minute marks, other minutes from the whole hour', () => {
    const nbCat = (m: number) => explanationCategory(m, 'nb');
    const range = (cat: ExplanationCategory) => MINUTES.filter((m) => nbCat(m) === cat);
    const offFive = (m: number) => m % 5 !== 0;
    expect(range('oclock')).toEqual([0]);
    expect(range('past')).toEqual(
      MINUTES.filter((m) => m === 5 || m === 10 || (m < 30 && offFive(m))),
    );
    expect(range('quarterPast')).toEqual([15]);
    expect(range('toHalf')).toEqual([20, 25]);
    expect(range('half')).toEqual([30]);
    expect(range('pastHalf')).toEqual([35, 40]);
    expect(range('quarterTo')).toEqual([45]);
    expect(range('to')).toEqual(
      MINUTES.filter((m) => m === 50 || m === 55 || (m > 30 && offFive(m))),
    );
  });

  it('counts the minutes the rule talks about', () => {
    expect(minuteCount(7, 'past')).toBe(7);
    expect(minuteCount(25, 'toHalf')).toBe(5);
    expect(minuteCount(38, 'pastHalf')).toBe(8);
    expect(minuteCount(23, 'past')).toBe(23);
    expect(minuteCount(38, 'to')).toBe(22);
    expect(minuteCount(53, 'to')).toBe(7);
    expect(minuteCount(30, 'half')).toBe(0);
  });
});

describe('explain: where the hands point', () => {
  it("o'clock: the short hand on the hour, the long hand straight up", () => {
    expect(explain({ h: 3, m: 0 }, 'en')).toEqual({
      category: 'oclock',
      count: 0,
      hour: { position: 'on', hour: 3, next: 4 },
      minute: { position: 'top', number: 12, from: 12, to: 1 },
    });
  });

  it('3:25 and 3:30 and 3:40', () => {
    expect(explain({ h: 3, m: 25 }, 'nb')).toMatchObject({
      category: 'toHalf',
      count: 5,
      hour: { position: 'nearStart', hour: 3, next: 4 },
      minute: { position: 'on', number: 5 },
    });
    expect(explain({ h: 3, m: 30 }, 'nb').hour.position).toBe('middle');
    expect(explain({ h: 3, m: 40 }, 'en')).toMatchObject({
      category: 'to',
      count: 20,
      hour: { position: 'nearEnd' },
      minute: { position: 'on', number: 8 },
    });
  });

  it('between two numbers, and 12 goes round to 1', () => {
    expect(explain({ h: 12, m: 57 }, 'en')).toMatchObject({
      hour: { hour: 12, next: 1 },
      minute: { position: 'between', from: 11, to: 12 },
    });
    expect(explain({ h: 12, m: 2 }, 'en').minute).toMatchObject({ from: 12, to: 1 });
  });
});

describe('explanation text', () => {
  const catalogs = { en, nb } as const;

  it('every category has en and nb text (with one/other forms where it counts)', () => {
    for (const locale of LOCALES) {
      const rule = catalogs[locale].why.rule as Record<string, string>;
      for (const cat of EXPLANATION_CATEGORIES) {
        const keys = COUNTED_CATEGORIES.has(cat) ? [`${cat}_one`, `${cat}_other`] : [cat];
        for (const key of keys) expect(rule[key]?.trim(), `${locale} ${key}`).toBeTruthy();
      }
    }
  });

  it('nb example for 3:25 (from the acceptance criteria)', () => {
    expect(explanationSentences({ h: 3, m: 25 }, 'nb', translator('nb')).rule).toBe(
      'Den lange viseren er 5 minutter før halv. Vi sier fem på halv fire.',
    );
  });

  it('reads well for a few typical times', () => {
    const tEn = translator('en');
    const tNb = translator('nb');
    expect(explanationSentences({ h: 3, m: 30 }, 'en', tEn)).toEqual({
      category: 'half',
      hour: 'The short hand shows the hour. It is halfway between 3 and 4.',
      minute: 'The long hand shows the minutes. It points at 6.',
      rule: 'The long hand on 6 means half an hour has gone. We say half past three.',
    });
    expect(explanationSentences({ h: 3, m: 30 }, 'nb', tNb).rule).toBe(
      'Den lange viseren på 6 betyr at vi er halvveis til neste time. Derfor sier vi halv fire.',
    );
    expect(explanationSentences({ h: 3, m: 1 }, 'en', tEn).rule).toBe(
      'The long hand has gone 1 minute past the 12. We say one minute past three.',
    );
    expect(explanationSentences({ h: 3, m: 53 }, 'nb', tNb)).toMatchObject({
      hour: 'Den korte viseren viser timen. Den er mellom 3 og 4, nærmest 4.',
      minute: 'Den lange viseren viser minuttene. Den er mellom 10 og 11.',
      rule: 'Den lange viseren har 7 minutter igjen til 12. Vi sier sju minutter på fire.',
    });
    expect(explanationSentences({ h: 3, m: 16 }, 'nb', tNb).rule).toBe(
      'Den lange viseren har gått 16 minutter forbi 12. Vi sier seksten minutter over tre.',
    );
    expect(explanationSentences({ h: 3, m: 59 }, 'nb', tNb).rule).toBe(
      'Den lange viseren har 1 minutt igjen til 12. Vi sier ett minutt på fire.',
    );
  });

  it('all 720 times in both languages: full sentences with the right time in words', () => {
    for (const locale of LOCALES) {
      const t = translator(locale);
      for (let i = 0; i < MINUTES_PER_HALF_DAY; i++) {
        const time = fromMinuteOfHalfDay(i);
        const text = explanationSentences(time, locale, t);
        for (const sentence of [text.hour, text.minute, text.rule]) {
          expect(sentence).not.toMatch(/\{\{|\}\}|why\.|undefined|NaN/);
          expect(sentence).toMatch(/\.$/);
        }
        expect(text.rule).toContain(timeInWords(time, locale));
      }
    }
  });
});
