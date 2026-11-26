import { env, exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../index';

/** A D1 binding whose query fails, as when D1 is unreachable. */
function brokenDb(mode: 'throws' | 'rejects'): D1Database {
  const fail = () => {
    throw new Error('D1_ERROR: unreachable');
  };
  const db =
    mode === 'throws'
      ? { prepare: fail }
      : { prepare: () => ({ first: () => Promise.reject(new Error('D1_ERROR: timeout')) }) };
  return db as unknown as D1Database;
}

describe('GET /api/health', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 200 ok with db ok and the build version (real local D1)', async () => {
    const res = await exports.default.fetch('http://example.com/api/health');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ status: 'ok', db: 'ok', version: __APP_VERSION__ });
  });

  it.each(['throws', 'rejects'] as const)(
    'returns 503 degraded when the D1 query %s',
    async (mode) => {
      const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});

      const res = await app.request('/api/health', {}, { ...env, DB: brokenDb(mode) });

      expect(res.status).toBe(503);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(await res.json()).toEqual({ status: 'degraded', db: 'error' });
      expect(errorLog).toHaveBeenCalled();
    },
  );

  it('answers other methods with the JSON 404', async () => {
    // Same-origin JSON, so the CSRF guard (ENH-0002) lets it through to the 404.
    const res = await exports.default.fetch('http://example.com/api/health', {
      method: 'POST',
      headers: { origin: 'http://example.com', 'content-type': 'application/json' },
    });

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND' } });
  });
});
