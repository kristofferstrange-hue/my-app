import { test, expect } from '../fixtures';
import { EXPECTED_CSP, EXPECTED_SECURITY_HEADERS, isViteDevServer } from '../helpers/security';

/**
 * TASK-0008: security headers on the deployed site. Read-only, safe against production.
 * The CSP is checked everywhere except the Vite dev server, which omits it on purpose.
 */

test.describe('security headers', () => {
  for (const path of ['/', '/api/health']) {
    test(`${path} sends the security headers`, { tag: '@smoke' }, async ({ request, baseURL }) => {
      const response = await request.get(path);
      const headers = response.headers();

      expect(response.status(), `GET ${path}`).toBe(200);
      for (const [name, value] of Object.entries(EXPECTED_SECURITY_HEADERS)) {
        expect(headers[name], `${path}: ${name}`).toBe(value);
      }
      if (isViteDevServer(baseURL)) {
        expect(headers['content-security-policy'], 'no CSP under vite dev').toBeUndefined();
      } else {
        expect(headers['content-security-policy'], `${path}: CSP`).toBe(EXPECTED_CSP);
      }
      if (path.startsWith('/api/')) {
        expect(headers['cache-control'], `${path}: cache-control`).toBe('no-store');
      }
    });
  }
});
