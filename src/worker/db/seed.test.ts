import { beforeEach, describe, expect, it } from 'vitest';
import { SEED_USERS, buildSeedStatements, hashPinForSeed } from './seed';
import { recordFailure, getAttempts } from './loginAttempts';
import { findUserByUsername, listUsers } from './users';
import { db, resetDb } from './test-helpers';

const PEPPER = 'test-pepper';

async function runSeed(pepper = PEPPER) {
  const d = db();
  await d.batch((await buildSeedStatements(pepper)).map((sql) => d.prepare(sql)));
}

/** Independent re-implementation of the ADR-0001 check, so the seed format is pinned down. */
async function verify(pin: string, pepper: string, stored: string): Promise<boolean> {
  const [algo, iter, saltB64, hashB64] = stored.split('$');
  if (algo !== 'pbkdf2-sha256' || !iter || !saltB64 || !hashB64) return false;
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  return (await hashPinForSeed(pin, pepper, salt, Number(iter))) === stored;
}

beforeEach(resetDb);

describe('local seed', () => {
  it('documents one admin (6-digit PIN) and one learner', () => {
    expect(SEED_USERS.map((u) => [u.username, u.role])).toEqual([
      ['admin', 'admin'],
      ['learner', 'learner'],
    ]);
    expect(SEED_USERS.find((u) => u.role === 'admin')?.pin).toMatch(/^\d{6,8}$/);
    expect(SEED_USERS.find((u) => u.role === 'learner')?.pin).toMatch(/^\d{4,8}$/);
  });

  it('hashes with the ADR-0001 format, salted and peppered', async () => {
    const salt = new Uint8Array(16).fill(7);
    const hash = await hashPinForSeed('1234', PEPPER, salt, 1000);
    expect(hash).toMatch(/^pbkdf2-sha256\$1000\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/);
    expect(await hashPinForSeed('1234', PEPPER, salt, 1000)).toBe(hash);
    expect(await hashPinForSeed('1234', 'other', salt, 1000)).not.toBe(hash);
    expect(await hashPinForSeed('1235', PEPPER, salt, 1000)).not.toBe(hash);
  });

  it('creates the seed users with verifiable PIN hashes and no plain PIN', async () => {
    await runSeed();
    const users = await listUsers(db());
    expect(users.map((u) => [u.username, u.role, u.language])).toEqual([
      ['admin', 'admin', 'en'],
      ['learner', 'learner', 'en'],
    ]);
    for (const seed of SEED_USERS) {
      const user = users.find((u) => u.username === seed.username)!;
      expect(user.pinHash).not.toContain(seed.pin);
      expect(await verify(seed.pin, PEPPER, user.pinHash)).toBe(true);
      expect(await verify('999999', PEPPER, user.pinHash)).toBe(false);
    }
  });

  it('is idempotent: re-running resets PIN, role and login lock', async () => {
    await runSeed();
    const d = db();
    await d
      .prepare(
        `UPDATE users SET role = 'learner', pin_hash = 'pbkdf2-sha256$x' WHERE username = 'admin'`,
      )
      .run();
    await recordFailure(d, 'u:admin', { limit: 1, windowMs: 60_000, lockMs: 60_000 });

    await runSeed();

    expect(await listUsers(d)).toHaveLength(2);
    const admin = await findUserByUsername(d, 'admin');
    expect(admin?.role).toBe('admin');
    expect(await verify('123456', PEPPER, admin!.pinHash)).toBe(true);
    expect(await getAttempts(d, 'u:admin')).toBeNull();
  });

  it('refuses an empty pepper', async () => {
    await expect(buildSeedStatements('')).rejects.toThrow(/PIN_PEPPER/);
  });
});
