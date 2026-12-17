import { Hono } from 'hono';
import { APPS } from '../apps/registry';
import type { AnyAppDefinition } from '../apps/types';
import { apiError } from './http/errors';
import { csrfGuard } from './middleware/csrf';
import { httpsOnly } from './middleware/https-only';
import { securityHeaders } from './middleware/security-headers';
import { sessionLoader } from './middleware/session';
import { admin } from './routes/admin';
import { adminReports } from './routes/admin-reports';
import { createAppsRoutes } from './routes/apps';
import { auth } from './routes/auth';
import { health } from './routes/health';
import { me } from './routes/me';
import { createReportsRoutes } from './routes/reports';
import { setup } from './routes/setup';
import type { AppEnv, AppOptions } from './types';

/**
 * Builds the Worker's Hono app. `src/worker/index.ts` exports `createApp()`; tests build their
 * own with a fixed clock (`createApp({ now: () => T0 })`).
 *
 * The Worker runs first for every path (`assets.run_worker_first: true` in wrangler.jsonc,
 * BUG-0002). Hono serves /api/*; everything else is passed to the static assets through the
 * ASSETS binding, which applies the SPA fallback (see docs/architecture.md). The SPA itself
 * sends signed-out users to /login (it asks `GET /api/me`).
 */
export function createApp({
  now = () => new Date(),
  apps = APPS,
  previewOnly,
}: AppOptions & {
  /** Installed learning apps (TASK-0007); tests inject the fixture app. */
  apps?: readonly AnyAppDefinition[];
  /** Preview app ids (ENH-0010); default `PREVIEW_ONLY_APP_IDS`. Tests inject a fake preview. */
  previewOnly?: ReadonlySet<string>;
} = {}) {
  const app = new Hono<AppEnv>();

  // Outermost: sets the security headers (TASK-0008) on the final response of everything below,
  // including the http redirect, ASSETS responses and error responses.
  app.use('*', securityHeaders());

  // Before every route: plain http:// is redirected or refused before anything else runs (BUG-0002).
  app.use('*', httpsOnly());

  app.use('*', async (c, next) => {
    c.set('now', now);
    return next();
  });

  app.route('/api/health', health);

  // Every other API route: CSRF guard for state-changing requests, then the session.
  app.use('/api/*', csrfGuard());
  app.use('/api/*', sessionLoader());

  app.route('/api/auth', auth);
  app.route('/api/me', me);
  app.route('/api/setup', setup);
  // ENH-0057: before `/api/admin`, so the report routes answer first (both are admin-only).
  app.route('/api/admin/reports', adminReports);
  app.route('/api/admin', admin);
  app.route('/api/reports', createReportsRoutes(apps.map((a) => a.id)));
  app.route('/api/apps', createAppsRoutes(apps, previewOnly));

  app.all('/api/*', (c) => apiError(c, 404, 'NOT_FOUND'));

  app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

  app.onError((err, c) => {
    console.error('unhandled error', err);
    return apiError(c, 500, 'INTERNAL');
  });

  return app;
}
