import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AdminPage } from './pages/AdminPage';
import { AppHost } from './pages/AppHost';
import { LoginPage } from './pages/LoginPage';
import { SettingsPage } from './pages/SettingsPage';
import { SetupPage } from './pages/SetupPage';
import { HomePage } from './pages/HomePage';
import { ADMIN_PATH, APP_PATH, HOME_PATH, LOGIN_PATH, SETTINGS_PATH, SETUP_PATH } from './router';
import { SessionProvider, useSession } from './session';

/** The SPA shell: router, then the session, then the routes for the session state. */
export function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <AppRoutes />
      </SessionProvider>
    </BrowserRouter>
  );
}

/**
 * Signed out: /login and /setup (TASK-0013); every other path goes to /login.
 * Signed in: /login and /setup go to the home page; /apps/:appId runs a learning app
 * (TASK-0007); /admin is the admin console (ENH-0007), and a learner there goes to the home
 * page (the API checks again); every other path shows the home page for now.
 * /settings (ENH-0005) is the signed-in user's own settings (language).
 */
function AppRoutes() {
  const { state } = useSession();
  const { t } = useTranslation('auth');

  if (state.status === 'loading') {
    return (
      <main className="loading" aria-busy="true">
        <p>{t('loading')}</p>
      </main>
    );
  }

  if (state.status === 'signed-out') {
    return (
      <Routes>
        <Route path={LOGIN_PATH} element={<LoginPage />} />
        <Route path={SETUP_PATH} element={<SetupPage />} />
        <Route path="*" element={<Navigate to={LOGIN_PATH} replace />} />
      </Routes>
    );
  }

  const home = <HomePage user={state.user} />;
  const isAdmin = state.user.role === 'admin';
  return (
    <Routes>
      <Route path={HOME_PATH} element={home} />
      <Route path={APP_PATH} element={<AppHost />} />
      <Route path={SETTINGS_PATH} element={<SettingsPage />} />
      <Route
        path={ADMIN_PATH}
        element={isAdmin ? <AdminPage /> : <Navigate to={HOME_PATH} replace />}
      />
      <Route path={LOGIN_PATH} element={<Navigate to={HOME_PATH} replace />} />
      <Route path={SETUP_PATH} element={<Navigate to={HOME_PATH} replace />} />
      <Route path="*" element={home} />
    </Routes>
  );
}
