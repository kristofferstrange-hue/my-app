import type { Locale } from '../../../shared/i18n/locales';
import {
  REPORT_PATH_PATTERN,
  REPORT_VERSION_PATTERN,
  SCREEN_MAX,
  SCREEN_MIN,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
} from '../../../shared/reports';

/**
 * The build version (`__APP_VERSION__`, as `src/shared/version.ts`), read with `typeof` so that
 * importing this module never throws where the constant is not defined: the jsdom test project
 * does not get Vite's `define`, and this module is imported by every signed-in page.
 */
export const CLIENT_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

/**
 * What a "Tell us" report attaches on its own (ENH-0057). The dialog shows it to the kid before
 * sending ("nothing is hidden"). No user agent, IP or anything else.
 */
export interface ReportContext {
  path: string;
  appId: string | null;
  lang: Locale;
  version: string;
  screenWidth: number;
  screenHeight: number;
  textScale: number;
}

export interface ContextSources {
  pathname: string;
  language: Locale;
  version: string;
  /** Registered app ids: only these count as "the game". */
  appIds: readonly string[];
  innerWidth: number;
  innerHeight: number;
  /** The root font size in CSS px (`getComputedStyle(documentElement).fontSize`). */
  rootFontPx: number;
}

const clamp = (n: number, min: number, max: number, fallback: number) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;

/** A path the server accepts: lowercase, only `a-z 0-9 / -`, at most 81 characters. */
export function reportPath(pathname: string): string {
  const lower = pathname.toLowerCase();
  if (REPORT_PATH_PATTERN.test(lower)) return lower;
  const cleaned = `/${lower.replace(/[^a-z0-9/-]/g, '').replace(/^\/+/, '')}`.slice(0, 81);
  return REPORT_PATH_PATTERN.test(cleaned) ? cleaned : '/';
}

/** The game id of a `/apps/<id>` path, if it is a registered app; otherwise null. */
export function reportAppId(pathname: string, appIds: readonly string[]): string | null {
  const id = /^\/apps\/([^/]+)/.exec(pathname)?.[1];
  return id && appIds.includes(id) ? id : null;
}

export function buildReportContext(s: ContextSources): ReportContext {
  return {
    path: reportPath(s.pathname),
    appId: reportAppId(s.pathname, s.appIds),
    lang: s.language,
    version: REPORT_VERSION_PATTERN.test(s.version) ? s.version : 'unknown',
    screenWidth: clamp(s.innerWidth, SCREEN_MIN, SCREEN_MAX, SCREEN_MIN),
    screenHeight: clamp(s.innerHeight, SCREEN_MIN, SCREEN_MAX, SCREEN_MIN),
    textScale: clamp((s.rootFontPx / 16) * 100, TEXT_SCALE_MIN, TEXT_SCALE_MAX, 100),
  };
}

/** The one-line summary shown in the dialog, e.g. "/apps/math · nb · dev · 390×844 · 200 %". */
export function contextLine(c: ReportContext): string {
  return [c.path, c.lang, c.version, `${c.screenWidth}×${c.screenHeight}`, `${c.textScale} %`].join(
    ' · ',
  );
}
