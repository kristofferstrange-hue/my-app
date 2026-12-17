import { Hono } from 'hono';
import {
  MAX_OPEN_REPORTS,
  validateReport,
  type CreateReportResponse,
  type ReportField,
  type ReportsFullDetails,
} from '../../shared/reports';
import {
  REPORT_POLICY,
  lockedUntilAny,
  rateLimited,
  recordFailures,
  reportKey,
} from '../auth/rate-limit';
import { insertReport } from '../db/reports';
import { apiError } from '../http/errors';
import { requireUser } from '../middleware/session';
import type { AppEnv } from '../types';

/** A report body is small (500 characters of text plus a few short fields). */
export const MAX_REPORT_BYTES = 8 * 1024;

/** `Retry-After` for a full report box: an hour, like the per-user limit. */
const FULL_RETRY_AFTER_SECONDS = 60 * 60;

const ALL_FIELDS: ReportField[] = [
  'kind',
  'message',
  'path',
  'appId',
  'lang',
  'version',
  'screenWidth',
  'screenHeight',
  'textScale',
];

/**
 * `POST /api/reports` (ENH-0057): a signed-in user sends a "Tell us" bug or idea report.
 * Mounted at `/api/reports`; the CSRF guard (JSON + same Origin) and the session loader run first.
 *
 * Body `{kind, message, path, appId, lang, version, screenWidth, screenHeight, textScale}` (rules
 * in `src/shared/reports.ts`). The user id and the time come from the session and the server
 * clock, never from the body. No user agent or IP is stored.
 *
 * - `201 {report: {id}}`.
 * - `400 VALIDATION {fields}`: field NAMES only, never the values; a body that is not JSON or
 *   over 8 KiB lists every field. Nothing is stored.
 * - `401 AUTH_REQUIRED` signed out.
 * - `429 RATE_LIMITED {retryAfter}` + `Retry-After`: the user sent 5 reports within the hour
 *   (`f:<userId>`, REPORT_POLICY). Checked before writing; only accepted reports count.
 * - `429 RATE_LIMITED {retryAfter, reason: 'full'}`: 200 reports are already stored (protects
 *   the free D1 quota). Does not count towards the user's limit.
 *
 * PRIVACY: the message is a kid's own words and the repo is public. This route never logs.
 */
export function createReportsRoutes(appIds: readonly string[]) {
  const reports = new Hono<AppEnv>();

  reports.use('*', requireUser());

  reports.post('/', async (c) => {
    const db = c.env.DB;
    const userId = c.var.user!.id;
    const now = c.var.now();
    const key = reportKey(userId);

    const locked = await lockedUntilAny(db, [key], now);
    if (locked) return rateLimited(c, locked, now);

    const declared = Number(c.req.header('content-length') ?? 0);
    if (declared > MAX_REPORT_BYTES) return apiError(c, 400, 'VALIDATION', { fields: ALL_FIELDS });
    const text = await c.req.text();
    if (text.length > MAX_REPORT_BYTES) {
      return apiError(c, 400, 'VALIDATION', { fields: ALL_FIELDS });
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return apiError(c, 400, 'VALIDATION', { fields: ALL_FIELDS });
    }

    const input = validateReport(body, appIds);
    if (!input.ok) return apiError(c, 400, 'VALIDATION', { fields: input.fields });

    const id = await insertReport(db, userId, input.value, now, MAX_OPEN_REPORTS);
    if (id === null) {
      const details: ReportsFullDetails = { retryAfter: FULL_RETRY_AFTER_SECONDS, reason: 'full' };
      c.header('Retry-After', String(FULL_RETRY_AFTER_SECONDS));
      return apiError(c, 429, 'RATE_LIMITED', details);
    }
    await recordFailures(db, [[key, REPORT_POLICY]], now);
    return c.json<CreateReportResponse>({ report: { id } }, 201);
  });

  return reports;
}
