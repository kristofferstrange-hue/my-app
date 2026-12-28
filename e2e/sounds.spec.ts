import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget } from './helpers/env';
import { signInAsAdmin } from './helpers/seed';

/**
 * Sounds and music (ENH-0030): the Music and Sounds switches, per kid per device, and the
 * autoplay rules. Audio itself is checked through a small spy on the Web Audio API (set up
 * before the page loads): how many AudioContexts were made, how many notes were started, and
 * whether the music loop (the only gain node that starts at the music volume, 0.12) is still
 * connected.
 */

const MUSIC = /^(music|musikk|musique)$/i;
const SOUNDS = /^(sounds|lyder|sons)$/i;
const SOUND_GROUP = /^(sound|lyd|son)$/i;

/** Browser globals used in page functions (the e2e tsconfig has no DOM lib). */
type SpyWindow = {
  __audio: { contexts: number; notes: number; music: { first?: number; off?: boolean }[] };
};

async function spyOnAudio(page: Page) {
  await page.addInitScript(() => {
    const w = globalThis as unknown as SpyWindow & {
      AudioContext?: { prototype: Record<string, unknown> } & (new () => unknown);
    };
    const spy: SpyWindow['__audio'] = { contexts: 0, notes: 0, music: [] };
    w.__audio = spy;
    const Real = w.AudioContext;
    if (!Real) return;
    const proto = Real.prototype as unknown as {
      createGain(): { gain: { setValueAtTime(v: number, t: number): unknown }; disconnect(): void };
      createOscillator(): { start(t?: number): void };
    };
    const createGain = proto.createGain;
    proto.createGain = function (this: unknown) {
      const node = createGain.call(this);
      const record: { first?: number; off?: boolean } = {};
      spy.music.push(record);
      const set = node.gain.setValueAtTime.bind(node.gain);
      node.gain.setValueAtTime = (v: number, t: number) => {
        if (record.first === undefined) record.first = v;
        return set(v, t);
      };
      const disconnect = node.disconnect.bind(node);
      node.disconnect = () => {
        record.off = true;
        disconnect();
      };
      return node;
    };
    const createOscillator = proto.createOscillator;
    proto.createOscillator = function (this: unknown) {
      const osc = createOscillator.call(this);
      const start = osc.start.bind(osc);
      osc.start = (t?: number) => {
        spy.notes++;
        start(t);
      };
      return osc;
    };
    w.AudioContext = class extends (Real as unknown as new () => object) {
      constructor() {
        super();
        spy.contexts++;
      }
    } as never;
  });
}

const audioState = (page: Page) =>
  page.evaluate(() => {
    const spy = (globalThis as unknown as SpyWindow).__audio;
    return {
      contexts: spy.contexts,
      notes: spy.notes,
      musicPlaying: spy.music.some((g) => Math.abs((g.first ?? 0) - 0.12) < 1e-6 && !g.off),
    };
  });

const musicButton = (page: Page) => page.getByRole('button', { name: MUSIC });
const soundsButton = (page: Page) => page.getByRole('button', { name: SOUNDS });

