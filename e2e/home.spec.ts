import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { postJson } from './helpers/api';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget } from './helpers/env';

/**
 * Home page after sign-in (ENH-0004): greeting, "Your games" with the "Tell the time" card
 * (ENH-0010, released on every environment), admin link for admins only, the
 * "No games yet" state (an empty `GET /api/apps`, as on production today) and the "Try again"
 * error state. Card -> play -> exit is in tell-time.spec.ts.
 *
 * Signs in, so it skips on production.
 */

test.skip(isProductionTarget(), 'signs in (writes sessions)');

const TEXT = {
  en: {
    greeting: (name: string) => `Ahoy, ${name}!`,
    games: 'Your games',
    empty: 'No games yet',
    card: 'Tell the time',
    error: "Oops! We couldn't load your games.",
    retry: 'Try again',
  },
  nb: {
    greeting: (name: string) => `Ohoi, ${name}!`,
    games: 'Spillene dine',
    empty: 'Ingen spill ennå',
    card: 'Lær klokka',
    error: 'Oi! Vi fikk ikke lastet spillene dine.',
    retry: 'Prøv igjen',
  },
};

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: { documentElement: { scrollWidth: number; clientWidth: number } };
};

async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, 'page is wider than the screen').toBeLessThanOrEqual(clientWidth);
}

/** Every button and link on the page is at least 44 x 44 CSS px. */
async function expectTouchTargets(page: Page) {
  const targets = page.locator('main button, main a');
  const count = await targets.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const target = targets.nth(i);
    const box = await target.boundingBox();
    const name = (await target.textContent()) ?? `#${i}`;
    expect(box, `${name} is not visible`).not.toBeNull();
    expect(box!.height, `${name} height`).toBeGreaterThanOrEqual(44);
    expect(box!.width, `${name} width`).toBeGreaterThanOrEqual(44);
  }
}

/**
 * Shows the page in `lang` with the language buttons WITHOUT storing it on the shared learner
 * account: since ENH-0005 the stored language wins at sign-in, and other specs sign in as the
 * same learner in parallel. `PATCH /api/me` is aborted in this page only (as admin-users.spec).
 */
async function showInLanguage(page: Page, lang: keyof typeof TEXT) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: lang === 'en' ? 'English' : 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`home page (${lang})`, () => {
    test.use({ locale });
    const text = TEXT[lang];

    test('a learner sees the greeting and the game card, and no admin link', async ({
      page,
      gotoApp,
      pageErrors,
    }) => {
      const creds = requireCredentials('learner');
      await loginViaApi(page, creds);
      await gotoApp('/');
      await showInLanguage(page, lang);

      const main = page.getByRole('main');
      await expect(main).toContainText(text.greeting(creds.username));
      await expect(page.getByRole('heading', { level: 2, name: text.games })).toBeVisible();
      await expect(page.getByRole('link', { name: text.card })).toBeVisible();
      await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
      await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();

      await expectNoHorizontalScroll(page);
      await expectTouchTargets(page);
      expect(pageErrors).toEqual([]);
    });

    test('when the game list fails: a friendly error, and "Try again" works by keyboard', async ({
      page,
      gotoApp,
    }) => {
      await loginViaApi(page, requireCredentials('learner'));
      let failing = true;
      await page.route('**/api/apps', (route) =>
        failing
          ? route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({ error: { code: 'INTERNAL' } }),
            })
          : route.continue(),
      );
      await gotoApp('/');
      await showInLanguage(page, lang);

      await expect(page.getByRole('alert')).toHaveText(text.error);
      const retry = page.getByRole('button', { name: text.retry });
      await expectNoHorizontalScroll(page);

      failing = false;
      await retry.focus();
      await page.keyboard.press('Enter');

      await expect(page.getByRole('link', { name: text.card })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 2, name: text.games })).toBeFocused();
    });

    test('with no games offered: "No games yet"', async ({ page, gotoApp }) => {
      await loginViaApi(page, requireCredentials('learner'));
      await page.route('**/api/apps', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: '{"apps":[]}' }),
      );
      await gotoApp('/');
      await showInLanguage(page, lang);
      await expect(page.getByTestId('games-empty')).toContainText(text.empty);
    });
  });
}

test.describe('home page on a 375 px phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('readable, no horizontal scroll, touch targets >= 44 px', async ({ page, gotoApp }) => {
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await expect(page.locator('a[href="/apps/tell-time"]')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectTouchTargets(page);
  });
});

test.describe('home page keyboard and accessibility', () => {
  test('Tab reaches the language buttons and Sign out; no axe violations', async ({
    page,
    gotoApp,
  }) => {
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await expect(page.locator('a[href="/apps/tell-time"]')).toBeVisible();

    const signOut = page.getByRole('button', { name: LABELS.signOut });
    let reached = false;
    // One Tab stop per game card, so the bound grows with every installed game (ENH-0046).
    const maxTabs = 10 + (await page.locator('a.app-card').count());
    for (let i = 0; i < maxTabs && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await signOut.evaluate(
        (el) =>
          el ===
          (el as unknown as { ownerDocument: { activeElement: unknown } }).ownerDocument
            .activeElement,
      );
    }
    expect(reached, 'Sign out is reachable with Tab').toBe(true);
    await expectNoA11yViolations(page);
  });
});

/**
 * API login as the admin, waiting up to ~40 s for the account to exist again: e2e/setup.spec.ts
 * briefly deletes every local admin (BUG-0004, TASK-0019). Same approach as admin-users.spec.ts;
 * remove both once TASK-0019 keeps that window away from other specs.
 */
async function signInAsAdmin(page: Page): Promise<void> {
  const creds = requireCredentials('admin');
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await postJson(page.request, '/api/auth/login', creds);
    if (res.status() === 200) return;
    if (![401, 429].includes(res.status())) break;
    await page.waitForTimeout(1000);
  }
  await loginViaApi(page, creds); // Fails with a clear message.
}

test.describe('home page for an admin', () => {
  test.describe.configure({ retries: 2 });

  test('shows the link to the admin console', async ({ page, gotoApp }) => {
    test.setTimeout(90_000);
    await signInAsAdmin(page);
    await gotoApp('/');
    const link = page.getByRole('link', { name: 'Admin' });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/admin$/);
  });
});
