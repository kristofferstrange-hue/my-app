import {
  MAX_PIN_HASH_ITERATIONS,
  PIN_HASH_BYTES,
  PIN_SALT_BYTES,
  derivePinBits,
  hashPinWithSalt,
  parsePinHash,
} from './pin-hash';

/**
 * PIN hashing for the Worker (ADR-0001, ENH-0002). The hash itself is in `pin-hash.ts`, shared
 * with the local seed; this module adds the iteration setting, constant-time verification, the
 * dummy verify for unknown usernames and the rehash decision.
 */

/**
 * Used when `PBKDF2_ITERATIONS` is missing or invalid. Low enough to stay inside the 10 ms
 * free-tier CPU budget (ENH-0002 measures the real number on staging, candidates 10k..100k).
 */
export const DEFAULT_PBKDF2_ITERATIONS = 10_000;

/**
 * The iteration count for new hashes, from the `PBKDF2_ITERATIONS` var (wrangler.jsonc, per
 * environment). Must be an integer 1..100,000 (the Workers cap); anything else logs an error
 * and falls back to the default, so a typo can never make login exceed the PBKDF2 cap.
 */
export function pinIterations(env: { PBKDF2_ITERATIONS?: unknown }): number {
  const raw = env.PBKDF2_ITERATIONS;
  if (raw === undefined || raw === null || raw === '') return DEFAULT_PBKDF2_ITERATIONS;
  const text = String(raw).trim();
  const value = Number(text);
  if (/^[1-9][0-9]*$/.test(text) && value <= MAX_PIN_HASH_ITERATIONS) return value;
  console.error(
    `PBKDF2_ITERATIONS=${JSON.stringify(raw)} is invalid (need an integer 1..${MAX_PIN_HASH_ITERATIONS}); using ${DEFAULT_PBKDF2_ITERATIONS}`,
  );
  return DEFAULT_PBKDF2_ITERATIONS;
}

/** New hash with a fresh random 16-byte salt. */
export function hashPin(pin: string, pepper: string, iterations: number): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(PIN_SALT_BYTES));
  return hashPinWithSalt(pin, pepper, salt, iterations);
}

/** Constant-time comparison of two equal-length byte arrays (length is not secret: 32). */
export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: ArrayBufferView, b: ArrayBufferView) => boolean;
  };
  if (typeof subtle.timingSafeEqual === 'function') return subtle.timingSafeEqual(a, b);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] as number) ^ (b[i] as number);
  return diff === 0;
}

export interface VerifyResult {
  ok: boolean;
  /** True when `ok` and the stored hash uses fewer iterations than `currentIterations`. */
  needsRehash: boolean;
}

const DUMMY_SALT = new Uint8Array(PIN_SALT_BYTES);
const DUMMY_HASH = new Uint8Array(PIN_HASH_BYTES);

/**
 * Runs the same PBKDF2 work as a real verify and always fails. Used for unknown usernames and
 * unparsable stored hashes, so the response time does not reveal whether a username exists.
 */
export async function dummyVerify(pin: string, pepper: string, iterations: number): Promise<false> {
  const bits = await derivePinBits(pin, pepper, DUMMY_SALT, iterations);
  bytesEqual(bits, DUMMY_HASH);
  return false;
}

/**
 * Checks `pin` against a stored hash. Strict parsing (see `parsePinHash`): a malformed hash is
 * a mismatch, and still costs one PBKDF2 at `currentIterations`.
 */
export async function verifyPin(
  pin: string,
  pepper: string,
  stored: string,
  currentIterations: number,
): Promise<VerifyResult> {
  const parsed = parsePinHash(stored);
  if (!parsed) {
    await dummyVerify(pin, pepper, currentIterations);
    return { ok: false, needsRehash: false };
  }
  const bits = await derivePinBits(pin, pepper, parsed.salt, parsed.iterations);
  const ok = bytesEqual(bits, parsed.hash);
  return { ok, needsRehash: ok && parsed.iterations < currentIterations };
}
