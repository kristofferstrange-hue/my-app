import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AdminPage } from './pages/AdminPage';
import { AppHost } from './pages/AppHost';
import { LoginPage } from './pages/LoginPage';
import { RequestPage } from './pages/RequestPage';
import { SettingsPage } from './pages/SettingsPage';
import { SetupPage } from './pages/SetupPage';
import { HomePage } from './pages/HomePage';
import { RewardsPage } from './pages/RewardsPage';
import {
  ADMIN_PATH,
  APP_PATH,
  HOME_PATH,
  LOGIN_PATH,
  REQUEST_PATH,
  REWARDS_PATH,
  SETTINGS_PATH,
  SETUP_PATH,
} from './router';
import { SoundProvider } from './audio';
import { SessionProvider, useSession } from './session';

/** The SPA shell: router, then the session, then the routes for the session state. */
export function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <SessionSounds>
          <AppRoutes />
        </SessionSounds>
      </SessionProvider>
    </BrowserRouter>
  );
}

/**
 * Sounds and music (ENH-0030) for whoever is signed in: their own switches (per kid on this
 * device); signed out, everything is silent, so music stops at once on sign-out.
 */
function SessionSounds({ children }: { children: ReactNode }) {
  const { state } = useSession();
  return (
    <SoundProvider
      userId={state.status === 'signed-in' ? state.user.id : null}
      createdAt={state.status === 'signed-in' ? state.user.createdAt : undefined}
    >
      {children}
    </SoundProvider>
  );
}

/**
 * Signed out: /login, /setup (TASK-0013) and /request (ENH-0006); every other path goes to /login.
 * Signed in: /login, /setup and /request go to the home page; /apps/:appId runs a learning app
 * (TASK-0007); /admin is the admin console (ENH-0007), and a learner there goes to the home
 * page (the API checks again); every other path shows the home page for now.
 * /settings (ENH-0005) is the signed-in user's own settings (language).
 * /rewards (ENH-0035) is the kid's reward track, "My rewards".
 * When the session ended while signed in (BUG-0009), /login also says "Please sign in first."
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
    const login =
      state.reason === 'session-ended' ? (
        <SessionEndedLayout>
          <LoginPage />
        </SessionEndedLayout>
      ) : (
        <LoginPage />
      );
    return (
      <Routes>
        <Route path={LOGIN_PATH} element={login} />
        <Route path={SETUP_PATH} element={<SetupPage />} />
        <Route path={REQUEST_PATH} element={<RequestPage />} />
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
      <Route path={REWARDS_PATH} element={<RewardsPage />} />
      <Route
        path={ADMIN_PATH}
        element={isAdmin ? <AdminPage /> : <Navigate to={HOME_PATH} replace />}
      />
      <Route path={LOGIN_PATH} element={<Navigate to={HOME_PATH} replace />} />
      <Route path={SETUP_PATH} element={<Navigate to={HOME_PATH} replace />} />
      <Route path={REQUEST_PATH} element={<Navigate to={HOME_PATH} replace />} />
      <Route path="*" element={home} />
    </Routes>
  );
}

/**
 * The sign-in page after the session ended (BUG-0009): a short message above the page, in the
 * active language (`errors.AUTH_REQUIRED`). `role="alert"` so screen readers announce it.
 */
function SessionEndedLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <div className="session-ended">
      <p className="session-ended__message" role="alert">
        {t('errors.AUTH_REQUIRED')}
      </p>
      {children}
    </div>
  );
}
