import { useTranslation } from 'react-i18next';
import { LOCALES, LOCALE_NAMES } from '../../shared/i18n/locales';
import { useLanguage } from '../i18n';

/**
 * Language switcher for public pages (login, request account). One button per language, each
 * labelled in its own language. The active one is marked with `aria-pressed`.
 */
export function LanguageSwitcher() {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();

  return (
    <div className="language-switcher" role="group" aria-label={t('language.label')}>
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={locale === language}
          onClick={() => void setLanguage(locale)}
        >
          {LOCALE_NAMES[locale]}
        </button>
      ))}
    </div>
  );
}
