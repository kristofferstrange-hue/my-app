import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

// Proves the Workers test pool, the D1 binding and the migrations setup are wired up.
describe('worker (placeholder)', () => {
  it('answers unknown /api routes with a JSON 404', async () => {
    const res = await exports.default.fetch('http://example.com/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND' } });
  });

  it('has a working local D1 binding', async () => {
    const row = await env.DB.prepare('SELECT 1 AS one').first<{ one: number }>();
    expect(row?.one).toBe(1);
  });
});
