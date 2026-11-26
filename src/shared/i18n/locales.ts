/**
 * Supported UI languages (ADR-0001 "i18n", docs/architecture.md section 5).
 * Shared by the client (i18next setup, language switcher) and the worker (`PATCH /api/me`
 * validation, ENH-0005). Pure functions only: no DOM, no i18next.
 */

export const LOCALES = ['en', 'nb'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** Name of the cookie that remembers the language before login. Readable by JS on purpose. */
export const LANG_COOKIE = 'lang';

/** One year. The cookie only holds `en` or `nb`, so a long lifetime is harmless. */
export const LANG_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Language names shown in the switcher. Each language is written in itself (autonym), so a
 * kid finds their language whatever language the page is in right now.
 */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  nb: 'Norsk (bokmål)',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/**
 * Maps a BCP 47 language tag to a supported locale, or `null` if we do not support it.
 * All Norwegian variants (`nb`, `no`, `nn`, with any region) map to `nb`.
 */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  if (primary === 'nb' || primary === 'no' || primary === 'nn') return 'nb';
  if (primary === 'en') return 'en';
  return null;
}

/** Like `matchLocale`, but anything unsupported becomes the default (`en`). */
export function toLocale(tag: string | null | undefined): Locale {
  return matchLocale(tag) ?? DEFAULT_LOCALE;
}

export interface LocaleSources {
  /** `users.language` of the signed-in user (ENH-0005). Wins over everything else. */
  user?: string | null;
  /** Value of the `lang` cookie. */
  cookie?: string | null;
  /** `navigator.languages` (or `[navigator.language]`), most preferred first. */
  browser?: readonly string[] | null;
}

/**
 * Picks the UI language: user setting, then `lang` cookie, then the browser languages,
 * then `en`. Invalid values at any level are skipped, never trusted.
 */
export function resolveLocale({ user, cookie, browser }: LocaleSources): Locale {
  if (isLocale(user)) return user;
  if (isLocale(cookie)) return cookie;
  for (const tag of browser ?? []) {
    const match = matchLocale(tag);
    if (match) return match;
  }
  return DEFAULT_LOCALE;
}

/** Reads the `lang` cookie from a `document.cookie` / `Cookie` header string. */
export function readLangCookie(cookieHeader: string | null | undefined): Locale | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== LANG_COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    if (isLocale(value)) return value;
  }
  return null;
}

/** Builds the `document.cookie` assignment that remembers `locale`. */
export function langCookie(locale: Locale, { secure }: { secure: boolean }): string {
  const attrs = [
    `${LANG_COOKIE}=${locale}`,
    'Path=/',
    `Max-Age=${LANG_COOKIE_MAX_AGE_SECONDS}`,
    'SameSite=Lax',
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}
