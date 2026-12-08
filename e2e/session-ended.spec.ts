import { test, expect } from './fixtures';
import { LABELS, loginAsLearner } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';

/**
 * BUG-0009: when the session ends while the app is open (expired, signed out elsewhere, PIN
 * reset), the next API call notices it and the app shows the sign-in page with a short message.
 * Here the session cookie is cleared, which looks the same to the app as an ended session.
 */

const MESSAGE = { en: 'Please sign in first.', nb: 'Du må logge inn først.' } as const;

test.describe('session ended', () => {
  test.skip(() => isProductionTarget(), 'signs in (writes a session)');

  test('saving the language on /settings goes to sign-in with the message', async ({
    page,
    pageErrors,
  }) => {
    await loginAsLearner(page);
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Pick the language that is not active, so the choice is saved (PATCH /api/me).
    const current = (await page.locator('html').getAttribute('lang')) === 'nb' ? 'nb' : 'en';
    const other = current === 'nb' ? 'en' : 'nb';
    await page.context().clearCookies({ name: 'sid' });

    const patch = page.waitForResponse(
      (r) => r.url().endsWith('/api/me') && r.request().method() === 'PATCH',
    );
    // click, not check(): check() waits for the radio to be checked, but the 401 sends the app to
    // /login first, so the radio is gone (timeout).
    await page.getByRole('radio', { name: other === 'nb' ? 'Norsk (bokmål)' : 'English' }).click();
    expect((await patch).status()).toBe(401);

    await expect(page).toHaveURL(/\/login$/);
    // The UI switched before saving, so the message is in the chosen language.
    await expect(page.getByRole('alert')).toHaveText(MESSAGE[other]);
    await expect(page.getByLabel(LABELS.username)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('the home page notices it on the next visit to a page that asks the API', async ({
    page,
    pageErrors,
  }) => {
    await loginAsLearner(page);
    await page.goto('/');
    await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();
    await page.context().clearCookies({ name: 'sid' });

    // Client-side navigation: no reload, so only an API call can notice the ended session.
    await page.getByRole('link', { name: /^(settings|innstillinger)$/i }).click();
    await page
      .getByRole('link', { name: /^(back to the start page|tilbake til startsiden)$/i })
      .click();

    await expect(page).toHaveURL(/\/login$/);
    // In the account's language (shared test account: en or nb).
    await expect(page.getByRole('alert')).toHaveText(new RegExp(`^(${MESSAGE.en}|${MESSAGE.nb})$`));
    expect(pageErrors).toEqual([]);
  });

  test('a fresh visit while signed out and a wrong PIN show no session message', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel(LABELS.username)).toBeVisible();
    await expect(page.getByText(MESSAGE.en)).toHaveCount(0);
    await expect(page.getByText(MESSAGE.nb)).toHaveCount(0);

    await page.getByLabel(LABELS.username).fill(uniqueUsername('nobody'));
    await page.getByLabel(LABELS.pin).fill('9999');
    await page.getByRole('button', { name: LABELS.signIn }).click();
    await expect(page.getByRole('alert')).toHaveText(/^(wrong username or pin|feil brukernavn)/i);
    await expect(page.getByText(MESSAGE.en)).toHaveCount(0);
    await expect(page.getByText(MESSAGE.nb)).toHaveCount(0);
  });
});
