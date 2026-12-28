import { createInstance, type i18n as I18n } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { createContext, useCallback, useContext } from 'react';
import {
  DEFAULT_LOCALE,
  LOCALES,
  langCookie,
  readLangCookie,
  resolveLocale,
  toLocale,
  type Locale,
} from '../../shared/i18n/locales';
import { registerAppCards, type AppCardSource } from './apps';
import type { UiErrorCode } from './errors';
import { CORE_NAMESPACES, DEFAULT_NAMESPACE, coreResources } from './resources';

export {
  appNamespace,
  registerAppNamespaces,
  type AppCardSource,
  type AppCatalogSource,
} from './apps';
export { errorCodeFromBody, errorKey, type UiErrorCode } from './errors';

/**
 * i18n setup for the SPA (ADR-0001, docs/architecture.md section 5).
 *
 * - `createI18n` makes a ready-to-use instance synchronously (core catalogs and game cards are
 *   bundled), so the first render is already in the right language and never flashes English.
 *   A game's own texts are added by `AppHost` before the game renders (ADR-0007).
 * - `detectInitialLocale` is the pre-login order: `lang` cookie, browser languages, `en`.
 *   After sign-in and on every reload, `SessionProvider` calls `setLanguage(i18n, user.language)`:
 *   the user setting wins (ENH-0005).
 * - `setLanguage` switches every mounted component at once, without a reload, and remembers
 *   the choice in the `lang` cookie. `<html lang>` follows via `bindDocumentLanguage`.
 */

export interface CreateI18nOptions {
  lng: Locale;
  /** Learning apps whose card texts to register as `app.<id>` (from the app registry). */
  apps?: readonly AppCardSource[];
}

export function createI18n({ lng, apps = [] }: CreateI18nOptions): I18n {
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({
    resources: coreResources,
    lng,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...LOCALES],
    nonExplicitSupportedLngs: false,
    ns: CORE_NAMESPACES,
    defaultNS: DEFAULT_NAMESPACE,
    initAsync: false,
    returnEmptyString: false,
    // React already escapes text it renders.
    interpolation: { escapeValue: false },
  });
  registerAppCards(i18n, apps);
  return i18n;
}

/** Language to start with before anyone has signed in. */
export function detectInitialLocale(
  doc: Pick<Document, 'cookie'> = document,
  nav: Pick<Navigator, 'language' | 'languages'> = navigator,
): Locale {
  const browser = nav.languages?.length ? nav.languages : [nav.language];
  return resolveLocale({ cookie: readLangCookie(doc.cookie), browser });
}

/** The active locale of an instance, always one of `LOCALES`. */
export function currentLocale(i18n: I18n): Locale {
  return toLocale(i18n.resolvedLanguage ?? i18n.language);
}

/** Keeps `<html lang>` equal to the active language. Returns an unsubscribe function. */
export function bindDocumentLanguage(i18n: I18n, doc: Document = document): () => void {
  const apply = () => {
    doc.documentElement.lang = currentLocale(i18n);
  };
  apply();
  i18n.on('languageChanged', apply);
  return () => i18n.off('languageChanged', apply);
}

export interface SetLanguageOptions {
  /** Store the choice in the `lang` cookie (default true). */
  remember?: boolean;
  doc?: Document;
}

export async function setLanguage(
  i18n: I18n,
  locale: Locale,
  { remember = true, doc = document }: SetLanguageOptions = {},
): Promise<void> {
  await i18n.changeLanguage(locale);
  if (remember) {
    const secure = doc.location?.protocol === 'https:';
    doc.cookie = langCookie(locale, { secure });
  }
}

/** What a language change did: switched (and saved, when signed in) or failed to save. */
export type LanguageChangeResult = { ok: true } | { ok: false; code: UiErrorCode };

/**
 * Stores a language choice beyond this browser. `SessionProvider` provides one that calls
 * `PATCH /api/me` while someone is signed in (ENH-0005). Without a provider nothing is stored.
 */
export type LanguageSaver = (locale: Locale) => Promise<LanguageChangeResult>;

export const LanguageSaverContext = createContext<LanguageSaver | null>(null);

/**
 * `{ language, setLanguage }` for components. `setLanguage` switches the UI at once (every
 * mounted component, including a game in progress), remembers the choice in the `lang` cookie,
 * and then saves it on the account through `LanguageSaverContext` if there is one. The UI stays
 * switched if saving fails; the result says so.
 */
export function useLanguage(): {
  language: Locale;
  setLanguage: (locale: Locale) => Promise<LanguageChangeResult>;
} {
  const { i18n } = useTranslation();
  const save = useContext(LanguageSaverContext);
  const change = useCallback(
    async (locale: Locale): Promise<LanguageChangeResult> => {
      await setLanguage(i18n, locale);
      return save ? save(locale) : { ok: true };
    },
    [i18n, save],
  );
  return { language: currentLocale(i18n), setLanguage: change };
}
