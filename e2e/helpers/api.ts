import type { APIRequestContext, APIResponse } from '@playwright/test';
import { baseOrigin } from './env';

/**
 * Thin JSON helpers for calling the Hono API from tests.
 *
 * State-changing requests must send `Content-Type: application/json` and an `Origin` header
 * matching the deployment, otherwise the API rejects them with 403 (ADR-0001, CSRF).
 * Paths are relative ("/api/..."), resolved against the Playwright `baseURL`.
 */

export function jsonHeaders(): Record<string, string> {
  return { 'content-type': 'application/json', origin: baseOrigin() };
}

export async function postJson(
  request: APIRequestContext,
  path: string,
  body: unknown,
): Promise<APIResponse> {
  return request.post(path, { data: body, headers: jsonHeaders() });
}

export async function patchJson(
  request: APIRequestContext,
  path: string,
  body: unknown,
): Promise<APIResponse> {
  return request.patch(path, { data: body, headers: jsonHeaders() });
}

export async function deleteJson(request: APIRequestContext, path: string): Promise<APIResponse> {
  return request.delete(path, { headers: jsonHeaders() });
}

/** Shape of every API error body (docs/architecture.md section 2). */
export interface ApiError {
  error: { code: string; details?: unknown };
}

/** Reads the error code from an error response, or undefined if the body is not an API error. */
export async function errorCode(response: APIResponse): Promise<string | undefined> {
  try {
    const body = (await response.json()) as Partial<ApiError>;
    return body.error?.code;
  } catch {
    return undefined;
  }
}
