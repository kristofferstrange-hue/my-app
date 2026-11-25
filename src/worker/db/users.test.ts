import { beforeEach, describe, expect, it } from 'vitest';
import { UsernameTakenError } from './common';
import { createAccountRequest } from './accountRequests';
import { createSession, findValidSession } from './sessions';
import { saveResult, getProgress, listResults } from './progress';
import {
  countAdmins,
  createUser,
  deleteUser,
  findUserById,
  findUserByUsername,
  isUsernameTaken,
  listUsers,
  toPublicUser,
  updateUserLanguage,
  updateUserPin,
} from './users';
import { FAKE_PIN_HASH, db, fakeTokenHash, makeUser, resetDb } from './test-helpers';

const T0 = new Date('2026-11-25T10:00:00.000Z');
const T1 = new Date('2026-11-25T11:00:00.000Z');

beforeEach(resetDb);

describe('users repository', () => {
  it('creates a user with lowercase username, defaults and ISO timestamps', async () => {
    const user = await createUser(db(), { username: 'Ola', pinHash: FAKE_PIN_HASH }, T0);
    expect(user).toEqual({
      id: expect.any(Number),
      username: 'ola',
      pinHash: FAKE_PIN_HASH,
      role: 'learner',
      language: 'en',
      createdAt: '2026-11-25T10:00:00.000Z',
      updatedAt: '2026-11-25T10:00:00.000Z',
    });
  });

  it('rejects a duplicate username in any case with UsernameTakenError', async () => {
    await makeUser('ola');
    await expect(makeUser('OLA')).rejects.toBeInstanceOf(UsernameTakenError);
    await expect(makeUser('ola')).rejects.toBeInstanceOf(UsernameTakenError);
    expect(await listUsers(db())).toHaveLength(1);
  });

  it('rejects a username held by a pending account request', async () => {
    await createAccountRequest(db(), { username: 'kari', pinHash: FAKE_PIN_HASH });
    await expect(makeUser('Kari')).rejects.toBeInstanceOf(UsernameTakenError);
    expect(await isUsernameTaken(db(), 'KARI')).toBe(true);
    expect(await isUsernameTaken(db(), 'nobody')).toBe(false);
  });

  it('finds users by id and case-insensitive username', async () => {
    const ola = await makeUser('ola', 'admin');
    expect(await findUserById(db(), ola.id)).toEqual(ola);
    expect(await findUserByUsername(db(), 'OLA')).toEqual(ola);
    expect(await findUserByUsername(db(), 'nobody')).toBeNull();
    expect(await findUserById(db(), 424242)).toBeNull();
  });

  it('lists users sorted by username and counts admins', async () => {
    await makeUser('zed');
    await makeUser('anna', 'admin');
    await makeUser('mia', 'admin');
    expect((await listUsers(db())).map((u) => u.username)).toEqual(['anna', 'mia', 'zed']);
    expect(await countAdmins(db())).toBe(2);
  });

  it('toPublicUser drops the PIN hash', async () => {
    const pub = toPublicUser(await makeUser('ola'));
    expect(Object.keys(pub).sort()).toEqual(['createdAt', 'id', 'language', 'role', 'username']);
  });

  it('updateUserPin replaces the hash and deletes all of the user sessions', async () => {
    const ola = await makeUser('ola');
    const kari = await makeUser('kari');
    const expiresAt = new Date('2026-12-25T00:00:00.000Z');
    await createSession(db(), { tokenHash: fakeTokenHash(1), userId: ola.id, expiresAt }, T0);
    await createSession(db(), { tokenHash: fakeTokenHash(2), userId: ola.id, expiresAt }, T0);
    await createSession(db(), { tokenHash: fakeTokenHash(3), userId: kari.id, expiresAt }, T0);

    const newHash = 'pbkdf2-sha256$2$bmV3$bmV3';
    expect(await updateUserPin(db(), ola.id, newHash, T1)).toBe(true);

    const updated = await findUserById(db(), ola.id);
    expect(updated).toMatchObject({ pinHash: newHash, updatedAt: T1.toISOString() });
    expect(await findValidSession(db(), fakeTokenHash(1), T0)).toBeNull();
    expect(await findValidSession(db(), fakeTokenHash(2), T0)).toBeNull();
    expect(await findValidSession(db(), fakeTokenHash(3), T0)).not.toBeNull();
    expect(await updateUserPin(db(), 424242, newHash)).toBe(false);
  });

  it('updateUserLanguage stores the language', async () => {
    const ola = await makeUser('ola');
    expect(await updateUserLanguage(db(), ola.id, 'nb', T1)).toBe(true);
    expect(await findUserById(db(), ola.id)).toMatchObject({
      language: 'nb',
      updatedAt: T1.toISOString(),
    });
  });

  it('deleteUser removes the user with sessions, progress and results (ON DELETE CASCADE)', async () => {
    const ola = await makeUser('ola');
    const kari = await makeUser('kari');
    const expiresAt = new Date('2026-12-25T00:00:00.000Z');
    for (const [i, u] of [ola, kari].entries()) {
      await createSession(db(), { tokenHash: fakeTokenHash(i + 1), userId: u.id, expiresAt }, T0);
      await saveResult(
        db(),
        {
          userId: u.id,
          appId: 'tell-time',
          schemaVersion: 1,
          progress: { xp: 10, level: 1, data: {} },
          result: { answers: [] },
          xpAwarded: 10,
        },
        T0,
      );
    }

    expect(await deleteUser(db(), ola.id)).toBe(true);

    expect(await findUserById(db(), ola.id)).toBeNull();
    expect(await findValidSession(db(), fakeTokenHash(1), T0)).toBeNull();
    expect(await getProgress(db(), ola.id, 'tell-time')).toBeNull();
    expect(await listResults(db(), ola.id, 'tell-time')).toEqual([]);
    // The other user is untouched.
    expect(await findValidSession(db(), fakeTokenHash(2), T0)).not.toBeNull();
    expect(await getProgress(db(), kari.id, 'tell-time')).not.toBeNull();
    expect(await listResults(db(), kari.id, 'tell-time')).toHaveLength(1);
    expect(await deleteUser(db(), ola.id)).toBe(false);
  });
});
