import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_NAMES,
  isLocale,
  langCookie,
  matchLocale,
  readLangCookie,
  resolveLocale,
  toLocale,
} from './locales';

describe('locales', () => {
  it('supports exactly en and nb, with en as the default', () => {
    expect(LOCALES).toEqual(['en', 'nb']);
    expect(DEFAULT_LOCALE).toBe('en');
    expect(Object.keys(LOCALE_NAMES).sort()).toEqual(['en', 'nb']);
  });

  it('isLocale accepts only supported codes', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('nb')).toBe(true);
    for (const bad of ['no', 'nn', 'EN', 'en-GB', '', null, undefined, 1]) {
      expect(isLocale(bad)).toBe(false);
    }
  });

  it.each([
    ['nb', 'nb'],
    ['nb-NO', 'nb'],
    ['no', 'nb'],
    ['no-NO', 'nb'],
    ['nn', 'nb'],
    ['nn-NO', 'nb'],
    ['NB_no', 'nb'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['en-GB', 'en'],
  ])('matchLocale(%s) = %s', (tag, expected) => {
    expect(matchLocale(tag)).toBe(expected);
  });

  it.each(['de', 'sv-SE', 'da', 'fr-FR', '', '  ', 'x'])(
    'matchLocale(%j) is null and toLocale falls back to en',
    (tag) => {
      expect(matchLocale(tag)).toBeNull();
      expect(toLocale(tag)).toBe('en');
    },
  );

  describe('resolveLocale order: user, then cookie, then browser, then en', () => {
    it('user setting wins over cookie and browser', () => {
      expect(resolveLocale({ user: 'nb', cookie: 'en', browser: ['en-US'] })).toBe('nb');
      expect(resolveLocale({ user: 'en', cookie: 'nb', browser: ['nb-NO'] })).toBe('en');
    });

    it('cookie wins over browser', () => {
      expect(resolveLocale({ cookie: 'nb', browser: ['en-US'] })).toBe('nb');
      expect(resolveLocale({ cookie: 'en', browser: ['nb-NO'] })).toBe('en');
    });

    it('browser is used when there is no user setting or cookie', () => {
      expect(resolveLocale({ browser: ['nb-NO'] })).toBe('nb');
      expect(resolveLocale({ browser: ['nn'] })).toBe('nb');
      expect(resolveLocale({ browser: ['en-US'] })).toBe('en');
    });

    it('takes the first supported browser language', () => {
      expect(resolveLocale({ browser: ['de-DE', 'no', 'en'] })).toBe('nb');
    });

    it('falls back to en', () => {
      expect(resolveLocale({})).toBe('en');
      expect(resolveLocale({ browser: ['de-DE', 'fr'] })).toBe('en');
    });

    it('skips invalid user and cookie values instead of trusting them', () => {
      expect(resolveLocale({ user: 'de', cookie: 'xx', browser: ['nb-NO'] })).toBe('nb');
      expect(resolveLocale({ user: null, cookie: 'no', browser: [] })).toBe('en');
    });
  });

  describe('lang cookie', () => {
    it('reads the lang cookie among others', () => {
      expect(readLangCookie('a=1; lang=nb; b=2')).toBe('nb');
      expect(readLangCookie('lang=en')).toBe('en');
    });

    it('ignores missing, unknown or look-alike cookies', () => {
      expect(readLangCookie('')).toBeNull();
      expect(readLangCookie(null)).toBeNull();
      expect(readLangCookie('lang=de')).toBeNull();
      expect(readLangCookie('xlang=nb; language=nb')).toBeNull();
    });

    it('builds a site-wide, long-lived cookie, Secure only on https', () => {
      expect(langCookie('nb', { secure: false })).toBe(
        'lang=nb; Path=/; Max-Age=31536000; SameSite=Lax',
      );
      expect(langCookie('en', { secure: true })).toBe(
        'lang=en; Path=/; Max-Age=31536000; SameSite=Lax; Secure',
      );
    });
  });
});
