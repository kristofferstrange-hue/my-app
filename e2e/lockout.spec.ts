import { test, expect, type Page } from './fixtures';
import { LABELS } from './helpers/auth';
import { isLocalTarget, uniqueUsername } from './helpers/env';

/**
 * ENH-0003 (docs/testing.md section 2.2): after 5 wrong PINs the login page shows a friendly
 * "wait N minutes" message. The rules themselves (windows, client limit, expiry) are covered by
 * the Worker integration tests with injected time.
 *
 * LOCAL / CI ONLY: never run lockout tests against staging or production, the per-client limit
 * would lock out the runner. Each test uses a fresh unknown username (locks apply to unknown
 * usernames exactly like real ones) and its own client address (see e2e/fixtures.ts), so no
 * seed account is ever locked.
 */

test.skip(!isLocalTarget(), 'lockout tests run against local targets only');

const MESSAGE = {
  en: /^Too many tries\. Wait 15 minutes and try again\.$/,
  nb: /^For mange forsøk\. Vent 15 minutter og prøv igjen\.$/,
};

async function tryPin(page: Page, username: string, pin: string) {
  await page.getByLabel(LABELS.username).fill(username);
  await page.getByLabel(LABELS.pin).fill(pin);
  await page.getByRole('button', { name: LABELS.signIn }).click();
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`lockout (${lang})`, () => {
    test.use({ locale });

    test('the 6th try after 5 wrong PINs says to wait 15 minutes', async ({ page }) => {
      const username = uniqueUsername('lock');
      await page.goto('/login');

      for (let i = 1; i <= 5; i++) {
        const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
        await tryPin(page, username, '0000');
        expect((await response).status(), `try ${i}`).toBe(401);
        await expect(page.getByRole('alert')).not.toHaveText(MESSAGE[lang]);
      }

      const sixth = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
      await tryPin(page, username, '0000');
      expect((await sixth).status()).toBe(429);
      await expect(page.getByRole('alert')).toHaveText(MESSAGE[lang]);
      await expect(page).toHaveURL(/\/login$/);
    });
  });
}

/**
 * BUG-0038: the daily locks last 24 h, too long to reach in an e2e run. The server's answer is
 * stubbed here (the limits themselves are covered by src/worker/routes/auth-daily-limit.test.ts
 * and account-requests-probe.test.ts); this checks what the kid sees and that it fits the screen.
 */
const DAILY = {
  en: {
    login: 'Too many tries today. Ask a grown-up to unlock your account, or try again tomorrow.',
    request:
      'The request form is taking a break. Try again tomorrow, or ask a grown-up to make an account for you.',
  },
  nb: {
    login:
      'For mange forsøk i dag. Be en voksen om å låse opp kontoen din, eller prøv igjen i morgen.',
    request:
      'Skjemaet tar en pause. Prøv igjen i morgen, eller be en voksen om å lage en konto til deg.',
  },
};

function rateLimitedForADay(route: import('@playwright/test').Route) {
  return route.fulfill({
    status: 429,
    contentType: 'application/json',
    headers: { 'Retry-After': '86400' },
    body: JSON.stringify({ error: { code: 'RATE_LIMITED', details: { retryAfter: 86400 } } }),
  });
}

type BrowserDoc = { document: { documentElement: { scrollWidth: number; clientWidth: number } } };

async function expectNoSideScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, 'page wider than the screen').toBeLessThanOrEqual(clientWidth);
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`daily lock messages (${lang}, BUG-0038)`, () => {
    test.use({ locale });

    test('sign-in locked for the day says "ask a grown-up or try tomorrow"', async ({ page }) => {
      await page.route('**/api/auth/login', rateLimitedForADay);
      await page.goto('/login');
      await tryPin(page, uniqueUsername('daily'), '0000');
      await expect(page.getByRole('alert')).toHaveText(DAILY[lang].login);
      await expect(page).toHaveURL(/\/login$/);
      await expectNoSideScroll(page);
    });

    test('request form locked for the day says "try tomorrow"', async ({ page }) => {
      await page.route('**/api/auth/requests', rateLimitedForADay);
      await page.goto('/request');
      const pin = page.locator('input[name="pin"]');
      await page.locator('input[name="username"]').fill(uniqueUsername('daily'));
      await pin.fill('4826');
      await page.locator('input[name="pinConfirm"]').fill('4826');
      await page.locator('form button[type="submit"]').click();
      await expect(page.getByRole('alert')).toHaveText(DAILY[lang].request);
      await expectNoSideScroll(page);
    });
  });
}
