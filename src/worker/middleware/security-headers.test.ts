import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../index';
import {
  API_CACHE_CONTROL,
  CONTENT_SECURITY_POLICY,
  SECURITY_HEADERS,
  securityHeaders,
} from './security-headers';

// Exact values from TASK-0008's acceptance criteria. Deliberately spelled out here instead of
// importing the constants, so a change to the constant has to be a conscious change to this test.
const EXPECTED: Record<string, string> = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin',
};

function expectAllSecurityHeaders(res: Response, label: string) {
  for (const [name, value] of Object.entries(EXPECTED)) {
    expect(res.headers.get(name), `${label}: ${name}`).toBe(value);
  }
}

/** Makes a Response whose headers cannot be changed, like the ones `fetch`/ASSETS return. */
function immutable(res: Response): Response {
  for (const method of ['set', 'append', 'delete'] as const) {
    Object.defineProperty(res.headers, method, {
      value: () => {
        throw new TypeError("Can't modify immutable headers.");
      },
    });
  }
  return res;
}

/** Fake static-asset binding: JS for /assets/*, index.html for everything else (SPA fallback). */
function fakeAssets(): Fetcher {
  const fetch = async (input: RequestInfo | URL) => {
    const { pathname } = new URL(input instanceof Request ? input.url : String(input));
    if (pathname.startsWith('/assets/')) {
      return immutable(
        new Response('console.log(1)', {
          headers: {
            'content-type': 'text/javascript',
            'cache-control': 'public, max-age=31536000, immutable',
            etag: '"abc"',
          },
        }),
      );
    }
    return immutable(
      new Response('<!doctype html><title>SkillQuest</title>', {
        headers: { 'content-type': 'text/html' },
      }),
    );
  };
  return { fetch, connect: vi.fn() } as unknown as Fetcher;
}

function productionEnv(overrides: Partial<Env> = {}): Env {
  return { ...env, ENVIRONMENT: 'production', ASSETS: fakeAssets(), ...overrides } as Env;
}

const ORIGIN = 'https://skillquest.example.workers.dev';

describe('TASK-0008: security headers on every response (built bundle)', () => {
  beforeEach(() => {
    // Vitest runs with DEV=true; a built bundle (preview, staging, production) has DEV=false.
    vi.stubEnv('DEV', false);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(['/', '/apps/x', '/assets/index-AbC123.js'])(
    'static path %s (served through ASSETS) has every header',
    async (path) => {
      const res = await app.request(`${ORIGIN}${path}`, {}, productionEnv());

      expect(res.status).toBe(200);
      expectAllSecurityHeaders(res, path);
    },
  );

  it('keeps the asset headers (content-type, caching, etag) and adds no API no-store', async () => {
    const res = await app.request(`${ORIGIN}/assets/index-AbC123.js`, {}, productionEnv());

    expect(res.headers.get('content-type')).toBe('text/javascript');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('etag')).toBe('"abc"');
    expect(await res.text()).toBe('console.log(1)');
  });

  it('GET /api/health has every header and Cache-Control: no-store', async () => {
    const res = await app.request(`${ORIGIN}/api/health`, {}, productionEnv());

    expect(res.status).toBe(200);
    expectAllSecurityHeaders(res, '/api/health');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ status: 'ok', db: 'ok' });
  });

  it('unknown /api/nope (404) has every header and Cache-Control: no-store', async () => {
    const res = await app.request(`${ORIGIN}/api/nope`, {}, productionEnv());

    expect(res.status).toBe(404);
    expectAllSecurityHeaders(res, '/api/nope');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('a degraded /api/health (503) has every header and Cache-Control: no-store', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const brokenDb = {
      prepare: () => {
        throw new Error('D1_ERROR: unreachable');
      },
    } as unknown as D1Database;

    const res = await app.request(`${ORIGIN}/api/health`, {}, productionEnv({ DB: brokenDb }));

    expect(res.status).toBe(503);
    expectAllSecurityHeaders(res, '503');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('a route that throws (500 from onError) still gets every header', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = new Hono<{ Bindings: Env }>();
    failing.use('*', securityHeaders());
    failing.get('/api/boom', () => {
      throw new Error('boom');
    });
    failing.get('/boom', () => {
      throw new Error('boom');
    });

    for (const path of ['/api/boom', '/boom']) {
      const res = await failing.request(`${ORIGIN}${path}`, {}, productionEnv());
      expect(res.status, path).toBe(500);
      expectAllSecurityHeaders(res, path);
    }
    const api = await failing.request(`${ORIGIN}/api/boom`, {}, productionEnv());
    expect(api.headers.get('cache-control')).toBe('no-store');
  });

  it('the http -> https redirect (BUG-0002) also carries the headers', async () => {
    const res = await app.request('http://skillquest.example.workers.dev/', {}, productionEnv());

    expect(res.status).toBe(301);
    expectAllSecurityHeaders(res, 'redirect');
  });

  it('the local preview (ENVIRONMENT=local, built bundle) gets the full CSP too', async () => {
    const res = await app.request(
      'http://localhost:4173/',
      {},
      productionEnv({ ENVIRONMENT: 'local' }),
    );

    expect(res.status).toBe(200);
    expectAllSecurityHeaders(res, 'local preview');
  });

  it('keeps Set-Cookie headers from the route', async () => {
    const withCookies = new Hono<{ Bindings: Env }>();
    withCookies.use('*', securityHeaders());
    withCookies.get('/api/x', (c) => {
      c.header('Set-Cookie', 'a=1; Path=/', { append: true });
      c.header('Set-Cookie', 'b=2; Path=/', { append: true });
      return c.json({ ok: true });
    });

    const res = await withCookies.request(`${ORIGIN}/api/x`, {}, productionEnv());

    expect(res.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/']);
    expectAllSecurityHeaders(res, 'cookies');
  });

  it('the constants are the single source and match the criteria exactly', () => {
    expect(CONTENT_SECURITY_POLICY).toBe(EXPECTED['content-security-policy']);
    expect(CONTENT_SECURITY_POLICY).not.toContain('unsafe-inline');
    expect(API_CACHE_CONTROL).toBe('no-store');
    const lower = Object.fromEntries(
      Object.entries(SECURITY_HEADERS).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const { 'content-security-policy': _csp, ...rest } = EXPECTED;
    expect(_csp).toBeDefined();
    expect(lower).toEqual(rest);
  });
});

describe('TASK-0008: Vite dev server (import.meta.env.DEV)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('omits only the CSP under vite dev; the other headers are still sent', async () => {
    vi.stubEnv('DEV', true);

    const res = await app.request(
      'http://localhost:5173/',
      {},
      productionEnv({ ENVIRONMENT: 'local' }),
    );

    expect(res.headers.get('content-security-policy')).toBeNull();
    for (const [name, value] of Object.entries(EXPECTED)) {
      if (name !== 'content-security-policy') expect(res.headers.get(name), name).toBe(value);
    }
  });

  it('the csp option overrides the default either way', async () => {
    vi.stubEnv('DEV', false);
    const off = new Hono<{ Bindings: Env }>();
    off.use('*', securityHeaders({ csp: false }));
    off.get('/', (c) => c.text('ok'));
    expect((await off.request('/')).headers.get('content-security-policy')).toBeNull();

    vi.stubEnv('DEV', true);
    const on = new Hono<{ Bindings: Env }>();
    on.use('*', securityHeaders({ csp: true }));
    on.get('/', (c) => c.text('ok'));
    expect((await on.request('/')).headers.get('content-security-policy')).toBe(
      EXPECTED['content-security-policy'],
    );
  });
});
