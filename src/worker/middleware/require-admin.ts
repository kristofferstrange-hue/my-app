import type { MiddlewareHandler } from 'hono';
import { apiError } from '../http/errors';
import type { AppEnv } from '../types';

/**
 * Guards admin routes (ADR-0001 "Authorization", ENH-0007). Use after `sessionLoader`.
 * `401 AUTH_REQUIRED` when nobody is signed in, `403 FORBIDDEN` for a signed-in learner.
 * Every admin endpoint is checked here on the server, never only in the UI.
 */
export function requireAdmin(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.var.user;
    if (!user) return apiError(c, 401, 'AUTH_REQUIRED');
    if (user.role !== 'admin') return apiError(c, 403, 'FORBIDDEN');
    return next();
  };
}
