import { test, expect } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { LABELS } from './helpers/auth';
import { LOCAL_SEED_CREDENTIALS, isLocalTarget, uniqueUsername } from './helpers/env';
import { createLocalSetupCode, resetLocalToSeed } from './helpers/local-d1';
import { SETUP_TEXT as TEXT, fillSetup } from './helpers/setup-page';

/**
 * Redeeming `/setup` codes against the LOCAL D1 (TASK-0013, TASK-0010, ADR-0003).
 *
 * The bootstrap redeem needs ZERO admins, so this file deletes every local admin for a moment.
 * It runs ONLY in the `zero-admin` Playwright project, the teardown of the `local-d1` setup
 * project (playwright.config.ts, BUG-0004 / TASK-0019). Playwright starts it after the desktop,
 * mobile and tablet projects have finished, so no other spec ever sees the local D1 without its
 * seed admin. One worker, serial.
 *
 * - beforeAll and afterAll put the documented local state back, in one wrangler call each: no
 *   setup codes, only the seed admin, the seed accounts reset (`resetLocalToSeed`). So no test
 *   here depends on what an earlier run or an earlier attempt left behind.
 * - Recovery codes (TASK-0010, forgotten PIN) run before the zero-admin test, with their own
 *   admin, so the seed admin's PIN never changes.
 */

/** The only project this file runs in (see playwright.config.ts). */
const ZERO_ADMIN_PROJECT = 'zero-admin';

test.describe('redeem a setup code (local D1)', () => {
  // Each wrangler call takes 3 to 50 s on a busy Windows dev machine (see local-d1.ts).
  test.describe.configure({ mode: 'serial', timeout: 120_000 });
  test.skip(!isLocalTarget(), 'writes to the local D1 directly');

  // eslint-disable-next-line no-empty-pattern
  test.beforeAll(async ({}, testInfo) => {
    test.skip(testInfo.project.name !== ZERO_ADMIN_PROJECT, 'zero-admin project only');
    testInfo.setTimeout(120_000);
    await resetLocalToSeed();
  });

  // eslint-disable-next-line no-empty-pattern
  test.afterAll(async ({}, testInfo) => {
    if (testInfo.project.name !== ZERO_ADMIN_PROJECT || !isLocalTarget()) return;
    testInfo.setTimeout(120_000);
    await resetLocalToSeed();
  });

  /** The admin the recovery tests create and then reset (deleted again in afterAll). */
  const recoveryAdmin = uniqueUsername('forgot');

  test('a bootstrap code does nothing while an admin exists', async ({ page }) => {
    // beforeAll put the seed admin back, whatever an earlier run left behind.
    const code = await createLocalSetupCode();
    const res = await postJson(page.request, '/api/setup', {
      code,
      username: uniqueUsername('second'),
      pin: '246810',
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('SETUP_INVALID');
  });

  test('recovery: a free username becomes a new admin on /setup', async ({ page }) => {
    const code = await createLocalSetupCode('recovery');
    await page.goto('/setup');
    await fillSetup(page, 'en', { code, username: recoveryAdmin, pin: '246810' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('main')).toContainText(TEXT.en.greeting(recoveryAdmin));
    const me = await page.request.get('/api/me');
    expect(await me.json()).toMatchObject({ user: { username: recoveryAdmin, role: 'admin' } });
  });

  test('recovery: "I forgot my PIN" sets a new PIN and signs out everywhere else', async ({
    page,
    browser,
    baseURL,
  }) => {
    // The "old device": signed in with the old PIN.
    expect(
      (
        await postJson(page.request, '/api/auth/login', { username: recoveryAdmin, pin: '246810' })
      ).status(),
    ).toBe(200);
    expect((await page.request.get('/api/me')).status()).toBe(200);

    // The parent, on another device, redeems a new recovery code with a new PIN (in Norwegian).
    const code = await createLocalSetupCode('recovery');
    const other = await browser.newContext({
      baseURL,
      locale: 'nb-NO',
      extraHTTPHeaders: { 'cf-connecting-ip': `198.51.100.${1 + Math.floor(Math.random() * 250)}` },
    });
    try {
      const device = await other.newPage();
      await device.goto('/setup');
      await fillSetup(device, 'nb', {
        code: code.replaceAll('-', ''),
        username: recoveryAdmin.toUpperCase(),
        pin: '13579135',
      });
      await expect(device).toHaveURL(/\/$/);
      // A reset keeps the admin's stored language (en, from the first redeem), and once signed in
      // the stored language wins over this nb page (ENH-0005).
      await expect(device.getByRole('main')).toContainText(TEXT.en.greeting(recoveryAdmin));
      await expect(device.locator('html')).toHaveAttribute('lang', 'en');
      expect(await (await device.request.get('/api/me')).json()).toMatchObject({
        user: { username: recoveryAdmin, role: 'admin', language: 'en' },
      });
    } finally {
      await other.close();
    }

    // The old device's session is gone; the old PIN fails, the new one works.
    expect((await page.request.get('/api/me')).status()).toBe(401);
    const old = await postJson(page.request, '/api/auth/login', {
      username: recoveryAdmin,
      pin: '246810',
    });
    expect(old.status()).toBe(401);
    const fresh = await postJson(page.request, '/api/auth/login', {
      username: recoveryAdmin,
      pin: '13579135',
    });
    expect(fresh.status()).toBe(200);

    // The code is used up.
    const again = await postJson(page.request, '/api/setup', {
      code,
      username: recoveryAdmin,
      pin: '24682468',
    });
    expect(again.status()).toBe(400);
    expect(await errorCode(again)).toBe('SETUP_INVALID');
  });

  test("recovery: a kid's username is refused and the kid is unchanged", async ({ page }) => {
    const learner = LOCAL_SEED_CREDENTIALS.learner;
    const code = await createLocalSetupCode('recovery');
    const res = await postJson(page.request, '/api/setup', {
      code,
      username: learner.username,
      pin: '246810',
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('SETUP_INVALID');
    const login = await postJson(page.request, '/api/auth/login', learner);
    expect(login.status()).toBe(200);
    expect(await login.json()).toMatchObject({ user: { role: 'learner' } });
    // The unused code is deleted by the next test's createLocalSetupCode() or by afterAll.
  });

  test('with zero admins: redeem on /setup, signed in as admin, the code works once', async ({
    page,
  }) => {
    // Deleting the admins and storing the code is one wrangler call (BUG-0004).
    const code = await createLocalSetupCode('bootstrap', {
      beforeSql: `DELETE FROM users WHERE role = 'admin';`,
    });
    const username = uniqueUsername('parent');

    await page.goto('/setup');
    // Any case, spaces instead of dashes.
    await fillSetup(page, 'en', {
      code: code.toLowerCase().replaceAll('-', ' '),
      username: username.toUpperCase(),
      pin: '246810',
    });

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('main')).toContainText(TEXT.en.greeting(username));
    const me = await page.request.get('/api/me');
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({ user: { username, role: 'admin' } });

    // Signed out and back in with the new PIN.
    await page.getByRole('button', { name: LABELS.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);
    const login = await postJson(page.request, '/api/auth/login', { username, pin: '246810' });
    expect(login.status()).toBe(200);

    // The code is used up: the same answer as any wrong code.
    const again = await postJson(page.request, '/api/setup', {
      code,
      username: uniqueUsername('again'),
      pin: '246810',
    });
    expect(again.status()).toBe(400);
    expect(await errorCode(again)).toBe('SETUP_INVALID');
  });
});
