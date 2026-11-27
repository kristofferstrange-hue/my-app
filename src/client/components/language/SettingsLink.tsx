import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { SETTINGS_PATH } from '../../router';
import './language.css';

/**
 * The "Settings" link for signed-in pages (ENH-0005). Leads to `/settings`, where a kid picks
 * their language. Meant for the home page header (ENH-0004 / tech-lead place it).
 */
export function SettingsLink() {
  const { t } = useTranslation('settings');
  return (
    <Link to={SETTINGS_PATH} className="button button--secondary settings-link">
      {t('link')}
    </Link>
  );
}
