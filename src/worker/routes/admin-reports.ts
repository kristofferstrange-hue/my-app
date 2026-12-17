import { Hono } from 'hono';
import type { AdminReportsResponse } from '../../shared/reports';
import { deleteReport, listReports } from '../db/reports';
import { apiError } from '../http/errors';
import { requireAdmin } from '../middleware/require-admin';
import type { AppEnv } from '../types';

/**
 * "Tell us" reports on the admin page (ENH-0057), mounted at `/api/admin/reports`. Admin only:
 * `401 AUTH_REQUIRED` signed out, `403 FORBIDDEN` for learners. The CSRF guard and the session
 * loader run first.
 *
 * - `GET /` -> `200 {reports: [{id, username, kind, message, path, appId, lang, version, screen,
 *   textScale, createdAt}]}`, newest first. The message is plain text; the page never renders it
 *   as HTML.
 * - `DELETE /:id` ("Done") -> `204`; `404 NOT_FOUND` when it is already gone or `:id` is not a
 *   positive whole number.
 *
 * PRIVACY: never logs a report.
 */
export const adminReports = new Hono<AppEnv>();

adminReports.use('*', requireAdmin());

adminReports.get('/', async (c) => {
  return c.json<AdminReportsResponse>({ reports: await listReports(c.env.DB) });
});

adminReports.delete('/:id', async (c) => {
  const raw = c.req.param('id');
  if (!/^[1-9][0-9]{0,14}$/.test(raw)) return apiError(c, 404, 'NOT_FOUND');
  const deleted = await deleteReport(c.env.DB, Number(raw));
  if (!deleted) return apiError(c, 404, 'NOT_FOUND');
  return c.body(null, 204);
});
