import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import type { AdminUser, AdminUsersResponse } from '../../shared/admin';
import { api } from '../api';
import { ErrorMessage } from '../components/ErrorMessage';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { NewUserForm } from '../components/admin/NewUserForm';
import { UserList } from '../components/admin/UserList';
import '../components/admin/admin.css';
import type { UiErrorCode } from '../i18n';
import { HOME_PATH } from '../router';
import { useSession } from '../session';

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; users: AdminUser[] }
  | { status: 'error'; code: UiErrorCode };

const byUsername = (a: AdminUser, b: AdminUser) =>
  a.username < b.username ? -1 : a.username > b.username ? 1 : 0;

/**
 * `/admin` (ENH-0007): the grown-up's console. Lists every user (`GET /api/admin/users`) and
 * has the "New user" form. App.tsx only shows this page to admins; the API checks again
 * (`401` signed out, `403` learners). A `401` here means the session ended: sign out locally,
 * which sends the browser to the login page. A `403` sends it to the home page.
 */
export function AdminPage() {
  const { t } = useTranslation(['admin', 'common']);
  const { signOut } = useSession();
  const navigate = useNavigate();
  const [list, setList] = useState<ListState>({ status: 'loading' });

  const onSignedOut = useCallback(() => void signOut(), [signOut]);

  useEffect(() => {
    let cancelled = false;
    void api<AdminUsersResponse>('/api/admin/users').then((res) => {
      if (cancelled) return;
      if (res.ok) return setList({ status: 'ready', users: [...res.data.users].sort(byUsername) });
      if (res.code === 'AUTH_REQUIRED') return onSignedOut();
      if (res.code === 'FORBIDDEN') return navigate(HOME_PATH, { replace: true });
      setList({ status: 'error', code: res.code });
    });
    return () => {
      cancelled = true;
    };
  }, [onSignedOut, navigate]);

  const onCreated = useCallback((user: AdminUser) => {
    setList((prev) =>
      prev.status === 'ready'
        ? { status: 'ready', users: [...prev.users, user].sort(byUsername) }
        : prev,
    );
  }, []);

  return (
    <main className="admin">
      <LanguageSwitcher />
      <h1>{t('admin:title')}</h1>
      <p className="admin__intro">{t('admin:intro')}</p>
      <Link to={HOME_PATH} className="button button--secondary admin__back">
        {t('admin:back')}
      </Link>

      <div className="admin__columns">
        <section className="admin__section" aria-labelledby="admin-new-user">
          <h2 id="admin-new-user">{t('admin:form.title')}</h2>
          <NewUserForm onCreated={onCreated} onSignedOut={onSignedOut} />
        </section>

        <section
          className="admin__section"
          aria-labelledby="admin-users"
          aria-busy={list.status === 'loading'}
        >
          <h2 id="admin-users">{t('admin:users.title')}</h2>
          {list.status === 'loading' ? (
            <p>{t('admin:users.loading')}</p>
          ) : list.status === 'error' ? (
            <ErrorMessage code={list.code} />
          ) : (
            <UserList users={list.users} />
          )}
        </section>
      </div>
    </main>
  );
}
