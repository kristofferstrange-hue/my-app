import type { MiddlewareHandler } from 'hono';
import { findValidSession, refreshSession } from '../db/sessions';
import {
  SESSION_REFRESH_AFTER_MS,
  clearSessionCookie,
  hashSessionToken,
  readSessionToken,
  sessionExpiry,
  setSessionCookie,
} from '../auth/session';
import { apiError } from '../http/errors';
import type { AppEnv } from '../types';

/**
 * Loads the signed-in user from the `sid` cookie into `c.var.user` (or null). Sliding expiry:
 * a session older than a day since its last refresh gets 30 more days (one D1 write per day).
 * An unknown or expired cookie is cleared.
 */
export function sessionLoader(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set('user', null);
    c.set('sessionTokenHash', null);
    const token = readSessionToken(c);
    if (token) {
      const now = c.var.now();
      const tokenHash = await hashSessionToken(token);
      const found = await findValidSession(c.env.DB, tokenHash, now);
      if (found) {
        c.set('user', found.user);
        c.set('sessionTokenHash', tokenHash);
        const refreshedAt = new Date(found.session.refreshedAt).getTime();
        if (now.getTime() - refreshedAt >= SESSION_REFRESH_AFTER_MS) {
          await refreshSession(c.env.DB, tokenHash, sessionExpiry(now), now);
          setSessionCookie(c, token);
        }
      } else {
        clearSessionCookie(c);
      }
    }
    return next();
  };
}

/** `401 AUTH_REQUIRED` unless a user is signed in. Use after `sessionLoader`. */
export function requireUser(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!c.var.user) return apiError(c, 401, 'AUTH_REQUIRED');
    return next();
  };
}
