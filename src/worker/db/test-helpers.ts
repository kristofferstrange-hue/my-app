// Test-only helpers for the D1 repository integration tests (Vitest "worker" project).
import { env } from 'cloudflare:workers';
import type { Role } from './common';
import { createUser, type User } from './users';

export const db = (): D1Database => env.DB;

/** A syntactically valid stored hash. Real hashing is ENH-0002's job. */
export const FAKE_PIN_HASH = 'pbkdf2-sha256$1$c2FsdA==$aGFzaA==';

/** 64 lowercase hex chars, as the auth layer stores sha256(token). */
export function fakeTokenHash(seed: number): string {
  return seed.toString(16).padStart(64, '0');
}

const TABLES = [
  'user_rewards',
  'app_results',
  'app_progress',
  'sessions',
  'login_attempts',
  'account_requests',
  'admin_setup_codes',
  'users',
];

/** Empties every table, so each test starts from a known state. */
export async function resetDb(): Promise<void> {
  const d = db();
  await d.batch(TABLES.map((t) => d.prepare(`DELETE FROM ${t}`)));
}

export function makeUser(username: string, role: Role = 'learner'): Promise<User> {
  return createUser(db(), { username, pinHash: FAKE_PIN_HASH, role });
}
