import { test, expect } from './fixtures';

/**
 * Routing contract of the single Worker (TASK-0002, ADR-0001):
 * unknown SPA paths serve index.html, unknown /api paths return a JSON 404.
 * Read-only, so it is safe against any target.
 */

test.describe('routing', () => {
  test('unknown SPA path falls back to index.html', async ({ gotoApp }) => {
    const response = await gotoApp('/this/path/does-not-exist');
    expect(response.headers()['content-type'] ?? '').toContain('text/html');
  });

  test('unknown /api path returns JSON 404 NOT_FOUND', async ({ request }) => {
    const response = await request.get('/api/this-route-does-not-exist');

    expect(response.status()).toBe(404);
    expect(response.headers()['content-type'] ?? '').toContain('application/json');
    expect(await response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
});
