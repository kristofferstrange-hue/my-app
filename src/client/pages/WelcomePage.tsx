import { useTranslation } from 'react-i18next';
import type { MeUser } from '../../shared/auth';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { AdminLink } from '../components/admin/AdminLink';
import { useSession } from '../session';

/**
 * Signed-in home (ENH-0002): the welcome page, greeting the kid by name, with Sign out.
 * The list of learning apps replaces the body text in ENH-0004.
 */
export function WelcomePage({ user }: { user: MeUser }) {
  const { t } = useTranslation(['common', 'auth']);
  const { signOut } = useSession();

  return (
    <main className="hello">
      <LanguageSwitcher />
      <h1>{t('app.name')}</h1>
      <p className="hello__title">{t('hello.title', { name: user.username })}</p>
      <p>{t('hello.body')}</p>
      <AdminLink user={user} />
      <button type="button" className="button button--secondary" onClick={() => void signOut()}>
        {t('auth:signOut')}
      </button>
    </main>
  );
}
