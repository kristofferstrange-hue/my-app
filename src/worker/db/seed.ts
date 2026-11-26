// Local development seed (TASK-0005). LOCAL ONLY: used by `npm run db:seed:local`
// (scripts/seed-local.mjs), which refuses to touch a remote database.
//
// Erasable TypeScript only: Node runs this file directly with type stripping, and the Workers
// test pool imports it too. The only import is the shared PIN hash core, which is itself
// self-contained (WebCrypto only), so the seed and the login route hash PINs with the SAME code
// (ENH-0002). Keep the `.ts` extension in the import: Node needs it.
import { hashPinWithSalt } from '../auth/pin-hash.ts';

export interface SeedUser {
  username: string;
  pin: string;
  role: 'learner' | 'admin';
  language: 'en' | 'nb';
}

/** Documented test accounts (docs/development.md). Not secrets: they only exist in local D1. */
export const SEED_USERS: readonly SeedUser[] = [
  { username: 'admin', pin: '123456', role: 'admin', language: 'en' },
  { username: 'learner', pin: '1234', role: 'learner', language: 'en' },
];

/**
 * Local only. When the Worker's PBKDF2_ITERATIONS (wrangler.jsonc) is higher, the first
 * successful login rehashes the PIN at the current count (ENH-0002).
 */
export const SEED_PIN_ITERATIONS = 10_000;

/** Hashes like the login route does (same implementation), at the seed iteration count. */
export function hashPinForSeed(
  pin: string,
  pepper: string,
  salt: Uint8Array,
  iterations = SEED_PIN_ITERATIONS,
): Promise<string> {
  return hashPinWithSalt(pin, pepper, salt, iterations);
}

const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * SQL statements that create or reset the seed users (upsert on username: re-running resets
 * their PIN, role and language) and clear their login locks. Idempotent.
 */
export async function buildSeedStatements(pepper: string, now = new Date()): Promise<string[]> {
  if (!pepper) throw new Error('PIN_PEPPER is empty');
  const ts = sqlText(now.toISOString());
  const statements: string[] = [];
  for (const user of SEED_USERS) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await hashPinForSeed(user.pin, pepper, salt);
    statements.push(
      `INSERT INTO users (username, pin_hash, role, language, created_at, updated_at) ` +
        `VALUES (${sqlText(user.username)}, ${sqlText(hash)}, ${sqlText(user.role)}, ` +
        `${sqlText(user.language)}, ${ts}, ${ts}) ` +
        `ON CONFLICT (username) DO UPDATE SET pin_hash = excluded.pin_hash, ` +
        `role = excluded.role, language = excluded.language, updated_at = excluded.updated_at;`,
      `DELETE FROM login_attempts WHERE key = ${sqlText(`u:${user.username}`)};`,
    );
  }
  return statements;
}
