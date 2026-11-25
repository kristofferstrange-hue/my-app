import { beforeEach, describe, expect, it } from 'vitest';
import {
  getProgress,
  listProgressForUser,
  listResults,
  purgeResultsBefore,
  saveResult,
} from './progress';
import { db, makeUser, resetDb } from './test-helpers';

const T0 = new Date('2026-11-25T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const at = (ms: number) => new Date(T0.getTime() + ms);

interface Data {
  streak: number;
}

beforeEach(resetDb);

function round(userId: number, appId: string, xp: number, streak: number) {
  return {
    userId,
    appId,
    schemaVersion: 1,
    progress: { xp, level: Math.floor(xp / 100) + 1, data: { streak } },
    result: { correct: streak },
    xpAwarded: 10,
  };
}

describe('progress repository', () => {
  it('creates progress on the first result and updates it on the next', async () => {
    const ola = await makeUser('ola');
    expect(await getProgress(db(), ola.id, 'tell-time')).toBeNull();

    const first = await saveResult<Data, { correct: number }>(
      db(),
      round(ola.id, 'tell-time', 10, 1),
      T0,
    );
    expect(first.progress).toEqual({
      userId: ola.id,
      appId: 'tell-time',
      schemaVersion: 1,
      xp: 10,
      level: 1,
      data: { streak: 1 },
      updatedAt: T0.toISOString(),
    });
    expect(first.result).toEqual({
      id: expect.any(Number),
      userId: ola.id,
      appId: 'tell-time',
      result: { correct: 1 },
      xpAwarded: 10,
      createdAt: T0.toISOString(),
    });

    await saveResult(db(), round(ola.id, 'tell-time', 120, 2), at(DAY));
    expect(await getProgress<Data>(db(), ola.id, 'tell-time')).toMatchObject({
      xp: 120,
      level: 2,
      data: { streak: 2 },
      updatedAt: at(DAY).toISOString(),
    });
    const results = await listResults(db(), ola.id, 'tell-time');
    expect(results.map((r) => r.result)).toEqual([{ correct: 2 }, { correct: 1 }]);
  });

  it('keeps progress per user and per app', async () => {
    const ola = await makeUser('ola');
    const kari = await makeUser('kari');
    await saveResult(db(), round(ola.id, 'tell-time', 10, 1), T0);
    await saveResult(db(), round(ola.id, 'add-up', 20, 1), T0);
    await saveResult(db(), round(kari.id, 'tell-time', 30, 1), T0);

    expect((await listProgressForUser(db(), ola.id)).map((p) => [p.appId, p.xp])).toEqual([
      ['add-up', 20],
      ['tell-time', 10],
    ]);
    expect((await getProgress(db(), kari.id, 'tell-time'))?.xp).toBe(30);
    expect(await listResults(db(), kari.id, 'add-up')).toEqual([]);
  });

  it('stores nothing when part of the batch fails', async () => {
    const ola = await makeUser('ola');
    await expect(
      saveResult(db(), { ...round(ola.id, 'tell-time', 10, 1), xpAwarded: -1 }, T0),
    ).rejects.toThrow(/CHECK constraint failed/);
    expect(await getProgress(db(), ola.id, 'tell-time')).toBeNull();
    expect(await listResults(db(), ola.id, 'tell-time')).toEqual([]);
  });

  it('limits listed results and purges old ones', async () => {
    const ola = await makeUser('ola');
    for (let i = 0; i < 5; i++) {
      await saveResult(db(), round(ola.id, 'tell-time', 10 * (i + 1), i), at(i * DAY));
    }
    expect(await listResults(db(), ola.id, 'tell-time', 2)).toHaveLength(2);
    expect(await purgeResultsBefore(db(), at(2 * DAY))).toBe(2);
    expect(await listResults(db(), ola.id, 'tell-time')).toHaveLength(3);
  });
});
