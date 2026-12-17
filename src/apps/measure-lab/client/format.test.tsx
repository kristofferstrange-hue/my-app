import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../client/i18n';
import type { Locale } from '../../types';
import { LINE_KEYS } from '../logic/explain';
import { UNITS } from '../logic/units';
import { measureLab } from '../manifest';
import { amountName, amountText, formatHundredths, NBSP, pluralOf, type T } from './format';

const tFor = (locale: Locale): T => {
  const i18n = createI18n({ lng: locale, apps: [measureLab] });
  return i18n.getFixedT(locale, 'app.measure-lab' as never) as unknown as T;
};

describe('numbers and amounts per locale (ENH-0058)', () => {
  it('a decimal comma in nb and fr, a point in en', () => {
    expect(formatHundredths('en', 150)).toBe('1.5');
    expect(formatHundredths('nb', 150)).toBe('1,5');
    expect(formatHundredths('fr', 150)).toBe('1,5');
    expect(formatHundredths('nb', 25)).toBe('0,25');
    expect(formatHundredths('fr', 300)).toBe('3');
  });

  it('a no-break space between a number and its unit', () => {
    expect(amountText(tFor('nb'), 'nb', { base: 1500, unit: 'm' })).toBe(`1,5${NBSP}m`);
    expect(amountText(tFor('en'), 'en', { base: 8100, unit: 'hmin' })).toBe(
      `2${NBSP}h 15${NBSP}min`,
    );
    expect(amountText(tFor('fr'), 'fr', { base: 150, unit: 'mins' })).toBe(
      `2${NBSP}min 30${NBSP}s`,
    );
  });

  it('the accessible name has the full unit word with the right plural', () => {
    expect(amountName(tFor('en'), 'en', { base: 1500, unit: 'm' })).toBe('1.5 metres');
    expect(amountName(tFor('en'), 'en', { base: 1000, unit: 'm' })).toBe('1 metre');
    expect(amountName(tFor('nb'), 'nb', { base: 1500, unit: 'm' })).toBe('1,5 meter');
    // French: below 2 is singular.
    expect(amountName(tFor('fr'), 'fr', { base: 1500, unit: 'm' })).toBe('1,5 mètre');
    expect(amountName(tFor('fr'), 'fr', { base: 2500, unit: 'm' })).toBe('2,5 mètres');
    expect(amountName(tFor('nb'), 'nb', { base: 250, unit: 'dl' })).toBe('2,5 desiliter');
    expect(amountName(tFor('en'), 'en', { base: 8100, unit: 'hmin' })).toBe('2 hours 15 minutes');
    expect(amountName(tFor('nb'), 'nb', { base: 3660, unit: 'hmin' })).toBe('1 time 1 minutt');
    expect(amountName(tFor('fr'), 'fr', { base: 150, unit: 'mins' })).toBe('2 minutes 30 secondes');
  });

  it('every unit has a symbol and both word forms in every language; every line has text', () => {
    for (const locale of ['en', 'nb', 'fr'] as const) {
      const t = tFor(locale);
      for (const u of UNITS) {
        for (const form of ['one', 'other']) {
          const key = `unitName.${u}.${form}`;
          expect(t(key), `${locale} ${key}`).not.toBe(key);
        }
        if (u !== 'hmin' && u !== 'mins') expect(t(`unit.${u}`)).toBe(u);
      }
      for (const k of LINE_KEYS) {
        const forms = k === 'down' || k === 'up' ? [`${k}.one`, `${k}.other`] : [k];
        for (const key of forms) expect(t(`why.${key}`), `${locale} ${key}`).not.toBe(`why.${key}`);
      }
    }
  });

  it('plural forms: one / other only (French "many" is for millions)', () => {
    expect(pluralOf('en', 1)).toBe('one');
    expect(pluralOf('en', 1.5)).toBe('other');
    expect(pluralOf('fr', 1.5)).toBe('one');
    expect(pluralOf('fr', 1_000_000)).toBe('other');
    expect(pluralOf('nb', 0)).toBe('other');
  });
});
