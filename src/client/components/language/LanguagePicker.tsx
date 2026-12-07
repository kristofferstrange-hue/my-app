import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LOCALE_NAMES, pickerLocales, type Locale } from '../../../shared/i18n/locales';
import { useLanguage } from '../../i18n';
import './language.css';

type SaveState = 'idle' | 'saved' | 'failed';

/**
 * "Language" setting for signed-in pages (ENH-0005): one radio button per language, each
 * written in its own language. Choosing one switches the whole UI at once (no reload), and
 * `useLanguage()` stores it on the account (`PATCH /api/me`) through the session, so the next
 * sign-in on any device uses it. A short message says whether it was saved.
 *
 * Signed out (no session to save to) it only switches the UI and the `lang` cookie; use the
 * `LanguageSwitcher` buttons on public pages instead.
 */
export function LanguagePicker() {
  const { t } = useTranslation('settings');
  const { language, setLanguage } = useLanguage();
  const [saveState, setSaveState] = useState<SaveState>('idle');
  // Only the answer to the latest choice may change the message.
  const latest = useRef(0);
  const name = useId();
  const hintId = `${name}-hint`;

  async function choose(locale: Locale) {
    const request = ++latest.current;
    setSaveState('idle');
    const result = await setLanguage(locale);
    if (request === latest.current) setSaveState(result.ok ? 'saved' : 'failed');
  }

  return (
    <fieldset className="language-picker" aria-describedby={hintId}>
      <legend>{t('language.label')}</legend>
      <p id={hintId} className="language-picker__hint">
        {t('language.hint')}
      </p>
      <div className="language-picker__options">
        {pickerLocales(language).map((locale) => (
          <label key={locale} lang={locale} className="language-picker__option">
            <input
              type="radio"
              name={name}
              value={locale}
              checked={locale === language}
              onChange={() => void choose(locale)}
            />
            {LOCALE_NAMES[locale]}
          </label>
        ))}
      </div>
      {/* Always rendered, so screen readers announce the message when it appears. */}
      <p className="language-picker__status" role="status">
        {saveState === 'saved' ? t('language.saved') : ''}
      </p>
      {saveState === 'failed' ? (
        <p className="error-message" role="alert">
          {t('language.notSaved')}
        </p>
      ) : null}
    </fieldset>
  );
}
