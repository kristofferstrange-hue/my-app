// Local development seed (TASK-0005). LOCAL ONLY: used by `npm run db:seed:local`
// (scripts/seed-local.mjs), which refuses to touch a remote database.
//
// Self-contained on purpose (no imports, erasable TypeScript only): Node runs this file directly
// with type stripping, and the Workers test pool imports it too. Only WebCrypto is used.
//
// The hash format follows ADR-0001: pbkdf2-sha256$<iterations>$<salt_b64>$<hash_b64>, with
// input key HMAC-SHA256(PIN_PEPPER, pin), 16-byte salt, 32-byte derived key, standard base64.
// ENH-0002's verifyPin must accept exactly this format (iterations are read from the hash).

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

/** Local only; the production value is tuned in ENH-0002. */
export const SEED_PIN_ITERATIONS = 10_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export async function hashPinForSeed(
  pin: string,
  pepper: string,
  salt: Uint8Array,
  iterations = SEED_PIN_ITERATIONS,
): Promise<string> {
  const enc = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const peppered = await crypto.subtle.sign('HMAC', hmacKey, enc.encode(pin));
  const baseKey = await crypto.subtle.importKey('raw', peppered, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    256,
  );
  return `pbkdf2-sha256$${iterations}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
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
