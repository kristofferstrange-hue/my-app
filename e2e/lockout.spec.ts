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
