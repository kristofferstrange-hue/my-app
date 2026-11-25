import { Hono } from 'hono';
import type { HealthDegraded, HealthOk } from '../../shared/health';
import { APP_VERSION } from '../../shared/version';

/**
 * `GET /api/health`: liveness + D1 check used by smoke tests after every deploy.
 * Runs a real `SELECT 1` against the `DB` binding. No auth, no data, read-only.
 */
export const health = new Hono<{ Bindings: Env }>();

health.get('/', async (c) => {
  try {
    const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    if (row?.ok !== 1) throw new Error('unexpected SELECT 1 result');
  } catch (err) {
    console.error('health: D1 check failed', err);
    return c.json<HealthDegraded>({ status: 'degraded', db: 'error' }, 503);
  }
  return c.json<HealthOk>({ status: 'ok', db: 'ok', version: APP_VERSION });
});
