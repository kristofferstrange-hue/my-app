import { test, expect } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { isLocalTarget, uniqueUsername } from './helpers/env';
import { SETUP_TEXT as TEXT, fillSetup } from './helpers/setup-page';

/**
 * `/setup` (TASK-0013, ADR-0003): the parent redeems a one-time setup code and becomes the
 * first admin.
 *
 * - Page checks (labels, translations, keypad, touch targets, a11y, form checks) send nothing
 *   and run against any target.
 * - Wrong-code checks run on local targets only (they count towards the per-client limit).
 * - Redeeming real codes needs the local D1 and, for the first admin, ZERO admins. That lives in
 *   `e2e/setup-redeem.spec.ts`, which runs in its own `zero-admin` project after every other
 *   project (BUG-0004, TASK-0019).
 */

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = { document: { activeElement: unknown } };

function isFocused(el: unknown): boolean {
  return el === (globalThis as unknown as BrowserDoc).document.activeElement;
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`setup page (${lang})`, () => {
    test.use({ locale });

    test('is translated and stays on /setup when signed out', async ({ page, pageErrors }) => {
      await page.goto('/setup');
      await expect(page).toHaveURL(/\/setup$/);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(TEXT[lang].title);
      for (const label of [TEXT[lang].code, TEXT[lang].username, TEXT[lang].pin]) {
        await expect(page.getByLabel(label)).toBeVisible();
      }
      // TASK-0010: the same page tells a parent who forgot the PIN what to do.
      await expect(page.getByText(TEXT[lang].recover)).toBeVisible();
      await expect(page.getByRole('main')).not.toContainText(/admin/i);
      expect(pageErrors).toEqual([]);
    });

    test('checks the PINs before sending', async ({ page }) => {
      await page.goto('/setup');
      let sent = 0;
      page.on('request', (r) => {
        if (r.url().endsWith('/api/setup')) sent += 1;
      });

      await fillSetup(page, lang, { code: 'ABCD-EFGH-JKMN', username: 'mamma', pin: '12345' });
      await expect(page.getByText(TEXT[lang].pinInvalid)).toBeVisible();
      await expect(page.getByLabel(TEXT[lang].pin)).toBeFocused();

      await fillSetup(page, lang, {
        code: 'ABCD-EFGH-JKMN',
        username: 'mamma',
        pin: '246810',
        pinConfirm: '246811',
      });
      await expect(page.getByText(TEXT[lang].mismatch)).toBeVisible();
      expect(sent).toBe(0);
    });

    test('a wrong code shows the translated message', async ({ page }) => {
      test.skip(!isLocalTarget(), 'wrong codes count towards the per-client limit');
      await page.goto('/setup');
      const response = page.waitForResponse((r) => r.url().endsWith('/api/setup'));
      await fillSetup(page, lang, {
        code: 'zzzz zzzz zzzz',
        username: uniqueUsername('nope'),
        pin: '246810',
      });
      expect((await response).status()).toBe(400);
      await expect(page.getByRole('alert')).toHaveText(TEXT[lang].invalid);
      await expect(page).toHaveURL(/\/setup$/);
    });
  });
}

test.describe('setup form', () => {
  test('PIN uses the number keypad; fields and button are big enough to tap', async ({ page }) => {
    await page.goto('/setup');
    const t = TEXT.en;
    for (const label of [t.pin, t.pinConfirm]) {
      await expect(page.getByLabel(label)).toHaveAttribute('inputmode', 'numeric');
      await expect(page.getByLabel(label)).toHaveAttribute('type', 'password');
    }
    for (const target of [
      page.getByLabel(t.code),
      page.getByLabel(t.username),
      page.getByLabel(t.pin),
      page.getByLabel(t.pinConfirm),
      page.getByRole('button', { name: t.submit }),
    ]) {
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
  });

  test('works with the keyboard only', async ({ page }) => {
    await page.goto('/setup');
    const t = TEXT.en;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      if (await page.getByLabel(t.code).evaluate(isFocused)) break;
    }
    await expect(page.getByLabel(t.code)).toBeFocused();
    for (const next of [t.username, t.pin, t.pinConfirm]) {
      await page.keyboard.press('Tab');
      await expect(page.getByLabel(next)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: t.submit })).toBeFocused();
  });

  test('has no serious accessibility problems', async ({ page }) => {
    await page.goto('/setup');
    await expect(page.getByLabel(TEXT.en.code)).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
