import { beforeEach, describe, expect, it } from 'vitest';
import type { ReportInput } from '../../shared/reports';
import { countReports, deleteReport, insertReport, listReports } from './reports';
import { db, makeUser, resetDb } from './test-helpers';

// ENH-0057: the feedback_reports repository. Made-up messages only.

const T0 = new Date('2026-12-17T10:00:00.000Z');
const INPUT: ReportInput = {
  kind: 'idea',
  message: 'More levels please',
  path: '/',
  appId: null,
  lang: 'fr',
  version: 'dev',
  screenWidth: 320,
  screenHeight: 640,
  textScale: 125,
};

let userId: number;

beforeEach(async () => {
  await resetDb();
  await db().prepare('DELETE FROM feedback_reports').run();
  userId = (await makeUser('kari')).id;
});

describe('feedback_reports repository', () => {
  it('inserts, counts, lists newest first and deletes', async () => {
    const a = await insertReport(db(), userId, INPUT, T0, 200);
    const b = await insertReport(
      db(),
      userId,
      { ...INPUT, kind: 'bug', appId: 'math', path: '/apps/math' },
      new Date(T0.getTime() + 1000),
      200,
    );
    expect(a).toEqual(expect.any(Number));
    expect(await countReports(db())).toBe(2);
    const list = await listReports(db());
    expect(list.map((r) => r.id)).toEqual([b, a]);
    expect(list[1]).toEqual({
      id: a,
      username: 'kari',
      kind: 'idea',
      message: 'More levels please',
      path: '/',
      appId: null,
      lang: 'fr',
      version: 'dev',
      screen: '320x640',
      textScale: 125,
      createdAt: T0.toISOString(),
    });
    expect(await deleteReport(db(), a!)).toBe(true);
    expect(await deleteReport(db(), a!)).toBe(false);
    expect(await countReports(db())).toBe(1);
  });

  it('same time: the higher id comes first', async () => {
    const a = await insertReport(db(), userId, INPUT, T0, 200);
    const b = await insertReport(db(), userId, INPUT, T0, 200);
    expect((await listReports(db())).map((r) => r.id)).toEqual([b, a]);
  });

  it('refuses to go over the cap, also for parallel inserts', async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () => insertReport(db(), userId, INPUT, T0, 4)),
    );
    expect(results.filter((r) => r !== null)).toHaveLength(4);
    expect(await countReports(db())).toBe(4);
    expect(await insertReport(db(), userId, INPUT, T0, 4)).toBeNull();
  });

  it('the table CHECKs refuse a bad kind or an empty / too long message', async () => {
    await expect(insertReport(db(), userId, { ...INPUT, message: '' }, T0, 200)).rejects.toThrow(
      /CHECK constraint failed/,
    );
    await expect(
      insertReport(db(), userId, { ...INPUT, message: 'x'.repeat(501) }, T0, 200),
    ).rejects.toThrow(/CHECK constraint failed/);
    await expect(
      insertReport(db(), userId, { ...INPUT, kind: 'spam' as never }, T0, 200),
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  it('cascades when the user is deleted', async () => {
    await insertReport(db(), userId, INPUT, T0, 200);
    await db().prepare('DELETE FROM users WHERE id = ?').bind(userId).run();
    expect(await countReports(db())).toBe(0);
  });
});
