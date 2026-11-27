import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { LanguagePicker } from '../components/language/LanguagePicker';
import '../components/language/language.css';
import { HOME_PATH } from '../router';

/**
 * `/settings` (ENH-0005), signed in only: the kid's own settings. Today that is the language,
 * which is stored on the account and used on every device they sign in on.
 */
export function SettingsPage() {
  const { t } = useTranslation('settings');
  return (
    <main className="settings">
      <h1>{t('title')}</h1>
      <LanguagePicker />
      <Link className="button button--secondary settings__back" to={HOME_PATH}>
        {t('back')}
      </Link>
    </main>
  );
}
