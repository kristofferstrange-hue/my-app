import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { LanguagePicker } from '../components/language/LanguagePicker';
import '../components/language/language.css';
import { SoundToggles } from '../components/sound';
import { ReportButton } from '../components/report/ReportButton';
import { HOME_PATH } from '../router';

/**
 * `/settings` (ENH-0005), signed in only: the kid's own settings. The language is stored on
 * the account and used on every device they sign in on. Music and Sounds (ENH-0030) are the
 * same switches as at the top of the other pages, kept per kid on this device.
 */
export function SettingsPage() {
  const { t } = useTranslation('settings');
  return (
    <main className="settings">
      <h1>{t('title')}</h1>
      <LanguagePicker />
      <section className="sound-settings" aria-labelledby="sound-settings-title">
        <h2 id="sound-settings-title">{t('sound.title')}</h2>
        <SoundToggles />
      </section>
      <Link className="button button--secondary settings__back" to={HOME_PATH}>
        {t('back')}
      </Link>
      <ReportButton />
    </main>
  );
}
