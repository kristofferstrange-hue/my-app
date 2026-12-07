import type { Page, TestInfo } from '@playwright/test';
import { test, expect } from './fixtures';
import { postJson } from './helpers/api';
import { loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget } from './helpers/env';

/**
 * Phone layout and large text (BUG-0010, BUG-0006, BUG-0007; WCAG 2.1 1.4.4 Resize text and
 * 1.4.10 Reflow). On every page, at 320 and 375 px wide, with 100% and 200% text, in en, nb
 * and fr (ENH-0041: French is ~20% longer than English):
 * - the language buttons and the page heading (h1) do not overlap, and the heading is on screen;
 * - the page does not scroll sideways (`scrollWidth <= clientWidth`).
 * Desktop and tablet keep the 100% check for the heading overlap only.
 *
 * Set `LAYOUT_SCREENSHOT_DIR` to save a phone screenshot of every page at 375 px and 200% text.
 */

type Lang = 'en' | 'nb' | 'fr';
const LANGS: readonly Lang[] = ['en', 'nb', 'fr'];
const LANGUAGE_BUTTON: Record<Lang, string> = {
  en: 'English',
  nb: 'Norsk (bokmål)',
  fr: 'Français',
};
const PHONE_WIDTHS = [320, 375] as const;
const TEXT_SIZES = ['100%', '200%'] as const;
const MOBILE_PROJECT = 'mobile-chromium';

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

type Box = { x: number; y: number; width: number; height: number };

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function setTextSize(page: Page, size: string) {
  await page.evaluate((s) => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = s;
  }, size);
}

/** Uses the language buttons without storing the language on the shared test account. */
async function showInLanguage(page: Page, lang: Lang) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: LANGUAGE_BUTTON[lang] }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

/** The heading and language-button checks for the page as it is now. */
async function expectReadableTop(page: Page, label: string, hasSwitcher: boolean) {
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading, `${label}: heading`).toBeVisible();
  const h1 = (await heading.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(h1.x, `${label}: heading starts on screen`).toBeGreaterThanOrEqual(0);
  expect(h1.x + h1.width, `${label}: heading ends on screen`).toBeLessThanOrEqual(viewport.width);
  if (!hasSwitcher) return;
  // The page's first "Language" group (the admin form has its own language choice further down).
  const switcher = page.getByRole('group', { name: /^(language|språk|langue)$/i }).first();
  await expect(switcher, `${label}: language buttons`).toBeVisible();
  const box = (await switcher.boundingBox())!;
  expect(intersects(box, h1), `${label}: language buttons cover the heading`).toBe(false);
  for (const button of await switcher.getByRole('button').all()) {
    const b = (await button.boundingBox())!;
    expect(intersects(b, h1), `${label}: a language button covers the heading`).toBe(false);
    expect(b.x + b.width, `${label}: language button on screen`).toBeLessThanOrEqual(
      viewport.width,
    );
  }
  // ENH-0030: the Music and Sounds switches on signed-in kid pages may wrap onto their own row,
  // but never cover the heading or the language buttons, and stay on screen.
  const sound = page.getByRole('group', { name: /^(sound|lyd|son)$/i });
  if ((await sound.count()) === 0) return;
  for (const button of await sound.getByRole('button').all()) {
    const b = (await button.boundingBox())!;
    expect(intersects(b, h1), `${label}: a sound switch covers the heading`).toBe(false);
    expect(intersects(b, box), `${label}: a sound switch covers the language buttons`).toBe(false);
    expect(b.x, `${label}: sound switch starts on screen`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${label}: sound switch on screen`).toBeLessThanOrEqual(viewport.width);
    expect(b.height, `${label}: sound switch >= 44 px`).toBeGreaterThanOrEqual(44);
  }
}

async function expectNoSidewaysScroll(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: page is wider than the screen`).toBeLessThanOrEqual(clientWidth);
}

/**
 * Runs every check on the page that is open now. On the mobile project: both phone widths and
 * both text sizes. Elsewhere: the project's own viewport at 100% text, heading check only.
 */
async function checkPage(
  page: Page,
  testInfo: TestInfo,
  name: string,
  lang: Lang,
  { hasSwitcher = true }: { hasSwitcher?: boolean } = {},
) {
  if (testInfo.project.name !== MOBILE_PROJECT) {
    await expectReadableTop(page, `${name} (${lang}, ${testInfo.project.name})`, hasSwitcher);
    return;
  }
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const size of TEXT_SIZES) {
      await setTextSize(page, size);
      const label = `${name} (${lang}, ${width} px, ${size} text)`;
      await expectReadableTop(page, label, hasSwitcher);
      await expectNoSidewaysScroll(page, label);
      const dir = process.env.LAYOUT_SCREENSHOT_DIR;
      if (dir && width === 375 && size === '200%') {
        const file = `s2-layout-${name.replace(/[^a-z0-9]+/gi, '-')}-${lang}.png`;
        await page.screenshot({ path: `${dir}/${file}`, fullPage: true });
      }
    }
  }
  await setTextSize(page, '');
}

/** API sign-in as the admin; waits while setup.spec.ts briefly has no admin (see that spec). */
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

test.describe('phone layout and large text', () => {
  for (const lang of LANGS) {
    test(`signed out: /login and /setup (${lang})`, async ({ page, pageErrors }, testInfo) => {
      await page.goto('/login');
      await showInLanguage(page, lang);
      await checkPage(page, testInfo, 'login', lang);

      await page.goto('/setup');
      await showInLanguage(page, lang);
      await checkPage(page, testInfo, 'setup', lang);
      expect(pageErrors).toEqual([]);
    });

    test(`kid: home, settings, rewards and a game (${lang})`, async ({
      page,
      pageErrors,
    }, testInfo) => {
      test.skip(isProductionTarget(), 'signs in (writes a session)');
      await loginViaApi(page, requireCredentials('learner'));
      await page.goto('/');
      await showInLanguage(page, lang);
      await checkPage(page, testInfo, 'home', lang);

      // Links keep the language without saving it on the shared account.
      await page.getByRole('link', { name: /^(settings|innstillinger|réglages)$/i }).click();
      await expect(page).toHaveURL(/\/settings$/);
      await checkPage(page, testInfo, 'settings', lang, { hasSwitcher: false });

      // ENH-0035: My rewards (track grid, progress text).
      await page.goto('/rewards');
      await showInLanguage(page, lang);
      await expect(page.getByTestId('rewards-next')).toBeVisible();
      await checkPage(page, testInfo, 'rewards', lang);

      await page.goto('/apps/tell-time');
      await showInLanguage(page, lang);
      // The game host shows the game's own title as the page heading.
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/^SkillQuest$/);
      await checkPage(page, testInfo, 'apps-tell-time', lang);
      expect(pageErrors).toEqual([]);
    });

    test(`admin console (${lang})`, async ({ page, pageErrors }, testInfo) => {
      test.skip(isProductionTarget(), 'signs in (writes a session)');
      test.setTimeout(90_000);
      await signInAsAdmin(page);
      await page.goto('/admin');
      await expect(page).toHaveURL(/\/admin$/);
      await showInLanguage(page, lang);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(admin|administration)$/i);
      await checkPage(page, testInfo, 'admin', lang);
      expect(pageErrors).toEqual([]);
    });
  }
});
