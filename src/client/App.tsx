import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { LoginPage } from './pages/LoginPage';
import { WelcomePage } from './pages/WelcomePage';
import { HOME_PATH, LOGIN_PATH, navigate, usePath } from './router';
import { SessionProvider, useSession } from './session';

/** The SPA shell: session first, then the page for the current path. */
export function App() {
  return (
    <SessionProvider>
      <Routes />
    </SessionProvider>
  );
}

/**
 * Signed out: every path shows the login page, and the address becomes /login.
 * Signed in: /login goes to the home page; every other path shows the home page for now.
 */
function Routes() {
  const { state } = useSession();
  const path = usePath();
  const { t } = useTranslation('auth');

  useEffect(() => {
    if (state.status === 'signed-out' && path !== LOGIN_PATH)
      navigate(LOGIN_PATH, { replace: true });
    if (state.status === 'signed-in' && path === LOGIN_PATH) navigate(HOME_PATH, { replace: true });
  }, [state.status, path]);

  if (state.status === 'loading') {
    return (
      <main className="loading" aria-busy="true">
        <p>{t('loading')}</p>
      </main>
    );
  }
  if (state.status === 'signed-out') return <LoginPage />;
  return <WelcomePage user={state.user} />;
}
