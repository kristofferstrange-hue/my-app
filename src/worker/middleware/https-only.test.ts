import { env } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import app from '../index';

/** Records every ASSETS.fetch call and answers like the SPA asset handler. */
function fakeAssets() {
  const fetch = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(
    async () =>
      new Response('<!doctype html><title>SkillQuest</title>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
  );
  return { fetch, connect: vi.fn() } as unknown as Fetcher & { fetch: typeof fetch };
}

/** A D1 binding that fails the test if it is used at all. */
function untouchableDb() {
  const prepare = vi.fn(() => {
    throw new Error('D1 must not be touched for plain http requests');
  });
  return { db: { prepare } as unknown as D1Database, prepare };
}

function remoteEnv(environment: 'staging' | 'production') {
  const assets = fakeAssets();
  const { db, prepare } = untouchableDb();
  return {
    bindings: { ...env, ENVIRONMENT: environment, ASSETS: assets, DB: db } as unknown as Env,
    assets,
    prepare,
  };
}

const HOST = 'http://skillquest-staging.example.workers.dev';
const PATHS = ['/', '/apps/x?y=1', '/assets/index-AbC123.js', '/api/health', '/api/nope?a=b&c=d'];

describe('BUG-0002: plain http is redirected or refused on staging/production', () => {
  for (const environment of ['staging', 'production'] as const) {
    for (const method of ['GET', 'HEAD'] as const) {
      it.each(PATHS)(
        `BUG-0002: ${environment} ${method} http://<host>%s gives 301 to https`,
        async (path) => {
          const { bindings, assets, prepare } = remoteEnv(environment);

          const res = await app.request(`${HOST}${path}`, { method }, bindings);

          expect(res.status).toBe(301);
          expect(res.headers.get('location')).toBe(
            `https://skillquest-staging.example.workers.dev${path}`,
          );
          expect(await res.text()).toBe('');
          expect(assets.fetch).not.toHaveBeenCalled();
          expect(prepare).not.toHaveBeenCalled();
        },
      );
    }
  }

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])(
    'BUG-0002: %s over http is refused with 403 HTTPS_REQUIRED, not redirected',
    async (method) => {
      const { bindings, assets, prepare } = remoteEnv('production');

      const res = await app.request(
        `${HOST}/api/auth/login`,
        {
          method,
          headers: { 'content-type': 'application/json' },
          body: method === 'OPTIONS' ? undefined : JSON.stringify({ username: 'kid', pin: '1234' }),
        },
        bindings,
      );

      expect(res.status).toBe(403);
      expect(res.headers.get('location')).toBeNull();
      expect(await res.json()).toEqual({ error: { code: 'HTTPS_REQUIRED' } });
      expect(assets.fetch).not.toHaveBeenCalled();
      expect(prepare).not.toHaveBeenCalled();
    },
  );

  it('keeps an explicit port and an encoded path and query in the Location', async () => {
    const { bindings } = remoteEnv('staging');

    const res = await app.request(
      'http://host.example:8080/a%20b/c?q=%C3%A6%C3%B8&x=1',
      {},
      bindings,
    );

    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe(
      'https://host.example:8080/a%20b/c?q=%C3%A6%C3%B8&x=1',
    );
  });
});

describe('BUG-0002: https behaviour is unchanged', () => {
  it('serves non-API paths through ASSETS (SPA fallback lives there)', async () => {
    const { bindings, assets } = remoteEnv('production');

    for (const path of ['/', '/apps/x?y=1', '/assets/index-AbC123.js']) {
      const res = await app.request(`https://skillquest.example.workers.dev${path}`, {}, bindings);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
    }
    expect(assets.fetch).toHaveBeenCalledTimes(3);
    const forwarded = assets.fetch.mock.calls[1]?.[0] as Request;
    expect(forwarded.url).toBe('https://skillquest.example.workers.dev/apps/x?y=1');
  });

  it('answers /api/health from the real local D1', async () => {
    const res = await app.request('https://skillquest.example.workers.dev/api/health', {}, {
      ...env,
      ENVIRONMENT: 'production',
    } as unknown as Env);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', db: 'ok' });
  });

  it('answers unknown /api routes with the JSON 404 and does not ask ASSETS', async () => {
    const { bindings, assets } = remoteEnv('production');

    const res = await app.request('https://skillquest.example.workers.dev/api/nope', {}, bindings);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND' } });
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it('accepts POST over https (no HTTPS_REQUIRED)', async () => {
    const { bindings } = remoteEnv('production');

    const res = await app.request(
      'https://skillquest.example.workers.dev/api/health',
      // Same-origin JSON, so the CSRF guard (ENH-0002) lets it through to the 404.
      {
        method: 'POST',
        headers: {
          origin: 'https://skillquest.example.workers.dev',
          'content-type': 'application/json',
        },
      },
      bindings,
    );

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND' } });
  });
});

describe('BUG-0002: local development is never redirected', () => {
  it('serves http://localhost when ENVIRONMENT is local', async () => {
    const { bindings, assets } = remoteEnv('production');
    const local = { ...bindings, ENVIRONMENT: 'local' } as Env;

    const page = await app.request('http://localhost:5173/', {}, local);
    // Same-origin JSON, so the CSRF guard (ENH-0002) lets it through to the 404.
    const post = await app.request(
      'http://localhost:5173/api/nope',
      {
        method: 'POST',
        headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      },
      local,
    );

    expect(page.status).toBe(200);
    expect(assets.fetch).toHaveBeenCalledTimes(1);
    expect(post.status).toBe(404);
  });

  it('the configured local environment is "local" (wrangler.jsonc top level)', () => {
    expect(env.ENVIRONMENT).toBe('local');
  });
});
