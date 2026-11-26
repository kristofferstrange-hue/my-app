// The ONE PIN hash implementation (ADR-0001, format locked in TASK-0005). Used by the login
// route (`./pin.ts`) and by the local seed (`../db/seed.ts`, run directly by Node with type
// stripping), so this file must stay self-contained: no imports, erasable TypeScript only,
// WebCrypto only.
//
// Format: pbkdf2-sha256$<iterations>$<salt_b64>$<hash_b64>
//   key  = HMAC-SHA256(utf8 PIN_PEPPER, utf8 pin)
//   hash = PBKDF2-SHA256(key, salt, iterations), 32 bytes
//   salt = 16 random bytes; standard base64 with padding.

export const PIN_HASH_ALGORITHM = 'pbkdf2-sha256';
/** Workers refuse PBKDF2 above 100,000 iterations. */
export const MAX_PIN_HASH_ITERATIONS = 100_000;
export const PIN_SALT_BYTES = 16;
export const PIN_HASH_BYTES = 32;

export interface ParsedPinHash {
  iterations: number;
  salt: Uint8Array;
  hash: Uint8Array;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Strict standard base64 (with padding). Returns null for anything else. */
export function fromBase64(text: string): Uint8Array | null {
  if (text === '' || !BASE64.test(text)) return null;
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** PBKDF2-SHA256 over HMAC-SHA256(pepper, pin). Returns the 32 derived bytes. */
export async function derivePinBits(
  pin: string,
  pepper: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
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
    PIN_HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

/** Hashes `pin` with the given salt. Callers pass 16 random bytes (see `hashPin` in pin.ts). */
export async function hashPinWithSalt(
  pin: string,
  pepper: string,
  salt: Uint8Array,
  iterations: number,
): Promise<string> {
  const bits = await derivePinBits(pin, pepper, salt, iterations);
  return `${PIN_HASH_ALGORITHM}$${iterations}$${toBase64(salt)}$${toBase64(bits)}`;
}

/**
 * Strict parser: exactly 4 parts, the exact algorithm tag, integer iterations 1..100,000
 * without sign or leading zeros, a 16-byte salt and a 32-byte hash in strict base64.
 * Anything else returns null, and the caller treats it as a mismatch.
 */
export function parsePinHash(stored: string): ParsedPinHash | null {
  const parts = stored.split('$');
  if (parts.length !== 4) return null;
  const [algorithm, iterText, saltText, hashText] = parts as [string, string, string, string];
  if (algorithm !== PIN_HASH_ALGORITHM) return null;
  if (!/^[1-9][0-9]{0,5}$/.test(iterText)) return null;
  const iterations = Number(iterText);
  if (iterations > MAX_PIN_HASH_ITERATIONS) return null;
  const salt = fromBase64(saltText);
  const hash = fromBase64(hashText);
  if (!salt || salt.length !== PIN_SALT_BYTES) return null;
  if (!hash || hash.length !== PIN_HASH_BYTES) return null;
  return { iterations, salt, hash };
}
