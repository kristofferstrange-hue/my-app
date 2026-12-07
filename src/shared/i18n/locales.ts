/**
 * Supported UI languages (ADR-0001 "i18n", docs/architecture.md section 5).
 * Shared by the client (i18next setup, language switcher) and the worker (`PATCH /api/me`
 * validation, ENH-0005). Pure functions only: no DOM, no i18next.
 */

export const LOCALES = ['en', 'nb', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * Languages the pickers OFFER (switcher on public pages, settings, the browser language match).
 * ENH-0036: French exists in the code (catalogs, `users.language = 'fr'`, the API accepts it),
 * but kids only see it once its games speak French too: ENH-0041 (Tell the time in French) adds
 * `'fr'` here, and TASK-0046 (wording check) must pass before that reaches production
 * (`release_with` on ENH-0036). The catalog test requires every app to have a complete catalog
 * for every offered language, so French cannot be offered while a game would fall back to
 * English.
 *
 * A language that exists but is not offered still works when it is set on purpose: the admin
 * can give a user that language, and a stored `users.language` or `lang` cookie is honoured.
 */
export const OFFERED_LOCALES: readonly Locale[] = ['en', 'nb'];

export const DEFAULT_LOCALE: Locale = 'en';

/**
 * Languages every learning app must ship a catalog for (`src/apps/<id>/i18n/<locale>.json`).
 * An app MAY ship more (French arrives per game: ENH-0041 for Tell the time). Until a game has
 * a language, i18next shows that game's English text in it, which is why a language is only
 * offered once every game has it (see `appCatalogLocales`).
 */
export const APP_BASE_LOCALES = ['en', 'nb'] as const satisfies readonly Locale[];
export type AppBaseLocale = (typeof APP_BASE_LOCALES)[number];

/** One catalog per language: the base languages are required, the others optional. */
export type AppCatalogs<C> = Record<AppBaseLocale, C> & Partial<Record<Locale, C>>;

/**
 * The languages an app's catalogs must be complete in: every OFFERED language plus any other
 * language the app ships. So offering French fails the catalog test while any game lacks it.
 */
export function appCatalogLocales(
  present: Partial<Record<Locale, unknown>>,
  offered: readonly Locale[] = OFFERED_LOCALES,
): Locale[] {
  return LOCALES.filter((l) => offered.includes(l) || present[l] !== undefined);
}

/** Name of the cookie that remembers the language before login. Readable by JS on purpose. */
export const LANG_COOKIE = 'lang';

/** One year. The cookie only holds a locale code, so a long lifetime is harmless. */
export const LANG_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/**
 * Language names shown in the switcher. Each language is written in itself (autonym), so a
 * kid finds their language whatever language the page is in right now.
 */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  nb: 'Norsk (bokmål)',
  fr: 'Français',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/**
 * The languages a picker shows: every offered language, plus `current` if it is not offered
 * (e.g. an admin gave this user French before it is released), so the active language always
 * has a checked option. Kept in `LOCALES` order.
 */
export function pickerLocales(
  current: Locale,
  offered: readonly Locale[] = OFFERED_LOCALES,
): Locale[] {
  return LOCALES.filter((l) => offered.includes(l) || l === current);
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
  if (primary === 'fr') return 'fr';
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
 * then `en`. Invalid values at any level are skipped, never trusted. The browser languages only
 * pick an OFFERED language (a French browser gets English until French is released); the user
 * setting and the cookie were set on purpose, so any supported language counts there.
 */
export function resolveLocale(
  { user, cookie, browser }: LocaleSources,
  offered: readonly Locale[] = OFFERED_LOCALES,
): Locale {
  if (isLocale(user)) return user;
  if (isLocale(cookie)) return cookie;
  for (const tag of browser ?? []) {
    const match = matchLocale(tag);
    if (match && offered.includes(match)) return match;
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
