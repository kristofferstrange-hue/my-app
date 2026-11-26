import { createInstance, type i18n as I18n } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { useCallback } from 'react';
import {
  DEFAULT_LOCALE,
  LOCALES,
  langCookie,
  readLangCookie,
  resolveLocale,
  toLocale,
  type Locale,
} from '../../shared/i18n/locales';
import { registerAppNamespaces, type AppCatalogSource } from './apps';
import { CORE_NAMESPACES, DEFAULT_NAMESPACE, coreResources } from './resources';

export { appNamespace, registerAppNamespaces, type AppCatalogSource } from './apps';
export { errorCodeFromBody, errorKey, type UiErrorCode } from './errors';

/**
 * i18n setup for the SPA (ADR-0001, docs/architecture.md section 5).
 *
 * - `createI18n` makes a ready-to-use instance synchronously (all catalogs are bundled), so the
 *   first render is already in the right language and never flashes English.
 * - `detectInitialLocale` is the pre-login order: `lang` cookie, browser languages, `en`.
 *   After login (ENH-0005) call `setLanguage(i18n, me.language)`: the user setting wins.
 * - `setLanguage` switches every mounted component at once, without a reload, and remembers
 *   the choice in the `lang` cookie. `<html lang>` follows via `bindDocumentLanguage`.
 */

export interface CreateI18nOptions {
  lng: Locale;
  /** Learning-app catalogs to register as `app.<id>` (from the app registry, TASK-0007). */
  apps?: readonly AppCatalogSource[];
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
  registerAppNamespaces(i18n, apps);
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

/** The active locale of an instance, always `en` or `nb`. */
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

/**
 * `{ language, setLanguage }` for components. ENH-0005 (settings) wraps `setLanguage` with
 * `PATCH /api/me` so the choice is also stored on the account.
 */
export function useLanguage(): {
  language: Locale;
  setLanguage: (locale: Locale) => Promise<void>;
} {
  const { i18n } = useTranslation();
  const change = useCallback((locale: Locale) => setLanguage(i18n, locale), [i18n]);
  return { language: currentLocale(i18n), setLanguage: change };
}
