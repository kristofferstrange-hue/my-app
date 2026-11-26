import { test, expect } from '../fixtures';
import { errorCode } from '../helpers/api';

/**
 * TASK-0016 / ENH-0002: the login page renders in English and in Norwegian, and the auth API is
 * wired up. Read-only and independent of seed data: no sign-in, no wrong-PIN attempts (so no
 * rate-limit counter moves), safe against production.
 */

const PAGES = {
  en: { intro: 'Sign in to start', username: 'Username', pin: 'PIN', signIn: 'Sign in' },
  nb: {
    intro: 'Logg inn for å starte',
    username: 'Brukernavn',
    pin: 'PIN-kode',
    signIn: 'Logg inn',
  },
} as const;

test.describe('login page', () => {
  for (const lang of ['en', 'nb'] as const) {
    test(
      `renders in ${lang} (lang cookie), <html lang> matches`,
      { tag: '@smoke' },
      async ({ gotoApp, page, baseURL, pageErrors }) => {
        await page.context().addCookies([{ name: 'lang', value: lang, url: baseURL as string }]);
        const text = PAGES[lang];

        await gotoApp('/');

        await expect(page).toHaveURL(/\/login$/);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('SkillQuest');
        await expect(page.getByRole('main')).toContainText(text.intro);
        await expect(page.getByLabel(text.username, { exact: true })).toBeVisible();
        const pin = page.getByLabel(text.pin, { exact: true });
        await expect(pin).toBeVisible();
        await expect(pin).toHaveAttribute('inputmode', 'numeric');
        await expect(page.getByRole('button', { name: text.signIn, exact: true })).toBeVisible();
        expect(pageErrors, 'uncaught errors in the page').toEqual([]);
      },
    );
  }

  test(
    'GET /api/me without a cookie returns 401 AUTH_REQUIRED',
    { tag: '@smoke' },
    async ({ request }) => {
      const res = await request.get('/api/me');
      expect(res.status()).toBe(401);
      expect(await errorCode(res)).toBe('AUTH_REQUIRED');
    },
  );

  test(
    'POST /api/auth/login with a foreign Origin returns 403 (CSRF check is live)',
    { tag: '@smoke' },
    async ({ request }) => {
      // Rejected before any PIN check, so it never counts as a failed attempt.
      const res = await request.post('/api/auth/login', {
        data: { username: 'smoke-check', pin: '0000' },
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
      });
      expect(res.status()).toBe(403);
      expect(await errorCode(res)).toBe('FORBIDDEN');
    },
  );
});