test.describe('sounds and music (ENH-0030)', () => {
  test.beforeEach(async ({ page }) => {
    await spyOnAudio(page);
  });

  test('not on the sign-in page', async ({ gotoApp, page }) => {
    await gotoApp('/login');
    await expect(page.getByLabel(LABELS.username)).toBeVisible();
    await expect(page.getByRole('group', { name: SOUND_GROUP })).toHaveCount(0);
    await expect(musicButton(page)).toHaveCount(0);
  });

  test('home: two toggles, Music off and Sounds on by default, >= 44 px, keyboard usable', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    const group = page.getByRole('group', { name: SOUND_GROUP });
    await expect(group).toBeVisible();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'true');
    for (const button of [musicButton(page), soundsButton(page)]) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    // Nothing plays (no AudioContext at all) before the kid taps something.
    expect(await audioState(page)).toMatchObject({ contexts: 0, musicPlaying: false });

    await soundsButton(page).focus();
    await page.keyboard.press('Space');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expectNoA11yViolations(page);
  });

  test('reduced motion: Sounds starts off', async ({ gotoApp, page }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('music: on plays, off stops, hidden page pauses, remembered after reload, stops on sign-out', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await musicButton(page).click();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await audioState(page)).musicPlaying).toBe(true);

    await musicButton(page).click();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
    expect((await audioState(page)).musicPlaying).toBe(false);

    await musicButton(page).click();
    await expect.poll(async () => (await audioState(page)).musicPlaying).toBe(true);
    // Another tab or app: stops; back again: plays again.
    await page.evaluate(() => {
      const d = (globalThis as unknown as { document: Record<string, unknown> }).document;
      Object.defineProperty(d, 'visibilityState', { configurable: true, get: () => 'hidden' });
      (d as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(
        new (globalThis as unknown as { Event: new (t: string) => unknown }).Event(
          'visibilitychange',
        ),
      );
    });
    expect((await audioState(page)).musicPlaying).toBe(false);
    await page.evaluate(() => {
      const d = (globalThis as unknown as { document: Record<string, unknown> }).document;
      Object.defineProperty(d, 'visibilityState', { configurable: true, get: () => 'visible' });
      (d as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent(
        new (globalThis as unknown as { Event: new (t: string) => unknown }).Event(
          'visibilitychange',
        ),
      );
    });
    expect((await audioState(page)).musicPlaying).toBe(true);

    // Remembered after a reload, but nothing plays until the next tap (autoplay rules).
    await page.reload();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await audioState(page)).toMatchObject({ contexts: 0, musicPlaying: false });
    await page.getByRole('heading', { level: 1 }).click();
    await expect.poll(async () => (await audioState(page)).musicPlaying).toBe(true);

    // Sign-out: silence at once; the sign-in page has no switches.
    await page.getByRole('button', { name: LABELS.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await audioState(page)).musicPlaying).toBe(false);
    await expect(musicButton(page)).toHaveCount(0);
  });

  test('per kid: another user on the same device gets their own settings', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    test.setTimeout(90_000);
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await soundsButton(page).click();
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: LABELS.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);

    await signInAsAdmin(page); // a different user, same browser storage
    await gotoApp('/');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: LABELS.signOut }).click();
    await expect(page).toHaveURL(/\/login$/);

    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'false');
  });

  // BUG-0046: SQLite gives a deleted kid's id to the next new kid. `/api/me` is answered with a
  // changed `createdAt`, so the test does not depend on today's date.
  test('a new kid with a deleted kid’s id gets the defaults; a kid from before keeps their choice', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    let createdAt = '';
    let id = 0;
    await page.route('**/api/me', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { user: { id: number; createdAt: string } };
      id = body.user.id;
      await route.fulfill({ response, json: { ...body, user: { ...body.user, createdAt } } });
    });
    type WithStorage = {
      localStorage: { setItem(k: string, v: string): void; getItem(k: string): string | null };
    };
    /** Leaves the switches of a kid with this id as the app before v2 stored them. */
    const leaveOldChoice = () =>
      page.evaluate(
        (key) =>
          (globalThis as unknown as WithStorage).localStorage.setItem(
            key,
            '{"music":true,"sounds":false}',
          ),
        `skillquest.sound.v1.${id}`,
      );
    const oldChoice = () =>
      page.evaluate(
        (key) => (globalThis as unknown as WithStorage).localStorage.getItem(key),
        `skillquest.sound.v1.${id}`,
      );

    // A new kid; the deleted kid with the same id had Music on and Sounds off.
    createdAt = '2030-01-01T10:00:00.000Z';
    await gotoApp('/');
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
    await leaveOldChoice();
    await page.reload();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await oldChoice()).toBeNull();

    // A kid who had an account before the new key: their choice moves along.
    createdAt = '2026-11-28T10:00:00.000Z';
    await leaveOldChoice();
    await page.reload();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'false');
    expect(await oldChoice()).toBeNull();
    await page.reload();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'true');
  });

  test('in a game: switches shown; an answer makes a sound only with Sounds on', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/apps/tell-time');
    const options = page
      .getByRole('group', { name: /^(choose the time|velg tiden|choisis l’heure)$/i })
      .getByRole('button');
    await expect(page.getByRole('group', { name: SOUND_GROUP })).toBeVisible();

    // Sounds off: the answer is shown, but no note is played. ENH-0011: the game opens on its
    // mode picker; that tap comes after Sounds off, so it plays no click either.
    await soundsButton(page).click();
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('tt-mode-read-clock').click();
    await expect(options.first()).toBeVisible();
    await options.first().click();
    await expect(page.getByTestId('game-mascot')).toBeVisible();
    expect((await audioState(page)).notes).toBe(0);

    // Sounds on again (that tap clicks), and the next answer cheers or comforts.
    await soundsButton(page).click();
    await expect(soundsButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await audioState(page)).notes).toBeGreaterThan(0);
    const before = (await audioState(page)).notes;
    await page
      .getByRole('button', { name: /^(next|neste|suivant|got it|skjønner!|j’ai compris)$/i })
      .click();
    await expect(options.first()).toBeEnabled();
    await options.first().click();
    await expect(page.getByTestId('game-mascot')).toBeVisible();
    await expect.poll(async () => (await audioState(page)).notes).toBeGreaterThan(before + 1);
  });

  test('settings page has the same switches, accessible', async ({ gotoApp, page }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/settings');
    await expect(
      page.getByRole('heading', { level: 2, name: /music|musikk|musique/i }),
    ).toBeVisible();
    await expect(musicButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expectNoA11yViolations(page);
  });
});
