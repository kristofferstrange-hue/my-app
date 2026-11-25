import { beforeEach, describe, expect, it } from 'vitest';
import {
  countAccountRequests,
  createAccountRequest,
  deleteAccountRequest,
  findAccountRequestById,
  listAccountRequests,
  purgeAccountRequestsBefore,
} from './accountRequests';
import { UsernameTakenError } from './common';
import { FAKE_PIN_HASH, db, makeUser, resetDb } from './test-helpers';

const T0 = new Date('2026-11-25T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (ms: number) => new Date(T0.getTime() + ms);

beforeEach(resetDb);

describe('account requests repository', () => {
  it('creates a request with a lowercase username and finds it', async () => {
    const req = await createAccountRequest(
      db(),
      { username: 'Kari', pinHash: FAKE_PIN_HASH, language: 'nb' },
      T0,
    );
    expect(req).toEqual({
      id: expect.any(Number),
      username: 'kari',
      pinHash: FAKE_PIN_HASH,
      language: 'nb',
      createdAt: T0.toISOString(),
    });
    expect(await findAccountRequestById(db(), req.id)).toEqual(req);
    expect(await findAccountRequestById(db(), 424242)).toBeNull();
  });

  it('rejects a username used by a user or another request, in any case', async () => {
    await makeUser('ola');
    await createAccountRequest(db(), { username: 'kari', pinHash: FAKE_PIN_HASH });
    await expect(
      createAccountRequest(db(), { username: 'OLA', pinHash: FAKE_PIN_HASH }),
    ).rejects.toBeInstanceOf(UsernameTakenError);
    await expect(
      createAccountRequest(db(), { username: 'KARI', pinHash: FAKE_PIN_HASH }),
    ).rejects.toBeInstanceOf(UsernameTakenError);
    expect(await countAccountRequests(db())).toBe(1);
  });

  it('lists oldest first, counts, deletes and purges old requests', async () => {
    const old = await createAccountRequest(db(), { username: 'old', pinHash: FAKE_PIN_HASH }, T0);
    const mid = await createAccountRequest(
      db(),
      { username: 'mid', pinHash: FAKE_PIN_HASH },
      at(10 * DAY),
    );
    const recent = await createAccountRequest(
      db(),
      { username: 'new', pinHash: FAKE_PIN_HASH },
      at(20 * DAY),
    );
    expect((await listAccountRequests(db())).map((r) => r.id)).toEqual([old.id, mid.id, recent.id]);
    expect(await countAccountRequests(db())).toBe(3);

    expect(await deleteAccountRequest(db(), mid.id)).toBe(true);
    expect(await deleteAccountRequest(db(), mid.id)).toBe(false);

    // 30-day expiry, evaluated at T0 + 35 days: only the first one is older than 30 days.
    expect(await purgeAccountRequestsBefore(db(), at(5 * DAY))).toBe(1);
    expect((await listAccountRequests(db())).map((r) => r.username)).toEqual(['new']);
  });
});
