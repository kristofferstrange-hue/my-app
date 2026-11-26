import { Hono } from 'hono';
import type { MeResponse } from '../../shared/auth';
import { toPublicUser } from '../db/users';
import { requireUser } from '../middleware/session';
import type { AppEnv } from '../types';

/** `GET /api/me`: the signed-in user (ENH-0002). `PATCH /api/me` follows in ENH-0005. */
export const me = new Hono<AppEnv>();

me.use('*', requireUser());

me.get('/', (c) => {
  // requireUser guarantees a user; toPublicUser drops the PIN hash.
  return c.json<MeResponse>({ user: toPublicUser(c.var.user!) });
});
