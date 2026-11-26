import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';
import { SetupPage } from './pages/SetupPage';
import { WelcomePage } from './pages/WelcomePage';
import { ADMIN_PATH, HOME_PATH, LOGIN_PATH, SETUP_PATH, navigate, usePath } from './router';
import { SessionProvider, useSession } from './session';

/** The SPA shell: session first, then the page for the current path. */
export function App() {
  return (
    <SessionProvider>
      <Routes />
    </SessionProvider>
  );
}

/** Paths a signed-out user may stay on; every other path goes to /login. */
const SIGNED_OUT_PATHS: readonly string[] = [LOGIN_PATH, SETUP_PATH];

/**
 * Signed out: /setup shows the setup-code page (TASK-0013); every other path shows the login
 * page, and the address becomes /login.
 * Signed in: /login and /setup go to the home page; every other path shows the home page for now.
 */
function Routes() {
  const { state } = useSession();
  const path = usePath();
  const { t } = useTranslation('auth');
  const isAdmin = state.status === 'signed-in' && state.user.role === 'admin';

  useEffect(() => {
    if (state.status === 'signed-out' && !SIGNED_OUT_PATHS.includes(path))
      navigate(LOGIN_PATH, { replace: true });
    if (state.status === 'signed-in' && SIGNED_OUT_PATHS.includes(path))
      navigate(HOME_PATH, { replace: true });
    // /admin is for admins only (ENH-0007); the API checks again.
    if (state.status === 'signed-in' && !isAdmin && path === ADMIN_PATH)
      navigate(HOME_PATH, { replace: true });
  }, [state.status, isAdmin, path]);

  if (state.status === 'loading') {
    return (
      <main className="loading" aria-busy="true">
        <p>{t('loading')}</p>
      </main>
    );
  }
  if (state.status === 'signed-out') return path === SETUP_PATH ? <SetupPage /> : <LoginPage />;
  if (path === ADMIN_PATH && isAdmin) return <AdminPage />;
  return <WelcomePage user={state.user} />;
}
