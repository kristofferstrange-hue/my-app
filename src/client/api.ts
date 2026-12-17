import type { AdminReportsResponse, CreateReportResponse, ReportInput } from '../shared/reports';
import { errorCodeFromBody, type UiErrorCode } from './i18n/errors';

/**
 * Typed fetch client for the Worker API. Never throws: a failed request becomes
 * `{ ok: false, code }` with an API error code, `NETWORK` (no response) or `UNKNOWN`.
 * State-changing requests send JSON; the browser adds the `Origin` header the CSRF guard needs.
 */
export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: UiErrorCode; details?: unknown };

export interface ApiRequest {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

/**
 * BUG-0009: every `401 AUTH_REQUIRED` answer means the session has ended (expired, signed out
 * elsewhere, PIN reset). The API client reports it here, in one place, so no page has to. The
 * session provider listens and signs out locally. `401 AUTH_INVALID` (wrong PIN at sign-in) is
 * not a session end and is not reported.
 */
export type SessionEndedListener = (path: string) => void;

let sessionEndedListener: SessionEndedListener | null = null;

/** Sets the one listener for ended sessions. Returns a function that removes it again. */
export function onSessionEnded(listener: SessionEndedListener): () => void {
  sessionEndedListener = listener;
  return () => {
    if (sessionEndedListener === listener) sessionEndedListener = null;
  };
}

export async function api<T>(
  path: string,
  { method = 'GET', body }: ApiRequest = {},
): Promise<ApiResult<T>> {
  const init: RequestInit = {
    method,
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  };
  if (method !== 'GET') {
    init.headers = { ...init.headers, 'content-type': 'application/json' };
    init.body = JSON.stringify(body ?? {});
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    return { ok: false, status: 0, code: 'NETWORK' };
  }

  let json: unknown = undefined;
  if (res.status !== 204) {
    try {
      json = await res.json();
    } catch {
      json = undefined;
    }
  }

  if (res.ok) return { ok: true, status: res.status, data: json as T };
  const details =
    json && typeof json === 'object' && 'error' in json
      ? (json as { error: { details?: unknown } }).error?.details
      : undefined;
  const code = errorCodeFromBody(json);
  if (res.status === 401 && code === 'AUTH_REQUIRED') sessionEndedListener?.(path);
  return { ok: false, status: res.status, code, details };
}

/** ENH-0057: `POST /api/reports`, a "Tell us" report. The text is never logged. */
export function sendReport(body: ReportInput): Promise<ApiResult<CreateReportResponse>> {
  return api<CreateReportResponse>('/api/reports', { method: 'POST', body });
}

/** ENH-0057: the admin page's report list, newest first. */
export function listReports(): Promise<ApiResult<AdminReportsResponse>> {
  return api<AdminReportsResponse>('/api/admin/reports');
}

/** ENH-0057: "Done" deletes one report (`204`; `404` when it is already gone). */
export function deleteReport(id: number): Promise<ApiResult<unknown>> {
  return api<unknown>(`/api/admin/reports/${id}`, { method: 'DELETE' });
}
