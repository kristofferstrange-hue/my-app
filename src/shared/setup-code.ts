/**
 * One-time admin setup codes (ADR-0003, TASK-0013). Shared by the Worker (`POST /api/setup`),
 * the `/setup` page (UX check only) and `scripts/admin-code.mjs` (generation).
 *
 * Erasable TypeScript only and no imports: Node runs this file directly with type stripping
 * (`node --experimental-strip-types`), and the Worker and the browser bundle it. Uses only
 * WebCrypto (`globalThis.crypto`), which Node 22, workerd and browsers all have.
 *
 * - A code is 12 characters of Crockford base32 (60 random bits), shown as `XXXX-XXXX-XXXX`.
 * - Input is case-insensitive and ignores dashes and spaces. As Crockford base32 defines,
 *   `O` is read as `0`, and `I` and `L` are read as `1` (generated codes never contain them).
 * - Only `hashSetupCode(code)` is stored: lowercase hex SHA-256 of the normalised code
 *   (upper case, no dashes), which is what `admin_setup_codes.code_hash` expects.
 */

/** Crockford base32: digits and letters without I, L, O, U. Index = 5-bit value. */
export const SETUP_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Characters in a code, without dashes (12 x 5 bits = 60 bits). */
export const SETUP_CODE_LENGTH = 12;
/** Characters per dash-separated group in the displayed form. */
export const SETUP_CODE_GROUP = 4;
/** Length of the displayed form `XXXX-XXXX-XXXX`. */
export const SETUP_CODE_DISPLAY_LENGTH = 14;
/** A code lives 24 hours (ADR-0003). */
export const SETUP_CODE_TTL_MS = 24 * 60 * 60 * 1000;
/** `admin_setup_codes.purpose` values. TASK-0013 only redeems `bootstrap`. */
export const SETUP_CODE_PURPOSES = ['bootstrap', 'recovery'] as const;
export type SetupCodePurpose = (typeof SETUP_CODE_PURPOSES)[number];

const NORMALIZED_PATTERN = /^[0-9A-HJKMNP-TV-Z]{12}$/;

/** Something that fills a byte array with random bytes, like `crypto.getRandomValues`. */
export type RandomFill = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;

const defaultRandom: RandomFill = (bytes) => crypto.getRandomValues(bytes);

/**
 * A new random code in display form, e.g. `7K3M-Q9TX-B2HD`. Each character takes the low 5
 * bits of one random byte (256 is a multiple of 32, so every character is equally likely).
 */
export function generateSetupCode(random: RandomFill = defaultRandom): string {
  const bytes = random(new Uint8Array(SETUP_CODE_LENGTH));
  let raw = '';
  for (const byte of bytes) raw += SETUP_CODE_ALPHABET[byte & 31];
  return formatSetupCode(raw);
}

/**
 * The canonical form (12 upper-case Crockford characters, no dashes) of what someone typed, or
 * null when it cannot be a code. Accepts any case, dashes, spaces (also non-breaking), and the
 * Crockford look-alikes O -> 0 and I/L -> 1. Never throws, whatever `input` is.
 */
export function normalizeSetupCode(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 64) return null;
  const canonical = input
    .replace(/[\s\-‐-―]/g, '')
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return NORMALIZED_PATTERN.test(canonical) ? canonical : null;
}

/** True when `input` normalises to a well-formed code (says nothing about whether it is live). */
export function isWellFormedSetupCode(input: unknown): boolean {
  return normalizeSetupCode(input) !== null;
}

/** `XXXX-XXXX-XXXX` from any accepted input. Throws if `input` is not a well-formed code. */
export function formatSetupCode(input: string): string {
  const code = normalizeSetupCode(input);
  if (!code) throw new Error('not a setup code');
  return [code.slice(0, 4), code.slice(4, 8), code.slice(8, 12)].join('-');
}

/**
 * The value stored in `admin_setup_codes.code_hash`: lowercase hex SHA-256 of the normalised
 * code. Accepts any input form (`7k3m q9tx b2hd` and `7K3M-Q9TX-B2HD` hash the same).
 * Throws if `input` is not a well-formed code.
 */
export async function hashSetupCode(input: string): Promise<string> {
  const code = normalizeSetupCode(input);
  if (!code) throw new Error('not a setup code');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `expires_at` for a code created at `now` (ISO-8601 UTC, like every `*_at` column). */
export function setupCodeExpiry(now: Date): string {
  return new Date(now.getTime() + SETUP_CODE_TTL_MS).toISOString();
}
