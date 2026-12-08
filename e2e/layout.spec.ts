import type { Locator, Page, TestInfo } from '@playwright/test';
import { test, expect } from './fixtures';
import { postJson } from './helpers/api';
import { loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget } from './helpers/env';

/**
 * Phone layout and large text (BUG-0010, BUG-0006, BUG-0007; WCAG 2.1 1.4.4 Resize text and
 * 1.4.10 Reflow). On every page, at 320 and 375 px wide, with 100% and 200% text, in en, nb
 * and fr (ENH-0041: French is ~20% longer than English):
 * - the language buttons and the page heading (h1) do not overlap, and the heading is on screen;
 * - the page does not scroll sideways (`scrollWidth <= clientWidth`);
 * - on kid pages, headings, the Music/Sounds switches and the main links and labels wrap between
 *   words, never inside a word that fits on a line (BUG-0019, BUG-0021).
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
/** The Settings page heading (TASK-0050: wait for it, not for any h1, after the link click). */
const SETTINGS_TITLE: Record<Lang, string> = {
  en: 'Settings',
  nb: 'Innstillinger',
  fr: 'Réglages',
};
/** BUG-0019, BUG-0021: the labels on kid pages checked for mid-word breaks. */
const KID_WORDS = 'h1, .sound-toggle';
const PAGE_WORDS = {
  home: `${KID_WORDS}, .home__footer .button, .app-card__title, .app-card__description`,
  settings: `${KID_WORDS}, .settings__back, .language-picker legend, .language-picker__option`,
  // ENH-0040: plus "Otto's outfit", "No outfit" and the Put on / Unlocks at buttons.
  rewards: `${KID_WORDS}, .rewards__back, .reward__name, .rewards__outfit h2, .rewards__outfit .button, .reward__wear`,
  game: KID_WORDS,
} as const;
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

/**
 * TASK-0050: an element's box, read with a retry. Right after a client-side navigation the
 * locator can still resolve to an element of the previous page that is detached a moment later,
 * so `boundingBox()` returns null. A box that stays null fails with a clear message.
 */
async function boxOf(locator: Locator, what: string): Promise<Box> {
  const found: { box: Box | null } = { box: null };
  await expect
    .poll(async () => (found.box = await locator.boundingBox()) !== null, {
      message: `${what} has no position on the page`,
    })
    .toBe(true);
  return found.box!;
}

/** The heading and language-button checks for the page as it is now. */
async function expectReadableTop(page: Page, label: string, hasSwitcher: boolean) {
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading, `${label}: heading`).toBeVisible();
  const h1 = await boxOf(heading, `${label}: heading`);
  const viewport = page.viewportSize()!;
  expect(h1.x, `${label}: heading starts on screen`).toBeGreaterThanOrEqual(0);
  expect(h1.x + h1.width, `${label}: heading ends on screen`).toBeLessThanOrEqual(viewport.width);
  if (!hasSwitcher) return;
  // The page's first "Language" group (the admin form has its own language choice further down).
  const switcher = page.getByRole('group', { name: /^(language|språk|langue)$/i }).first();
  await expect(switcher, `${label}: language buttons`).toBeVisible();
  const box = await boxOf(switcher, `${label}: language buttons`);
  expect(intersects(box, h1), `${label}: language buttons cover the heading`).toBe(false);
  for (const button of await switcher.getByRole('button').all()) {
    const b = await boxOf(button, `${label}: a language button`);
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
    const b = await boxOf(button, `${label}: a sound switch`);
    expect(intersects(b, h1), `${label}: a sound switch covers the heading`).toBe(false);
    expect(intersects(b, box), `${label}: a sound switch covers the language buttons`).toBe(false);
    expect(b.x, `${label}: sound switch starts on screen`).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, `${label}: sound switch on screen`).toBeLessThanOrEqual(viewport.width);
    expect(b.height, `${label}: sound switch >= 44 px`).toBeGreaterThanOrEqual(44);
  }
}

