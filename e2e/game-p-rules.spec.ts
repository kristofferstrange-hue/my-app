import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';
import { postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isLocalTarget, uniqueUsername } from './helpers/env';
import { deleteLearner, signInAsAdmin } from './helpers/seed';

/**
 * ENH-0055: the global `p` default on game pages is `:where(.hello) p` (specificity 0,0,1), so a
 * game's own one-class `p` rule wins. Before, `.hello p` (0,1,1) silently cancelled their
 * max-width and font-size; among other things Otto's bubble in a game was up to 32rem wide on a
 * desktop instead of its 18rem (288 px). Checked with his longest line in every game at 1280 px.
 */

const GAMES = [
  { id: 'math', option: '.m-option' },
  { id: 'pattern-hunt', option: '.ph-option' },
  { id: 'world-trip', option: '.wt-option' },
  { id: 'fraction-bakery', option: '.fb-option' },
  { id: 'measure-lab', option: '.ml-option' },
  { id: 'tell-time', option: '.tt-option', mode: 'tt-mode-read-clock' },
] as const;

/** Otto's longest in-game line in English. */
function longestLine(): string {
  const url = new URL('../src/client/i18n/en/mascot.json', import.meta.url);
  const { game } = JSON.parse(readFileSync(url, 'utf8')) as {
    game: { right: Record<string, string>; wrong: Record<string, string> };
  };
  return [...Object.values(game.right), ...Object.values(game.wrong)].sort(
    (a, b) => b.length - a.length,
  )[0]!;
}

test.describe('game p rules win over the page default (ENH-0055)', () => {
  test.skip(!isLocalTarget(), 'creates a kid');
  test.describe.configure({ timeout: 120_000 });
  test.use({ viewport: { width: 1280, height: 800 } });

  let kid: { username: string } | undefined;
  test.afterEach(() => {
    deleteLearner(kid);
    kid = undefined;
  });

  test("Otto's bubble keeps its 18rem cap in every game at 1280 px", async ({
    page,
    pageErrors,
  }) => {
    kid = { username: uniqueUsername('hello-p') };
    const pin = '2468';
    await signInAsAdmin(page);
    const created = await postJson(page.request, '/api/admin/users', {
      username: kid.username,
      pin,
      role: 'learner',
      language: 'en',
    });
    expect(created.status()).toBe(201);
    await logout(page);
    await loginViaApi(page, { username: kid.username, pin });
    await page.clock.setFixedTime(Date.UTC(2026, 11, 8, 10));
    const text = longestLine();

    for (const game of GAMES) {
      await page.goto(`/apps/${game.id}`);
      if ('mode' in game) await page.getByTestId(game.mode).click();
      await page.locator(game.option).first().click();
      const line = page.getByTestId('game-mascot').locator('.game-mascot__line');
      await expect(line).toBeVisible();
      // The page default no longer outranks a one-class game rule.
      const old = await page.evaluate(() => {
        const sheets = (
          globalThis as unknown as {
            document: {
              styleSheets: ArrayLike<{ cssRules: ArrayLike<{ selectorText?: string }> }>;
            };
          }
        ).document.styleSheets;
        return Array.from(sheets).flatMap((s) =>
          Array.from(s.cssRules)
            .map((r) => r.selectorText)
            .filter((t) => t === '.hello p'),
        );
      });
      expect(old, `${game.id}: a ".hello p" rule is back`).toEqual([]);
      await expect(line, `${game.id}: bubble max-width`).toHaveCSS('max-width', '288px');
      await line.evaluate((el, t) => {
        (el as unknown as { textContent: string }).textContent = t;
      }, text);
      const b = (await line.boundingBox())!;
      expect(b.width, `${game.id}: bubble wider than 18rem`).toBeLessThanOrEqual(288.5);
    }
    expect(pageErrors).toEqual([]);
  });
});
