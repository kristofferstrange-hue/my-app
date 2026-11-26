import { describe, expect, it, vi } from 'vitest';
import { hashPinForSeed, SEED_PIN_ITERATIONS } from '../db/seed';
import {
  DEFAULT_PBKDF2_ITERATIONS,
  bytesEqual,
  dummyVerify,
  hashPin,
  pinIterations,
  verifyPin,
} from './pin';
import { parsePinHash, toBase64 } from './pin-hash';

const PEPPER = 'test-pepper';
const FORMAT = /^pbkdf2-sha256\$(\d+)\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/;

describe('hashPin', () => {
  it('uses the ADR-0001 format with the given iterations', async () => {
    const hash = await hashPin('1234', PEPPER, 1000);
    expect(hash).toMatch(FORMAT);
    expect(hash.split('$')[1]).toBe('1000');
    expect(hash).not.toContain('1234');
  });

  it('salts: the same PIN twice gives different hashes that both verify', async () => {
    const a = await hashPin('1234', PEPPER, 1000);
    const b = await hashPin('1234', PEPPER, 1000);
    expect(a).not.toBe(b);
    expect((await verifyPin('1234', PEPPER, a, 1000)).ok).toBe(true);
    expect((await verifyPin('1234', PEPPER, b, 1000)).ok).toBe(true);
  });
});

describe('verifyPin', () => {
  it('accepts the right PIN and rejects a wrong one', async () => {
    const hash = await hashPin('482913', PEPPER, 1000);
    expect(await verifyPin('482913', PEPPER, hash, 1000)).toEqual({ ok: true, needsRehash: false });
    expect(await verifyPin('482914', PEPPER, hash, 1000)).toEqual({
      ok: false,
      needsRehash: false,
    });
  });

  it('a different pepper does not verify', async () => {
    const hash = await hashPin('1234', PEPPER, 1000);
    expect((await verifyPin('1234', 'other-pepper', hash, 1000)).ok).toBe(false);
  });

  it('verifies a hash made by the local seed (one shared implementation)', async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const seeded = await hashPinForSeed('1234', PEPPER, salt);
    expect(seeded.split('$')[1]).toBe(String(SEED_PIN_ITERATIONS));
    expect((await verifyPin('1234', PEPPER, seeded, SEED_PIN_ITERATIONS)).ok).toBe(true);
  });

  it('asks for a rehash only on success with fewer iterations than the current setting', async () => {
    const old = await hashPin('1234', PEPPER, 1000);
    expect(await verifyPin('1234', PEPPER, old, 2000)).toEqual({ ok: true, needsRehash: true });
    expect(await verifyPin('9999', PEPPER, old, 2000)).toEqual({ ok: false, needsRehash: false });
    expect(await verifyPin('1234', PEPPER, old, 1000)).toEqual({ ok: true, needsRehash: false });
    // More iterations than the current setting: keep it (never downgrade).
    expect(await verifyPin('1234', PEPPER, old, 500)).toEqual({ ok: true, needsRehash: false });
  });

  it('treats every malformed stored hash as a mismatch', async () => {
    const good = await hashPin('1234', PEPPER, 1000);
    const [, , salt, hash] = good.split('$') as [string, string, string, string];
    const shortSalt = toBase64(new Uint8Array(8));
    const malformed = [
      '',
      'plain1234',
      `pbkdf2-sha256$1000$${salt}`,
      `${good}$extra`,
      `PBKDF2-SHA256$1000$${salt}$${hash}`,
      `pbkdf2-sha512$1000$${salt}$${hash}`,
      `pbkdf2-sha256$0$${salt}$${hash}`,
      `pbkdf2-sha256$-1000$${salt}$${hash}`,
      `pbkdf2-sha256$01000$${salt}$${hash}`,
      `pbkdf2-sha256$1000.0$${salt}$${hash}`,
      `pbkdf2-sha256$1e3$${salt}$${hash}`,
      `pbkdf2-sha256$100001$${salt}$${hash}`,
      `pbkdf2-sha256$ 1000$${salt}$${hash}`,
      `pbkdf2-sha256$1000$${shortSalt}$${hash}`,
      `pbkdf2-sha256$1000$${salt}$${shortSalt}`,
      `pbkdf2-sha256$1000$${salt.replace(/=+$/, '')}$${hash}`,
      `pbkdf2-sha256$1000$${salt}$${hash.replace('=', '')}`,
      `pbkdf2-sha256$1000$${salt.replace(/[A-Za-z]/, '-')}$${hash}`,
      'pbkdf2-sha256$1$c2FsdA==$aGFzaA==',
    ];
    for (const stored of malformed) {
      expect(parsePinHash(stored), stored).toBeNull();
      expect(await verifyPin('1234', PEPPER, stored, 1000), stored).toEqual({
        ok: false,
        needsRehash: false,
      });
    }
    // The control case parses.
    expect(parsePinHash(good)?.iterations).toBe(1000);
  });

  it('accepts the Workers maximum of 100,000 iterations in a stored hash', () => {
    const salt = toBase64(new Uint8Array(16));
    const hash = toBase64(new Uint8Array(32));
    expect(parsePinHash(`pbkdf2-sha256$100000$${salt}$${hash}`)?.iterations).toBe(100_000);
  });

  it('runs one PBKDF2 for a malformed hash too (equal work, no shortcut)', async () => {
    const spy = vi.spyOn(crypto.subtle, 'deriveBits');
    await verifyPin('1234', PEPPER, 'garbage', 1000);
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0]?.[0] as { iterations: number }).iterations).toBe(1000);
    spy.mockRestore();
  });
});

describe('dummyVerify', () => {
  it('does one PBKDF2 at the current iterations and always fails', async () => {
    const spy = vi.spyOn(crypto.subtle, 'deriveBits');
    expect(await dummyVerify('1234', PEPPER, 1500)).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0]?.[0] as { iterations: number }).iterations).toBe(1500);
    spy.mockRestore();
  });
});

describe('bytesEqual', () => {
  it('compares contents and lengths', () => {
    expect(bytesEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(bytesEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(bytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);
  });
});

describe('pinIterations (PBKDF2_ITERATIONS var)', () => {
  it('reads a valid integer 1..100000', () => {
    expect(pinIterations({ PBKDF2_ITERATIONS: '20000' })).toBe(20_000);
    expect(pinIterations({ PBKDF2_ITERATIONS: 50_000 })).toBe(50_000);
    expect(pinIterations({ PBKDF2_ITERATIONS: '100000' })).toBe(100_000);
  });

  it('falls back to the safe default when missing', () => {
    expect(pinIterations({})).toBe(DEFAULT_PBKDF2_ITERATIONS);
    expect(pinIterations({ PBKDF2_ITERATIONS: '' })).toBe(DEFAULT_PBKDF2_ITERATIONS);
  });

  it('falls back to the default and logs when invalid', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const bad of ['0', '-5', '100001', '1e4', '12.5', 'abc', '0100']) {
      expect(pinIterations({ PBKDF2_ITERATIONS: bad }), bad).toBe(DEFAULT_PBKDF2_ITERATIONS);
    }
    expect(log).toHaveBeenCalledTimes(7);
    log.mockRestore();
  });

  it('the default is inside the Workers cap', () => {
    expect(DEFAULT_PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(10_000);
    expect(DEFAULT_PBKDF2_ITERATIONS).toBeLessThanOrEqual(100_000);
  });
});
