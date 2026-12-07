import { describe, expect, it } from 'vitest';
import {
  APP_BASE_LOCALES,
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_NAMES,
  OFFERED_LOCALES,
  PREVIEW_LOCALES,
  PREVIEW_LOCALES_ON,
  RELEASED_LOCALES,
  offeredLocales,
  appCatalogLocales,
  isLocale,
  pickerLocales,
  langCookie,
  matchLocale,
  readLangCookie,
  resolveLocale,
  toLocale,
} from './locales';
import { previewLocalesOn } from '../../../config/preview-locales';

describe('locales', () => {
  it('supports en, nb and fr, with en as the default; each named in itself', () => {
    expect(LOCALES).toEqual(['en', 'nb', 'fr']);
    expect(DEFAULT_LOCALE).toBe('en');
    expect(LOCALE_NAMES).toEqual({ en: 'English', nb: 'Norsk (bokmål)', fr: 'Français' });
  });

  it('isLocale accepts only supported codes', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('nb')).toBe(true);
    expect(isLocale('fr')).toBe(true);
    for (const bad of ['no', 'nn', 'EN', 'en-GB', 'fr-FR', 'FR', 'xx', '', null, undefined, 1]) {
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
    ['fr', 'fr'],
    ['fr-FR', 'fr'],
    ['fr-CA', 'fr'],
    ['FR_be', 'fr'],
  ])('matchLocale(%s) = %s', (tag, expected) => {
    expect(matchLocale(tag)).toBe(expected);
  });

  it.each(['de', 'sv-SE', 'da', 'it-IT', '', '  ', 'x'])(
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
      expect(resolveLocale({ browser: ['de-DE', 'fr'] }, ['en', 'nb'])).toBe('en');
      expect(resolveLocale({ browser: ['de-DE', 'it'] })).toBe('en');
    });

    it('a stored user setting or cookie of fr is honoured even while fr is not offered', () => {
      expect(resolveLocale({ user: 'fr', cookie: 'en', browser: ['en'] }, ['en', 'nb'])).toBe('fr');
      expect(resolveLocale({ cookie: 'fr', browser: ['nb'] }, ['en', 'nb'])).toBe('fr');
    });

    it('a French browser gets French only once fr is offered (ENH-0036 hidden until ENH-0041)', () => {
      expect(resolveLocale({ browser: ['fr-FR'] }, ['en', 'nb'])).toBe('en');
      expect(resolveLocale({ browser: ['fr-FR', 'nb'] }, ['en', 'nb'])).toBe('nb');
      expect(resolveLocale({ browser: ['fr-FR', 'nb'] }, ['en', 'nb', 'fr'])).toBe('fr');
      expect(resolveLocale({ browser: ['fr-CA'] }, ['en', 'nb', 'fr'])).toBe('fr');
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
      expect(readLangCookie('lang=fr')).toBe('fr');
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

  describe('offered languages (ENH-0041: French is a preview language until TASK-0046)', () => {
    it('en and nb are released everywhere; fr only where preview languages are on', () => {
      expect(RELEASED_LOCALES).toEqual(['en', 'nb']);
      expect(PREVIEW_LOCALES).toEqual(['fr']);
      expect(offeredLocales(false)).toEqual(['en', 'nb']);
      expect(offeredLocales(true)).toEqual(['en', 'nb', 'fr']);
    });

    it('OFFERED_LOCALES follows the build flag', () => {
      expect(OFFERED_LOCALES).toEqual(offeredLocales(PREVIEW_LOCALES_ON));
    });

    it('the build flag is on for local, CI and staging, off for production and anything else', () => {
      expect(previewLocalesOn({})).toBe(true);
      expect(previewLocalesOn({ CLOUDFLARE_ENV: '' })).toBe(true);
      expect(previewLocalesOn({ CLOUDFLARE_ENV: 'staging' })).toBe(true);
      expect(previewLocalesOn({ CLOUDFLARE_ENV: 'production' })).toBe(false);
      expect(previewLocalesOn({ CLOUDFLARE_ENV: 'prod' })).toBe(false);
      expect(previewLocalesOn({ CLOUDFLARE_ENV: 'Staging ' })).toBe(false);
    });

    it('pickers show the offered languages, plus the active one if it is hidden', () => {
      expect(pickerLocales('en', ['en', 'nb'])).toEqual(['en', 'nb']);
      expect(pickerLocales('nb', ['en', 'nb'])).toEqual(['en', 'nb']);
      expect(pickerLocales('fr', ['en', 'nb'])).toEqual(['en', 'nb', 'fr']);
      expect(pickerLocales('en', ['en', 'nb', 'fr'])).toEqual(['en', 'nb', 'fr']);
    });

    it('apps must be complete in every offered language and every language they ship', () => {
      expect(APP_BASE_LOCALES).toEqual(['en', 'nb']);
      expect(appCatalogLocales({ en: {}, nb: {} }, ['en', 'nb'])).toEqual(['en', 'nb']);
      expect(appCatalogLocales({ en: {}, nb: {}, fr: {} }, ['en', 'nb'])).toEqual([
        'en',
        'nb',
        'fr',
      ]);
      // Offering French makes it required for a game that does not ship it yet.
      expect(appCatalogLocales({ en: {}, nb: {} }, ['en', 'nb', 'fr'])).toEqual(['en', 'nb', 'fr']);
    });
  });
});
