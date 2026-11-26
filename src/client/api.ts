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
  return { ok: false, status: res.status, code: errorCodeFromBody(json), details };
}
