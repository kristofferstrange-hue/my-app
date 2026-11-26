import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

/**
 * Session tokens and the `sid` cookie (ADR-0001). The browser holds a 32-byte random token;
 * D1 holds only its SHA-256 (lowercase hex), so a database leak does not leak live sessions.
 */
export const SESSION_COOKIE = 'sid';
/** Sliding expiry. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Refresh the expiry at most once a day, to save D1 writes. */
export const SESSION_REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 random bytes, base64url without padding (43 characters). */
export function newSessionToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** Lowercase hex SHA-256 of the token: the `sessions.token_hash` value. */
export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** The token from the request cookie, or null when absent or not shaped like one of ours. */
export function readSessionToken(c: Context): string | null {
  const token = getCookie(c, SESSION_COOKIE);
  return token && TOKEN_SHAPE.test(token) ? token : null;
}

/** `sid=<token>; Max-Age=30d; Path=/; HttpOnly; Secure; SameSite=Lax`. */
export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'Lax' });
}

export function sessionExpiry(now: Date): Date {
  return new Date(now.getTime() + SESSION_TTL_MS);
}
