import { LOCALES, type Locale } from './i18n/locales';
import { validateBody, type Validation } from './validation';
import { z } from './zod';

/**
 * "Tell us" reports (ENH-0057): a signed-in kid or admin sends a bug or an idea from any
 * signed-in page; the admin page lists them. Shared by the client (types, limits) and the API
 * (the real check). Zod (ADR-0001 Amendment 1).
 *
 * PRIVACY: `message` is a kid's own words and the repo is public. It goes to D1 and the admin
 * page only: never into logs, error bodies, job summaries, smoke output or fixtures.
 */

export const REPORT_KINDS = ['bug', 'idea'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** Longest message, in UTF-16 code units (what `<textarea maxLength>` counts; <= SQLite's length()). */
export const REPORT_MAX_LENGTH = 500;
/** At most this many reports are stored at once; then `429 RATE_LIMITED {reason: 'full'}`. */
export const MAX_OPEN_REPORTS = 200;
/** Page path as the router shows it: lowercase, digits, `/` and `-`, at most 81 characters. */
export const REPORT_PATH_PATTERN = /^\/[a-z0-9/-]{0,80}$/;
/** App version: the short git SHA in CI deploys, `dev` locally. */
export const REPORT_VERSION_PATTERN = /^[0-9A-Za-z.+-]{1,32}$/;
export const SCREEN_MIN = 100;
export const SCREEN_MAX = 10000;
export const TEXT_SCALE_MIN = 50;
export const TEXT_SCALE_MAX = 400;

/**
 * Control characters other than newline (C0 without `\n`, DEL, C1). `\r\n` and `\r` become `\n`
 * first, so Windows line breaks survive.
 */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

/** The message as stored: line breaks normalised, control characters removed, trimmed. */
export function cleanReportMessage(raw: string): string {
  return raw.replace(/\r\n?/g, '\n').replace(CONTROL, '').trim();
}

export type ReportField =
  | 'kind'
  | 'message'
  | 'path'
  | 'appId'
  | 'lang'
  | 'version'
  | 'screenWidth'
  | 'screenHeight'
  | 'textScale';

const REPORT_FIELDS: readonly ReportField[] = [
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

/** Body of `POST /api/reports`. The user id and time come from the server, never from here. */
export interface ReportInput {
  kind: ReportKind;
  message: string;
  path: string;
  appId: string | null;
  lang: Locale;
  version: string;
  screenWidth: number;
  screenHeight: number;
  textScale: number;
}

const whole = (min: number, max: number) => z.number().int().min(min).max(max);

/** `appIds`: the registered app ids (the server passes its registry). */
export function reportSchema(appIds: readonly string[]) {
  return z.object({
    kind: z.enum(REPORT_KINDS),
    message: z
      .string()
      .max(REPORT_MAX_LENGTH * 4)
      .transform(cleanReportMessage)
      .pipe(z.string().min(1).max(REPORT_MAX_LENGTH)),
    path: z.string().regex(REPORT_PATH_PATTERN),
    appId: z
      .string()
      .refine((id) => appIds.includes(id))
      .nullable(),
    lang: z.enum(LOCALES),
    version: z.string().regex(REPORT_VERSION_PATTERN),
    screenWidth: whole(SCREEN_MIN, SCREEN_MAX),
    screenHeight: whole(SCREEN_MIN, SCREEN_MAX),
    textScale: whole(TEXT_SCALE_MIN, TEXT_SCALE_MAX),
  });
}

/** Validates a `POST /api/reports` body. Lists every invalid field (names only, never values). */
export function validateReport(
  body: unknown,
  appIds: readonly string[],
): Validation<ReportInput, ReportField> {
  return validateBody(reportSchema(appIds), REPORT_FIELDS, body);
}

/** One report as `GET /api/admin/reports` lists it, newest first. */
export interface AdminReport {
  id: number;
  username: string;
  kind: ReportKind;
  message: string;
  path: string;
  appId: string | null;
  lang: Locale;
  version: string;
  /** `<width>x<height>` in CSS px. */
  screen: string;
  textScale: number;
  createdAt: string;
}

export interface AdminReportsResponse {
  reports: AdminReport[];
}

export interface CreateReportResponse {
  report: { id: number };
}

/** `details` of the `429 RATE_LIMITED` answer when the report box is full. */
export interface ReportsFullDetails {
  retryAfter: number;
  reason: 'full';
}

export function isReportsFull(details: unknown): boolean {
  return (
    !!details && typeof details === 'object' && (details as { reason?: unknown }).reason === 'full'
  );
}
