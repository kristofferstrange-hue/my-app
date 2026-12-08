import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';

/**
 * Admin console: each kid's games, level, XP and last played (ENH-0018).
 *
 * Seeds its own kids through the API (admin creates them, the kid plays a round of each game
 * through `POST /api/apps/:id/results`), so it writes data and skips on production.
 */

test.skip(isProductionTarget(), 'creates users and game results (writes data)');

const TEXT = {
  en: {
    button: 'English',
    users: 'Users',
    progress: (name: string) => `Progress for ${name}`,
    panel: (name: string) => `Games ${name} has played`,
    math: 'Math',
    tellTime: 'Tell the time',
    level: 'Level',
    xp: 'XP',
    lastPlayed: 'Last played',
    today: '(today)',
    none: 'Has not played yet.',
  },
  nb: {
    button: 'Norsk (bokmål)',
    users: 'Brukere',
    progress: (name: string) => `Fremgang for ${name}`,
    panel: (name: string) => `Spill ${name} har spilt`,
    math: 'Matte',
    tellTime: 'Lær klokka',
    level: 'Nivå',
    xp: 'XP',
    lastPlayed: 'Sist spilt',
    today: '(i dag)',
    none: 'Har ikke spilt ennå.',
  },
};
type Lang = keyof typeof TEXT;

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** A math round with every answer right, and a tell-time round with half right. */
const MATH_ROUND = {
  answers: Array.from({ length: 10 }, (_, i) => ({
    a: 2,
    op: '+',
    b: i,
    blank: 'c',
    chosen: 2 + i,
    ms: 2000,
  })),
};
const TELL_TIME_ROUND = {
  answers: Array.from({ length: 10 }, (_, i) => ({
    h: (i % 12) + 1,
    m: 0,
    chosen: { h: i % 2 === 0 ? (i % 12) + 1 : ((i + 5) % 12) + 1, m: 0 },
    ms: 1500,
  })),
};

/** Creates a kid (as the signed-in admin page) and, if asked, plays one round of each game. */
async function seedKid(page: Page, play: boolean): Promise<string> {
  const username = uniqueUsername(play ? 'player' : 'fresh');
  const created = await postJson(page.request, '/api/admin/users', {
    username,
    pin: '4321',
    role: 'learner',
    language: 'en',
  });
  expect(created.status()).toBe(201);
  if (!play) return username;

  const kid = await page
    .context()
    .browser()!
    .newContext({ baseURL: test.info().project.use.baseURL });
  try {
    expect(
      (await postJson(kid.request, '/api/auth/login', { username, pin: '4321' })).status(),
    ).toBe(200);
    for (const [app, round] of [
      ['math', MATH_ROUND],
      ['tell-time', TELL_TIME_ROUND],
    ] as const) {
      const res = await postJson(kid.request, `/api/apps/${app}/results`, round);
      expect(res.status(), await res.text()).toBe(200);
    }
    // A kid may not read the overview.
    const denied = await kid.request.get('/api/admin/progress');
    expect(denied.status()).toBe(403);
    expect(await errorCode(denied)).toBe('FORBIDDEN');
  } finally {
    await kid.close();
  }
  return username;
}

async function openAdmin(page: Page, lang: Lang) {
  // Switch the UI only: never store the language on the shared admin account.
  // TASK-0055: add the route BEFORE the page loads. page.route turns on request interception;
  // in Chromium a fetch that starts while it is being turned on (here the page's own
  // /api/admin/progress) never gets a request or response event in Playwright, so the
  // waitForResponse in the test waited until the 90 s test timeout.
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.goto('/admin');
  await page.getByRole('button', { name: TEXT[lang].button }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

for (const [lang, locale] of [
  ['en', 'en-US'],
  ['nb', 'nb-NO'],
] as const) {
  test.describe(`admin sees each kid's progress (${lang})`, () => {
    test.use({ locale });
    test.setTimeout(90_000);

    test("a kid's games with level, XP and last played; a new kid has not played", async ({
      page,
      pageErrors,
    }) => {
      const t = TEXT[lang];
      await loginViaApi(page, requireCredentials('admin'));
      const player = await seedKid(page, true);
      const fresh = await seedKid(page, false);

      // The levels and XP the server stored, to compare with what the page shows.
      const api = await page.request.get('/api/admin/progress');
      expect(api.status()).toBe(200);
      const apiText = await api.text();
      expect(apiText).not.toMatch(/pbkdf2|pin_?hash|"data"/i);

      const loaded = page.waitForResponse((r) => r.url().endsWith('/api/admin/progress'));
      await openAdmin(page, lang);
      expect((await loaded).status()).toBe(200);
      const users = page.getByRole('region', { name: t.users });

      const toggle = users.getByRole('button', { name: t.progress(player) });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const panel = users.getByRole('group', { name: t.panel(player) });
      const games = panel.getByRole('listitem');
      await expect(games).toHaveCount(2);
      for (const name of [t.math, t.tellTime]) {
        const game = games.filter({ hasText: name });
        await expect(game).toContainText(t.level);
        await expect(game).toContainText(t.xp);
        await expect(game).toContainText(t.lastPlayed);
        await expect(game).toContainText(t.today);
      }
      // The level and XP shown are the stored ones.
      const body = JSON.parse(apiText) as {
        users: { userId: number; apps: { appId: string; level: number; xp: number }[] }[];
      };
      const playerId = Number(
        (await (await page.request.get('/api/admin/users')).json()).users.find(
          (u: { username: string }) => u.username === player,
        ).id,
      );
      expect(playerId).toBeGreaterThan(0);
      const stored = body.users.find((u) => u.userId === playerId);
      const storedMath = stored?.apps.find((a) => a.appId === 'math');
      expect(storedMath?.xp).toBeGreaterThan(0);
      const math = games.filter({ hasText: t.math });
      await expect(math.locator('dd').nth(0)).toHaveText(String(storedMath?.level));
      await expect(math.locator('dd').nth(1)).toHaveText(String(storedMath?.xp));

      // Keyboard: the toggle closes again with Enter.
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(panel).toHaveCount(0);

      await users.getByRole('button', { name: t.progress(fresh) }).click();
      await expect(users.getByRole('group', { name: t.panel(fresh) })).toHaveText(t.none);
      await expectNoA11yViolations(page);
      expect(pageErrors).toEqual([]);
    });
  });
}

test('progress rows fit a 320 px phone with 200% text (BUG-0007 area)', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 640 });
  await loginViaApi(page, requireCredentials('admin'));
  const player = await seedKid(page, true);
  await openAdmin(page, 'en');
  await page.evaluate(() => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
  });
  await page.getByRole('button', { name: TEXT.en.progress(player) }).click();
  const games = page.getByRole('group', { name: TEXT.en.panel(player) }).getByRole('listitem');
  await expect(games).toHaveCount(2);

  const overflow = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return el.scrollWidth - el.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
  // The two game rows do not overlap each other.
  const a = (await games.nth(0).boundingBox())!;
  const b = (await games.nth(1).boundingBox())!;
  expect(a.y + a.height).toBeLessThanOrEqual(b.y);
  for (const box of [a, b]) expect(box.x + box.width).toBeLessThanOrEqual(320);
});
