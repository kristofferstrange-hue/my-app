import { test, expect } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { LABELS, loginAsLearner } from './helpers/auth';
import { isProductionTarget } from './helpers/env';

/**
 * Learning-app plumbing (TASK-0007): the generic `/api/apps/*` API and the SPA route
 * `/apps/:appId`. No real game is installed yet, so this covers the host around an app:
 * auth, unknown app ids and the "not found" page. The fixture app (`demo-counter`) is
 * test-only and is covered by the worker and dom tests; playing a round end to end arrives with
 * the first real app (ENH-0010, `/apps/tell-time`). Signs in, so it skips on production.
 */

test.skip(isProductionTarget(), 'signs in (writes sessions)');

const NOT_INSTALLED = 'not-installed';

test.describe('learning-app API', () => {
  test('needs a session: 401 AUTH_REQUIRED', async ({ request }) => {
    for (const path of ['/api/apps', `/api/apps/${NOT_INSTALLED}/progress`]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(401);
      expect(await errorCode(res), path).toBe('AUTH_REQUIRED');
    }
  });

  test('signed in: lists installed apps; an unknown app id is 404 APP_NOT_FOUND', async ({
    page,
  }) => {
    await loginAsLearner(page);

    const list = await page.request.get('/api/apps');
    expect(list.status()).toBe(200);
    const body = (await list.json()) as { apps: unknown };
    expect(Array.isArray(body.apps)).toBe(true);

    const progress = await page.request.get(`/api/apps/${NOT_INSTALLED}/progress`);
    expect(progress.status()).toBe(404);
    expect(await errorCode(progress)).toBe('APP_NOT_FOUND');

    const results = await postJson(page.request, `/api/apps/${NOT_INSTALLED}/results`, {
      correct: 1,
    });
    expect(results.status()).toBe(404);
    expect(await errorCode(results)).toBe('APP_NOT_FOUND');
  });
});

test.describe('/apps/:appId', () => {
  test('signed out: goes to the login page', async ({ page }) => {
    await page.goto(`/apps/${NOT_INSTALLED}`);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel(LABELS.username)).toBeVisible();
  });

  const TEXT = {
    en: { notFound: "We couldn't find that game.", back: 'Back to the start page' },
    nb: { notFound: 'Vi fant ikke det spillet.', back: 'Tilbake til startsiden' },
  };

  for (const locale of ['en-US', 'nb-NO'] as const) {
    test.describe(locale, () => {
      test.use({ locale });

      test('an app that is not installed shows "not found" and a way home', async ({
        page,
        gotoApp,
        pageErrors,
      }) => {
        await loginAsLearner(page);
        // Signed in, the page is in the account's stored language, whatever the browser
        // language (ENH-0005).
        const me = await page.request.get('/api/me');
        const stored = ((await me.json()) as { user: { language: keyof typeof TEXT } }).user
          .language;
        const { notFound, back } = TEXT[stored];
        await gotoApp(`/apps/${NOT_INSTALLED}`);
        await expect(page.locator('html')).toHaveAttribute('lang', stored);

        await expect(page).toHaveURL(new RegExp(`/apps/${NOT_INSTALLED}$`));
        await expect(page.getByRole('alert')).toHaveText(notFound);
        await page.getByRole('link', { name: back }).click();

        await expect(page).toHaveURL(/\/$/);
        await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();
        expect(pageErrors).toEqual([]);
      });
    });
  }
});
