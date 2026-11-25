import { beforeEach, describe, expect, it } from 'vitest';
import {
  createSession,
  deleteSession,
  deleteSessionsForUser,
  findValidSession,
  purgeExpiredSessions,
  refreshSession,
} from './sessions';
import { db, fakeTokenHash, makeUser, resetDb } from './test-helpers';

const T0 = new Date('2026-11-25T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (ms: number) => new Date(T0.getTime() + ms);

beforeEach(resetDb);

describe('sessions repository', () => {
  it('creates a session and finds it with its user until it expires', async () => {
    const ola = await makeUser('ola', 'admin');
    const session = await createSession(
      db(),
      { tokenHash: fakeTokenHash(1), userId: ola.id, expiresAt: at(30 * DAY) },
      T0,
    );
    expect(session).toEqual({
      tokenHash: fakeTokenHash(1),
      userId: ola.id,
      createdAt: T0.toISOString(),
      expiresAt: at(30 * DAY).toISOString(),
      refreshedAt: T0.toISOString(),
    });

    const found = await findValidSession(db(), fakeTokenHash(1), at(DAY));
    expect(found).toEqual({ session, user: ola });

    expect(await findValidSession(db(), fakeTokenHash(1), at(30 * DAY))).toBeNull();
    expect(await findValidSession(db(), fakeTokenHash(9), T0)).toBeNull();
  });

  it('refreshSession slides the expiry', async () => {
    const ola = await makeUser('ola');
    await createSession(
      db(),
      { tokenHash: fakeTokenHash(1), userId: ola.id, expiresAt: at(DAY) },
      T0,
    );
    expect(await refreshSession(db(), fakeTokenHash(1), at(31 * DAY), at(DAY / 2))).toBe(true);

    const found = await findValidSession(db(), fakeTokenHash(1), at(2 * DAY));
    expect(found?.session).toMatchObject({
      expiresAt: at(31 * DAY).toISOString(),
      refreshedAt: at(DAY / 2).toISOString(),
      createdAt: T0.toISOString(),
    });
    expect(await refreshSession(db(), fakeTokenHash(9), at(DAY))).toBe(false);
  });

  it('deletes one session, all sessions of a user, and expired sessions', async () => {
    const ola = await makeUser('ola');
    const kari = await makeUser('kari');
    await createSession(
      db(),
      { tokenHash: fakeTokenHash(1), userId: ola.id, expiresAt: at(DAY) },
      T0,
    );
    await createSession(
      db(),
      { tokenHash: fakeTokenHash(2), userId: ola.id, expiresAt: at(DAY) },
      T0,
    );
    await createSession(
      db(),
      { tokenHash: fakeTokenHash(3), userId: ola.id, expiresAt: at(DAY) },
      T0,
    );
    await createSession(
      db(),
      { tokenHash: fakeTokenHash(4), userId: kari.id, expiresAt: at(2 * DAY) },
      T0,
    );
    await createSession(
      db(),
      { tokenHash: fakeTokenHash(5), userId: kari.id, expiresAt: at(5 * DAY) },
      T0,
    );

    expect(await deleteSession(db(), fakeTokenHash(1))).toBe(true);
    expect(await deleteSession(db(), fakeTokenHash(1))).toBe(false);
    expect(await deleteSessionsForUser(db(), ola.id)).toBe(2);
    expect(await purgeExpiredSessions(db(), at(3 * DAY))).toBe(1);
    expect(await findValidSession(db(), fakeTokenHash(5), at(3 * DAY))).not.toBeNull();
  });

  it('refuses a session for a user that does not exist', async () => {
    await expect(
      createSession(db(), { tokenHash: fakeTokenHash(1), userId: 424242, expiresAt: at(DAY) }, T0),
    ).rejects.toThrow(/FOREIGN KEY/);
  });
});
