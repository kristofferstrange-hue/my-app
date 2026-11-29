import { test, expect, type Page } from './fixtures';
import { postJson } from './helpers/api';
import { loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';

/**
 * ENH-0026: "New!" stays on a game card until the kid has finished a round, even a round that
 * scored 0 XP. Uses a brand-new kid (created through the admin API), so "never played" is real.
 * Writes users and results, so it skips on production.
 */

type AppEntry = { id: string; xp: number; level: number; played: boolean; lastPlayedAt: string };

/** API login as the admin; waits while setup.spec.ts briefly has no admin (see that spec). */
async function signInAsAdmin(page: Page) {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await postJson(page.request, '/api/auth/login', creds);
    if (res.status() === 200) return;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  await loginViaApi(page, creds);
}

async function tellTime(page: Page): Promise<AppEntry> {
  const res = await page.request.get('/api/apps');
  expect(res.status()).toBe(200);
  const { apps } = (await res.json()) as { apps: AppEntry[] };
  const entry = apps.find((a) => a.id === 'tell-time');
  expect(entry, 'tell-time is listed').toBeDefined();
  return entry!;
}

test.describe('"New!" on the home page (ENH-0026)', () => {
  test.skip(() => isProductionTarget(), 'creates a user and plays a round');
  test.setTimeout(90_000);

  test('stays until a round is finished, also when that round scores 0', async ({
    page,
    pageErrors,
  }) => {
    const kid = { username: uniqueUsername('new'), pin: '2468' };
    await signInAsAdmin(page);
    const created = await postJson(page.request, '/api/admin/users', {
      ...kid,
      role: 'learner',
      language: 'en',
    });
    expect(created.status()).toBe(201);
    await logout(page);
    await loginViaApi(page, kid);

    expect(await tellTime(page)).toMatchObject({ played: false, lastPlayedAt: null, xp: 0 });
    await page.goto('/');
    const card = page.getByRole('link', { name: /^Tell the time/ });
    await expect(card).toContainText('New!');

    // A full round with every answer wrong: 0 XP, but it has been played.
    const answers = Array.from({ length: 10 }, (_, i) => ({
      h: (i % 12) + 1,
      m: 0,
      chosen: { h: ((i + 5) % 12) + 1, m: 0 },
      ms: 1500,
    }));
    const before = Date.now();
    const round = await postJson(page.request, '/api/apps/tell-time/results', { answers });
    expect(round.status(), await round.text()).toBe(200);

    const entry = await tellTime(page);
    expect(entry).toMatchObject({ played: true, xp: 0 });
    expect(entry.lastPlayedAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    expect(Date.parse(entry.lastPlayedAt)).toBeGreaterThanOrEqual(before - 60_000);

    await page.goto('/');
    await expect(card).toContainText('Level 1');
    await expect(card).toContainText('0 XP');
    await expect(card).not.toContainText('New!');
    expect(pageErrors).toEqual([]);
  });
});
