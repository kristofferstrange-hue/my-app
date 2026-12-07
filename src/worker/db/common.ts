// Shared helpers for the D1 repositories (TASK-0005). Plain SQL, no ORM (ADR-0001).

import type { Locale } from '../../shared/i18n/locales';

export type Role = 'learner' | 'admin';
/** `users.language` / `account_requests.language`; the CHECK in migration 0005 matches LOCALES. */
export type Language = Locale;

/** ISO-8601 UTC timestamp as stored in every `*_at` column. Fixed width, so it sorts as text. */
export function toIso(date: Date): string {
  return date.toISOString();
}

/**
 * Usernames are stored lowercase (ADR-0001). Validation of the allowed characters is the
 * job of the shared Zod schema; the schema CHECK constraint is the last line of defence.
 */
export function normalizeUsername(username: string): string {
  return username.toLowerCase();
}

/** Thrown when a username is already used by a user (or, for requests, by a pending request). */
export class UsernameTakenError extends Error {
  constructor(username: string) {
    super(`username taken: ${username}`);
    this.name = 'UsernameTakenError';
  }
}

export function isUniqueViolation(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes('UNIQUE constraint failed');
}
