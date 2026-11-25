import { beforeEach, describe, expect, it } from 'vitest';
import {
  type AttemptPolicy,
  clearAttempts,
  getAttempts,
  lockedUntil,
  purgeStaleAttempts,
  recordFailure,
} from './loginAttempts';
import { db, resetDb } from './test-helpers';

const MIN = 60 * 1000;
const T0 = new Date('2026-11-25T10:00:00.000Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const POLICY: AttemptPolicy = { limit: 5, windowMs: 15 * MIN, lockMs: 15 * MIN };

beforeEach(resetDb);

describe('login attempts repository', () => {
  it('counts failures and locks at the limit', async () => {
    for (let i = 1; i <= 4; i++) {
      const state = await recordFailure(db(), 'u:ola', POLICY, at(i * MIN));
      expect(state).toEqual({
        key: 'u:ola',
        count: i,
        windowStart: at(MIN).toISOString(),
        lockedUntil: null,
      });
      expect(lockedUntil(state, at(i * MIN))).toBeNull();
    }
    const fifth = await recordFailure(db(), 'u:ola', POLICY, at(5 * MIN));
    expect(fifth.count).toBe(5);
    expect(fifth.lockedUntil).toBe(at(20 * MIN).toISOString());
    expect(lockedUntil(fifth, at(10 * MIN))).toEqual(at(20 * MIN));
    expect(lockedUntil(fifth, at(20 * MIN))).toBeNull();
    expect(await getAttempts(db(), 'u:ola')).toEqual(fifth);
  });

  it('does not extend an active lock on further failures', async () => {
    for (let i = 0; i < 5; i++) await recordFailure(db(), 'u:ola', POLICY, at(i * MIN));
    const during = await recordFailure(db(), 'u:ola', POLICY, at(10 * MIN));
    expect(during.count).toBe(6);
    expect(during.lockedUntil).toBe(at(19 * MIN).toISOString());
  });

  it('starts a new window once the old one has passed', async () => {
    for (let i = 0; i < 3; i++) await recordFailure(db(), 'u:ola', POLICY, at(i * MIN));
    const state = await recordFailure(db(), 'u:ola', POLICY, at(16 * MIN));
    expect(state).toEqual({
      key: 'u:ola',
      count: 1,
      windowStart: at(16 * MIN).toISOString(),
      lockedUntil: null,
    });
  });

  it('clears the lock and counter after the lock has expired and the window restarted', async () => {
    for (let i = 0; i < 5; i++) await recordFailure(db(), 'u:ola', POLICY, at(i * MIN));
    const state = await recordFailure(db(), 'u:ola', POLICY, at(40 * MIN));
    expect(state).toMatchObject({ count: 1, lockedUntil: null });
  });

  it('keeps keys independent and clears one key', async () => {
    await recordFailure(db(), 'u:ola', POLICY, T0);
    await recordFailure(db(), 'c:abc', POLICY, T0);
    await recordFailure(db(), 'c:abc', POLICY, T0);
    await clearAttempts(db(), 'u:ola');
    expect(await getAttempts(db(), 'u:ola')).toBeNull();
    expect((await getAttempts(db(), 'c:abc'))?.count).toBe(2);
  });

  it('purges rows older than 24 h on write, but never an active lock', async () => {
    const longLock: AttemptPolicy = { limit: 1, windowMs: 15 * MIN, lockMs: 48 * 60 * MIN };
    await recordFailure(db(), 'u:old', POLICY, T0);
    await recordFailure(db(), 'u:locked', longLock, T0);
    await recordFailure(db(), 'u:recent', POLICY, at(23 * 60 * MIN));

    // A write 25 h later purges the stale unlocked row.
    await recordFailure(db(), 'c:new', POLICY, at(25 * 60 * MIN));
    expect(await getAttempts(db(), 'u:old')).toBeNull();
    expect(await getAttempts(db(), 'u:locked')).not.toBeNull();
    expect(await getAttempts(db(), 'u:recent')).not.toBeNull();

    // Explicit purge after the long lock has expired.
    expect(await purgeStaleAttempts(db(), at(49 * 60 * MIN))).toBe(2);
  });
});
