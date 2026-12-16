import { expect, type Page } from '@playwright/test';
import { postJson } from './api';
import { logout, requireCredentials } from './auth';
import { uniqueUsername } from './env';
import { localD1, retryOnServerError, sqlText, withLocalD1LockAsync } from './local-d1';
import { rewardDay } from '../../src/shared/rewards';

/**
 * Seeded learners for game specs (BUG-0014; used by tell-time, reusable by the math game).
 * LOCAL targets only: guard the describe with `test.skip(!isLocalTarget(), ...)` and give it
 * `test.describe.configure({ timeout: SEEDED_TIMEOUT_MS })`, because the wrangler step takes
 * 18-27 s under a loaded full run.
 *
 *   let kid: SeededLearner | undefined;
 *   test.afterEach(() => deleteLearner(kid));
 *   kid = await seedLearner(page, 'math-l3', {
 *     progress: { appId: 'math', version: 1, xp: 200, level: 3, data: {} },
 *   });
 *
 * `rewardXp` seeds the reward track (ENH-0035, `user_rewards`) the same way (rewards.spec).
 */

/** Test timeout for describes that seed the local D1 (same as the setup redeem spec). */
export const SEEDED_TIMEOUT_MS = 120_000;

export interface SeededProgress {
  /** `app_progress.app_id`, for example 'tell-time'. */
  appId: string;
  level: number;
  xp: number;
  /** Stored `app_progress.schema_version`. */
  version: number;
  data: Record<string, unknown>;
}

export interface SeededLearner {
  username: string;
  pin: string;
}

/**
 * Signs in as the seed admin through the API. Retries while a 'zero-admin' window or the
 * login rate limit answers 401/429 (at most 40 s).
 */
export async function signInAsAdmin(page: Page): Promise<void> {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await retryOnServerError(() => postJson(page.request, '/api/auth/login', creds));
    if (res.status() === 200) return;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  throw new Error('admin sign-in failed');
}

/**
 * Creates a fresh learner (so specs playing rounds on the shared seed learner can't race it),
 * writes its progress rows (and `rewardXp`) straight into the LOCAL D1 in one wrangler call,
 * and signs the page in as that learner. Delete it with `deleteLearner` in `afterEach`.
 *
 * 'create kid' runs while holding the local D1 lock, so no other worker's wrangler holds the
 * database at that moment, and it is retried on 500/503 (SQLITE_BUSY) all the same.
 */
export async function seedLearner(
  page: Page,
  prefix: string,
  {
    language = 'nb',
    progress = [],
    rewardXp,
    rewardTodayXp = 0,
    pin = '2468',
  }: {
    language?: 'nb' | 'en' | 'fr';
    progress?: SeededProgress | SeededProgress[];
    /** Reward XP on the reward track (a `user_rewards` row with no XP earned today). */
    rewardXp?: number;
    /** Reward XP already earned today (Europe/Oslo day of the real clock), ENH-0043. */
    rewardTodayXp?: number;
    pin?: string;
  } = {},
): Promise<SeededLearner> {
  const kid: SeededLearner = { username: uniqueUsername(prefix), pin };
  await signInAsAdmin(page);
  const created = await withLocalD1LockAsync(() =>
    retryOnServerError(() =>
      postJson(page.request, '/api/admin/users', { ...kid, role: 'learner', language }),
    ),
  );
  expect(created.status(), 'create kid').toBe(201);
  await logout(page);
  const user = `FROM users WHERE username = ${sqlText(kid.username)};`;
  const statements = (Array.isArray(progress) ? progress : [progress]).map(
    (p) =>
      `INSERT INTO app_progress (user_id, app_id, schema_version, xp, level, data, updated_at) ` +
      `SELECT id, ${sqlText(p.appId)}, ${p.version}, ${p.xp}, ${p.level}, ` +
      `${sqlText(JSON.stringify(p.data))}, '2026-11-28T00:00:00.000Z' ${user}`,
  );
  if (rewardXp !== undefined) {
    statements.push(
      `INSERT INTO user_rewards (user_id, reward_xp, day, day_xp, updated_at) ` +
        `SELECT id, ${rewardXp}, '${rewardTodayXp > 0 ? rewardDay(new Date()) : ''}', ` +
        `${rewardTodayXp}, '2026-12-01T00:00:00.000Z' ${user}`,
    );
  }
  if (statements.length > 0) localD1(statements.join(' '));
  // Same as `loginViaApi`, but signing in writes a session row, so it may meet a busy D1 too.
  const login = await retryOnServerError(() => postJson(page.request, '/api/auth/login', kid));
  expect(login.status(), `login as ${kid.username} failed`).toBe(200);
  return kid;
}

/** Deletes a learner made by `seedLearner` (no-op for undefined). */
export function deleteLearner(kid: { username: string } | undefined): void {
  if (kid) localD1(`DELETE FROM users WHERE username = ${sqlText(kid.username)};`);
}
