import type { Locale } from '../../shared/i18n/locales';
import type { AdminReport, ReportInput, ReportKind } from '../../shared/reports';
import { toIso } from './common';

/**
 * "Tell us" reports (ENH-0057, table `feedback_reports`, migration 0009). Plain SQL (ADR-0001).
 *
 * PRIVACY: `message` is a kid's own words. Never log it or put it in an error.
 */

interface ReportRow {
  id: number;
  username: string;
  kind: ReportKind;
  message: string;
  path: string;
  app_id: string | null;
  lang: Locale;
  app_version: string;
  screen: string;
  text_scale: number;
  created_at: string;
}

/**
 * Stores one report for `userId`, unless `maxOpen` reports are already stored: the count and the
 * insert are one statement, so two reports sent at once can never pass the cap together.
 * Returns the new id, or null when the box is full.
 */
export async function insertReport(
  db: D1Database,
  userId: number,
  input: ReportInput,
  now: Date,
  maxOpen: number,
): Promise<number | null> {
  const row = await db
    .prepare(
      `INSERT INTO feedback_reports
         (user_id, kind, message, path, app_id, lang, app_version, screen, text_scale, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
       WHERE (SELECT count(*) FROM feedback_reports) < ?11
       RETURNING id`,
    )
    .bind(
      userId,
      input.kind,
      input.message,
      input.path,
      input.appId,
      input.lang,
      input.version,
      `${input.screenWidth}x${input.screenHeight}`,
      input.textScale,
      toIso(now),
      maxOpen,
    )
    .first<{ id: number }>();
  return row?.id ?? null;
}

export async function countReports(db: D1Database): Promise<number> {
  const row = await db.prepare('SELECT count(*) AS n FROM feedback_reports').first<{ n: number }>();
  return row?.n ?? 0;
}

/** Every stored report with the sender's username, newest first. */
export async function listReports(db: D1Database): Promise<AdminReport[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id, u.username, r.kind, r.message, r.path, r.app_id, r.lang, r.app_version,
              r.screen, r.text_scale, r.created_at
       FROM feedback_reports r JOIN users u ON u.id = r.user_id
       ORDER BY r.created_at DESC, r.id DESC`,
    )
    .all<ReportRow>();
  return results.map((r) => ({
    id: r.id,
    username: r.username,
    kind: r.kind,
    message: r.message,
    path: r.path,
    appId: r.app_id,
    lang: r.lang,
    version: r.app_version,
    screen: r.screen,
    textScale: r.text_scale,
    createdAt: r.created_at,
  }));
}

/** Deletes one report ("Done"). Returns false when it was already gone. */
export async function deleteReport(db: D1Database, id: number): Promise<boolean> {
  const res = await db.prepare('DELETE FROM feedback_reports WHERE id = ?').bind(id).run();
  return res.meta.changes > 0;
}
