import { test, expect } from '../fixtures';
import { baseUrl, isLocalTarget } from '../helpers/env';

/**
 * BUG-0002: plain http:// is redirected to https:// on staging and production.
 * Read-only (GET only, redirects are not followed), so it is safe against production.
 * Skipped against local targets, which run over http by design (ENVIRONMENT=local).
 */

test.describe('https redirect', () => {
  test.skip(isLocalTarget(), 'local targets are served over http on purpose');

  for (const path of ['/', '/api/health']) {
    test(`http://<host>${path} answers 301 to https`, { tag: '@smoke' }, async ({ request }) => {
      const target = new URL(baseUrl());
      const httpUrl = `http://${target.host}${path}`;

      const response = await request.get(httpUrl, { maxRedirects: 0 });

      expect(response.status(), `GET ${httpUrl}`).toBe(301);
      expect(response.headers()['location']).toBe(`https://${target.host}${path}`);
    });
  }
});