/** The few DOM members the mid-word check uses (the e2e tsconfig has no DOM lib). */
type WordRect = { width: number; bottom: number };
type WordNode = {
  textContent: string | null;
  parentElement: WordElement | null;
};
type WordElement = {
  clientWidth: number;
  textContent: string | null;
  style: { whiteSpace: string };
  appendChild(child: WordElement): void;
  remove(): void;
  getBoundingClientRect(): WordRect;
};
type WordDoc = {
  createTreeWalker(root: WordElement, whatToShow: number): { nextNode(): WordNode | null };
  createRange(): {
    setStart(node: WordNode, offset: number): void;
    setEnd(node: WordNode, offset: number): void;
    getClientRects(): ArrayLike<WordRect>;
  };
  createElement(tag: string): WordElement;
};
type WordWindow = {
  document: WordDoc;
  getComputedStyle(el: WordElement): { paddingLeft: string; paddingRight: string };
};

/**
 * BUG-0019, BUG-0021: words in these labels wrap only between words. A word whose parts sit on
 * two lines is a mid-word break, unless the word alone is wider than the element's content box
 * (then breaking it is the only way to avoid sideways scroll). A hyphen in the text ("Anker-
 * klistremerke") is a normal place to wrap, so the parts on each side count as separate words.
 */
async function expectWholeWords(page: Page, label: string, selector: string) {
  const broken = await page.locator(selector).evaluateAll((elements) => {
    const win = globalThis as unknown as WordWindow;
    const doc = win.document;
    const SHOW_TEXT = 4;
    const found: string[] = [];
    for (const el of elements as unknown as WordElement[]) {
      if (el.clientWidth === 0) continue; // not rendered
      const pad = win.getComputedStyle(el);
      const room = el.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
      const walker = doc.createTreeWalker(el, SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? '';
        for (const match of text.matchAll(/[^\s\-‐]+/g)) {
          const range = doc.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const lines = new Set(
            Array.from(range.getClientRects())
              .filter((r) => r.width > 0)
              .map((r) => Math.round(r.bottom)),
          );
          if (lines.size < 2 || !node.parentElement) continue;
          const probe = doc.createElement('span');
          probe.style.whiteSpace = 'nowrap';
          probe.textContent = match[0];
          node.parentElement.appendChild(probe);
          const width = probe.getBoundingClientRect().width;
          probe.remove();
          if (width <= room) found.push(`"${match[0]}" in "${el.textContent?.trim()}"`);
        }
      }
    }
    return found;
  });
  expect(broken, `${label}: words broken in the middle although they fit`).toEqual([]);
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
  { hasSwitcher = true, wholeWords }: { hasSwitcher?: boolean; wholeWords?: string } = {},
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
      if (wholeWords) await expectWholeWords(page, label, wholeWords);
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
      await checkPage(page, testInfo, 'home', lang, { wholeWords: PAGE_WORDS.home });

      // Links keep the language without saving it on the shared account. TASK-0050: opened with
      // the keyboard; after the 200% text pass the phone emulation can keep a zoomed, shifted
      // view, so a tap at the link's coordinates sometimes lands on an app card instead.
      const settingsLink = page.getByRole('link', { name: /^(settings|innstillinger|réglages)$/i });
      await settingsLink.focus();
      await settingsLink.press('Enter');
      await expect(page).toHaveURL(/\/settings$/);
      await expect(
        page.getByRole('heading', { level: 1, name: SETTINGS_TITLE[lang], exact: true }),
      ).toBeVisible();
      await checkPage(page, testInfo, 'settings', lang, {
        hasSwitcher: false,
        wholeWords: PAGE_WORDS.settings,
      });

      // ENH-0035: My rewards (track grid, progress text).
      await page.goto('/rewards');
      await showInLanguage(page, lang);
      await expect(page.getByTestId('rewards-next')).toBeVisible();
      await checkPage(page, testInfo, 'rewards', lang, { wholeWords: PAGE_WORDS.rewards });

      await page.goto('/apps/tell-time');
      await showInLanguage(page, lang);
      // The game host shows the game's own title as the page heading.
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/^SkillQuest$/);
      await checkPage(page, testInfo, 'apps-tell-time', lang, { wholeWords: PAGE_WORDS.game });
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
