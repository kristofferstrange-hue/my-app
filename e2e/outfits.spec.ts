import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations, waitForAnimationsToFinish } from './helpers/a11y';
import { errorCode, patchJson, postJson } from './helpers/api';
import { logout } from './helpers/auth';
import { isLocalTarget } from './helpers/env';
import { deleteLearner, SEEDED_TIMEOUT_MS, seedLearner, type SeededLearner } from './helpers/seed';

/**
 * Otto outfits (ENH-0040): a kid with seeded reward XP puts an unlocked outfit on Otto on
 * "My rewards". Otto then wears it on the home page and in a game, after a reload and after
 * signing in again (stored on the server). A locked outfit is a disabled button, and the API
 * refuses it with 409 NOT_UNLOCKED. Every outfit keeps the home page usable at 320 px with
 * 200% text. Seeds the local D1, so it runs on the local target only.
 */

test.skip(!isLocalTarget(), 'seeds reward XP in the local database');

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const homeOtto = (page: Page) => page.locator('[data-testid="mascot-greeting"] svg');

test.describe('Otto outfits (ENH-0040)', () => {
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });

  let kid: SeededLearner | undefined;
  test.afterEach(() => deleteLearner(kid));

  test('put on an unlocked outfit: Otto wears it at home, in games, after reload and sign-in', async ({
    page,
    pageErrors,
    cspViolations,
  }) => {
    // 3600 reward XP: scarf, life ring and telescope unlocked; captain's hat (4600) locked.
    kid = await seedLearner(page, 'otto', { language: 'en', rewardXp: 3600 });

    await page.goto('/rewards');
    await expect(page.getByTestId('outfit-wearing')).toHaveText('Otto is wearing no outfit.');
    const locked = page.locator('[data-reward-id="captain-hat"]').getByRole('button');
    await expect(locked).toBeDisabled();
    await expect(locked).toHaveText('Unlocks at 4600 XP');

    await page.getByRole('button', { name: 'Put on: Telescope for Otto' }).click();
    await expect(page.getByTestId('outfit-wearing')).toHaveText(
      'Otto is wearing: Telescope for Otto',
    );
    await expect(page.locator('.rewards__outfit svg')).toHaveAttribute('data-outfit', 'telescope');
    await waitForAnimationsToFinish(page);
    await expectNoA11yViolations(page);

    // Stored on the server: a reload, the home page and a game all show it.
    await page.reload();
    await expect(page.getByTestId('outfit-wearing')).toHaveText(
      'Otto is wearing: Telescope for Otto',
    );
    await page.goto('/');
    await expect(homeOtto(page)).toHaveAttribute('data-outfit', 'telescope');
    await expect(homeOtto(page).locator('[data-outfit-layer="telescope"]')).toHaveCount(1);
    // In a game: Otto reacts to an answer (any answer) wearing it.
    await page.goto('/apps/math');
    await page
      .getByRole('group', { name: 'Choose the answer' })
      .getByRole('button')
      .first()
      .click();
    await expect(page.locator('.game-mascot svg.mascot')).toHaveAttribute(
      'data-outfit',
      'telescope',
    );

    // The API refuses a locked outfit and changes nothing.
    const refused = await patchJson(page.request, '/api/me/rewards', { equipped: 'captain-hat' });
    expect(refused.status()).toBe(409);
    expect(await errorCode(refused)).toBe('NOT_UNLOCKED');
    const rewards = (await (await page.request.get('/api/me/rewards')).json()) as {
      rewards: { equipped: string | null };
    };
    expect(rewards.rewards.equipped).toBe('telescope');

    // Signing in again (another device): Otto wears it straight away on the home page.
    await logout(page);
    const login = await postJson(page.request, '/api/auth/login', kid);
    expect(login.status()).toBe(200);
    await page.goto('/');
    await expect(homeOtto(page)).toHaveAttribute('data-outfit', 'telescope');

    // "No outfit": Otto looks as before.
    await page.goto('/rewards');
    await page.getByRole('button', { name: 'No outfit' }).click();
    await expect(page.getByTestId('outfit-wearing')).toHaveText('Otto is wearing no outfit.');
    await page.goto('/');
    await expect(homeOtto(page)).not.toHaveAttribute('data-outfit', /.*/);
    await expect(homeOtto(page).locator('.mascot__outfit')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
  });

  test('every outfit: home at 320 px with 200% text, face visible, no motion when reduced', async ({
    page,
    pageErrors,
  }, testInfo) => {
    kid = await seedLearner(page, 'ottol', { language: 'en', rewardXp: 9000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 640 });

    for (const id of ['scarf', 'life-ring', 'telescope', 'captain-hat', 'pirate-hat']) {
      const res = await patchJson(page.request, '/api/me/rewards', { equipped: id });
      expect(res.status(), id).toBe(200);
      await page.goto('/');
      const otto = homeOtto(page);
      await expect(otto).toHaveAttribute('data-outfit', id);
      await expect(otto).not.toHaveClass(/mascot--animate/);
      await page.evaluate(() => {
        (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
      });
      const width = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scroll: el.scrollWidth, client: el.clientWidth };
      });
      expect(width.scroll, `${id}: no sideways scrolling`).toBeLessThanOrEqual(width.client);
      const ottoBox = (await otto.boundingBox())!;
      const lineBox = (await page.locator('[data-testid="mascot-greeting"] p').boundingBox())!;
      expect(ottoBox.x + ottoBox.width, `${id}: Otto on screen`).toBeLessThanOrEqual(320);
      expect(overlaps(ottoBox, lineBox), `${id}: Otto clear of his line`).toBe(false);
      // The face is painted after (on top of) the outfit layer.
      const faceAfterOutfit = await otto.evaluate((node) => {
        type El = {
          querySelectorAll(s: string): Iterable<unknown>;
          querySelector(s: string): unknown;
        };
        const svg = node as unknown as El;
        const all = [...svg.querySelectorAll('*')];
        const outfit = all.indexOf(svg.querySelector('.mascot__outfit'));
        return outfit >= 0 && outfit < all.indexOf(svg.querySelector('.mascot__face'));
      });
      expect(faceAfterOutfit, id).toBe(true);
      await otto.screenshot({ path: testInfo.outputPath(`otto-${id}.png`) });
    }
    expect(pageErrors).toEqual([]);
  });
});
