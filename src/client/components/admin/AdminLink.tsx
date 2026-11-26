import { useTranslation } from 'react-i18next';
import type { MeUser } from '../../../shared/auth';
import { ADMIN_PATH } from '../../router';
import { AppLink } from './AppLink';
import './admin.css';

/** The "Admin" link on the home page (ENH-0007). Only admins see it; learners get nothing. */
export function AdminLink({ user }: { user: MeUser }) {
  const { t } = useTranslation('admin');
  if (user.role !== 'admin') return null;
  return (
    <AppLink to={ADMIN_PATH} className="button button--primary admin-link">
      {t('link')}
    </AppLink>
  );
}
