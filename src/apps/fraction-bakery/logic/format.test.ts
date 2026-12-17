import { describe, expect, it } from 'vitest';
import { formatDecimal, formatPercent, percentBlank } from './format';

const NBSP = '\u00a0';

describe('percent and decimal for the screen (ENH-0049)', () => {
  it('en: 75% and 0.75', () => {
    expect(formatPercent(75, 'en')).toBe('75%');
    expect(formatDecimal(75, 'en')).toBe('0.75');
    expect(formatDecimal(40, 'en')).toBe('0.4');
    expect(formatDecimal(7, 'en')).toBe('0.07');
    expect(percentBlank('en')).toBe('?%');
  });

  it('nb and fr: a comma, and a no-break space before % (never wraps alone)', () => {
    for (const locale of ['nb', 'fr']) {
      expect(formatPercent(75, locale)).toMatch(/^75[\u00a0\u202f]%$/);
      expect(formatDecimal(75, locale)).toBe('0,75');
      expect(formatDecimal(40, locale)).toBe('0,4');
      expect(formatDecimal(1, locale)).toBe('0,01');
      expect(percentBlank(locale)).toMatch(/^\?[\u00a0\u202f]%$/);
    }
    expect(formatPercent(7, 'nb')).toBe(`7${NBSP}%`);
  });
});
