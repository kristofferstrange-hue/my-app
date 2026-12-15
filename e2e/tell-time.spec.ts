import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations, waitForAnimationsToFinish } from './helpers/a11y';
import { loginAsLearner } from './helpers/auth';
import { isLocalTarget, isProductionTarget } from './helpers/env';
import { expectWholeWords } from './helpers/words';
import { deleteLearner, SEEDED_TIMEOUT_MS, seedLearner, type SeededProgress } from './helpers/seed';
import { timeInWords } from '../src/apps/tell-time/logic/wording';

/**
 * "Tell the time" (ENH-0010): home card -> a full round of 10 in nb -> "Du fikk N av 10" ->
 * back home. A wrong answer shows "Slik leser du klokka" with labelled hands and a "Skjønner!"
 * button (ENH-0013). A kid on level 4 levels up to 5, and the longest level-5 wordings fit a
 * 375 px phone (ENH-0031). Two hard rounds drop a kid back a level kindly, with XP kept, and
 * wrong times come back tagged in the next round (ENH-0032). Right answers in a row show a
 * streak counter, and the result shows stars, XP with the streak bonus, the level badge and
 * what's next (ENH-0012). Otto cheers on a right answer, helps gently on a wrong one and reacts
 * to the round on the result screen, without pushing Next or the clock off a phone (ENH-0027).
 * Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random, so the spec reads the time off the clock's hand angles
 * (`data-hour-angle` / `data-minute-angle`) and uses the app's own wording to find the answer.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

const NB = {
  card: 'Lær klokka',
  clock: 'Analog klokke',
  options: 'Velg tiden',
  next: 'Neste',
  finish: 'Se resultatet',
  gotIt: 'Skjønner!',
  why: 'Slik leser du klokka',
  hourHand: 'Den korte viseren viser timen.',
  minuteHand: 'Den lange viseren viser minuttene.',
  handWords: { hour: 'time', minute: 'minutter' },
  right: 'Riktig!',
  wrong: (time: string) => `Ikke helt. Riktig svar er: ${time}`,
  result: (n: number) => `Du fikk ${n} av 10`,
  levelUp: (n: number) => `Nytt nivå! Du er nå på nivå ${n}.`,
  home: 'Tilbake til startsiden',
  again: 'Spill igjen',
  // ENH-0032
  stay: (n: number) => `Du blir på nivå ${n}. Bare fortsett å øve!`,
  dropTo1:
    'La oss øve litt mer på hele timer. Du er på nivå 1 nå, og du beholder alle poengene dine.',
  practise: 'La oss øve på disse igjen',
  retryTag: 'Den prøver vi igjen',
  nudge: 'Ta den tiden du trenger. Se på den korte viseren først.',
  // ENH-0012
  streak: (n: number) => `${n} på rad!`,
  stars: (n: number) => `${n} av 3 stjerner`,
  xpBonus: (xp: number, bonus: number) => `+${xp} XP, inkludert +${bonus} i rekkebonus`,
  badge: (level: number, xp: number) => `Nivå ${level}, ${xp} XP`,
  goalTwo: (n: number) => `Få 9 av 10 to runder på rad for å nå nivå ${n}`,
  goalTop: 'Høyeste nivå!',
  // ENH-0027 (mascot namespace)
  ottoRight: ['Kjempebra!', 'Bra jobba!', 'Du klarte det!'],
  ottoWrong: [
    'Nesten! Vi ser på det sammen.',
    'Godt forsøk! La oss se på viserne.',
    'Nesten der! Vi finner ut av det sammen.',
  ],
  ottoRoundCheer: 'For en runde! Jeg er stolt av deg!',
};

/** The same texts in English (ENH-0012 screenshots and checks). */
const EN = {
  card: 'Tell the time',
  clock: 'Analog clock',
  options: 'Choose the time',
  next: 'Next',
  finish: 'See my result',
  result: (n: number) => `You got ${n} of 10`,
  levelUp: (n: number) => `Level up! You are now on level ${n}.`,
  streak: (n: number) => `${n} in a row!`,
  stars: (n: number) => `${n} of 3 stars`,
  xpBonus: (xp: number, bonus: number) => `+${xp} XP, including +${bonus} streak bonus`,
  badge: (level: number, xp: number) => `Level ${level}, ${xp} XP`,
  goalTwo: (n: number) => `Get 9 of 10 two rounds in a row to reach level ${n}`,
  gotIt: 'Got it',
  why: 'How to read it',
  // ENH-0027 (mascot namespace)
  ottoRight: ['Great job!', 'Well done!', "You've got it!"],
  ottoWrong: [
    "Almost! Let's look together.",
    "Good try! Let's look at the hands.",
    "Nearly there! Let's work it out together.",
  ],
  ottoRoundCheer: "What a round! I'm proud of you!",
};

/** Matches exactly one of `lines` (Otto's lines vary from question to question). */
function oneOf(lines: string[], prefix = ''): RegExp {
  const alts = lines.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp(`^${prefix}(${alts})$`);
}

/** Tell-time progress data version 2 (ENH-0032) with nothing in it yet. */
const V2_EMPTY = {
  rounds: 0,
  best: 0,
  last: 0,
  lastPlayedAt: null,
  goodRounds: 0,
  hardRounds: 0,
  tricky: [],
  lastChange: null,
  lastNote: null,
  lastWrong: [],
  lastLearned: 0,
};

/** Browser globals used inside page functions (the e2e tsconfig has no DOM lib). */
type BrowserDoc = {
  document: { documentElement: { scrollWidth: number; clientWidth: number } };
};

/** Switch the page to nb without storing it on the shared learner account (see home.spec.ts). */
async function showInNorwegian(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
}

/** The time on the clock, read from the hand angles. */
async function timeOnClock(page: Page, name = NB.clock): Promise<{ h: number; m: number }> {
  const clock = page.getByRole('img', { name });
  const hour = Number(await clock.getAttribute('data-hour-angle'));
  const minute = Number(await clock.getAttribute('data-minute-angle'));
  return { h: Math.floor(hour / 30) || 12, m: minute / 6 };
}

/** ENH-0011: the game opens on the mode picker; start "Read the clock" (or "Match the clock"). */
async function pickMode(page: Page, mode: 'read-clock' | 'match-clock' = 'read-clock') {
  await page.getByTestId(`tt-mode-${mode}`).click();
  await expect(page.getByTestId('tt-progress')).toBeVisible();
}

async function openGame(page: Page) {
  await page.goto('/');
  await showInNorwegian(page);
  await page.getByRole('link', { name: NB.card }).click();
  await expect(page).toHaveURL(/\/apps\/tell-time$/);
  await pickMode(page);
  await expect(page.getByRole('img', { name: NB.clock })).toBeVisible();
}

test.describe('tell the time (nb)', () => {
  test('plays a full round of 10 and returns home with progress', async ({ page, pageErrors }) => {
    await loginAsLearner(page);
    await openGame(page);
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');

    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Spørsmål ${i + 1} av 10`)).toBeVisible();
      await expect(options).toHaveCount(4);
      const right = timeInWords(await timeOnClock(page), 'nb');
      const texts = await options.allTextContents();
      expect(new Set(texts).size, 'four different times').toBe(4);
      expect(texts).toContain(right);

      const status = page.getByRole('status');
      const feedback = page.getByTestId('tt-feedback');
      const why = status.getByTestId('tt-why');
      const clock = page.getByRole('img', { name: NB.clock });
      // Nothing gives the answer away before the kid picks.
      await expect(why).toHaveCount(0);
      await expect(clock).not.toHaveAttribute('data-highlight', 'true');
      // A real look at the clock: answers under 300 ms earn no XP (ENH-0012).
      await page.waitForTimeout(350);
      if (i === 0) {
        // One wrong answer: red, with a cross and the right answer in words.
        const wrong = texts.find((t) => t !== right)!;
        await options.filter({ hasText: new RegExp(`^${wrong}$`) }).click();
        await expect(feedback).toHaveText(NB.wrong(right));
        await expect(options.filter({ hasText: new RegExp(`^${wrong}$`) })).toHaveAttribute(
          'data-state',
          'wrong',
        );
        // ENH-0013: "how to read it" in the polite live region, hands labelled on the clock.
        await expect(status).toHaveAttribute('aria-live', 'polite');
        await expect(why).toBeVisible();
        await expect(why).toContainText(NB.why);
        await expect(why).toContainText(NB.hourHand);
        await expect(why).toContainText(NB.minuteHand);
        // The rule ends with the right time in words ("... Vi sier fem på halv fire.").
        await expect(why.getByTestId('tt-why-rule')).toHaveText(new RegExp(` ${right}\\.$`));
        await expect(clock).toHaveAttribute('data-highlight', 'true');
        await expect(clock.locator('text', { hasText: NB.handWords.hour })).toHaveCount(1);
        await expect(clock.locator('text', { hasText: NB.handWords.minute })).toHaveCount(1);
        await expect(clock).toHaveAccessibleName(NB.clock);
        // It waits for the kid: no Next, only "Skjønner!".
        await expect(page.getByRole('button', { name: NB.next })).toHaveCount(0);
        // ENH-0027: Otto helps, gently, in the same live region, above the explanation.
        const otto = status.getByTestId('game-mascot');
        await expect(otto).toHaveAttribute('data-mood', 'help');
        await expect(otto).toHaveText(oneOf(NB.ottoWrong));
        await expect(otto.locator('svg.mascot')).toHaveAttribute('aria-hidden', 'true');
      } else {
        await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
        // ENH-0012: from the 3rd right in a row a streak counter shows on the feedback line.
        // Question 1 was wrong, so after question i + 1 there are i right answers in a row.
        if (i >= 3) {
          await expect(feedback).toHaveText(NB.right + NB.streak(i));
          await expect(status.getByTestId('game-streak')).toHaveText(NB.streak(i));
        } else {
          await expect(feedback).toHaveText(NB.right);
          // ENH-0027: the live region says "Riktig!" and Otto's line, nothing else.
          await expect(status).toHaveText(oneOf(NB.ottoRight, NB.right));
          await expect(status.getByTestId('game-streak')).toHaveCount(0);
        }
        await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
        await expect(why).toHaveCount(0);
      }
      await expect(options.filter({ hasText: new RegExp(`^${right}$`) })).toHaveAttribute(
        'data-state',
        'right',
      );
      let nextName = i < 9 ? NB.next : NB.finish;
      if (i === 0) nextName = NB.gotIt;
      const next = page.getByRole('button', { name: nextName });
      await expect(next).toBeFocused();
      // Keyboard: Next has focus, so Enter moves on.
      await page.keyboard.press('Enter');
    }

    await expect(page.getByRole('heading', { level: 2, name: NB.result(9) })).toBeVisible();
    // 9 right in a row after a wrong start: 90 + 7 x 2 (ENH-0012); 9 right = 2 stars.
    await expect(page.getByTestId('tt-xp')).toHaveText(NB.xpBonus(104, 14));
    await expect(page.getByRole('img', { name: NB.stars(2) })).toBeVisible();
    // ENH-0027: 9 right, so Otto cheers next to the title.
    await expect(page.locator('.tt-result__head svg.mascot')).toHaveAttribute('data-mood', 'cheer');
    await expect(page.getByTestId('tt-otto-line')).toHaveText(NB.ottoRoundCheer);
    await page.getByRole('button', { name: NB.home }).click();

    await expect(page).toHaveURL(/\/$/);
    const card = page.getByRole('link', { name: NB.card });
    await expect(card).toBeVisible();
    await expect(card).toContainText(/Nivå \d/);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time on a 375 px phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test('no horizontal scroll, big answer buttons, clock name hides the time, no axe issues', async ({
    page,
  }) => {
    await loginAsLearner(page);
    await openGame(page);

    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth, 'page is wider than the screen').toBeLessThanOrEqual(clientWidth);

    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    await expect(options).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const box = await options.nth(i).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    // The accessible name is only "Analog klokke": it never gives the answer away.
    const clock = page.getByRole('img', { name: NB.clock });
    await expect(clock).toHaveAccessibleName(NB.clock);
    await expectNoA11yViolations(page);

    // Answer wrong by keyboard only: focus an option, Enter, then the explanation shows.
    const right = timeInWords(await timeOnClock(page), 'nb');
    const texts = await options.allTextContents();
    await options.nth(texts.findIndex((t) => t !== right)).focus();
    await page.keyboard.press('Enter');
    const why = page.getByRole('status').getByTestId('tt-why');
    await expect(why).toBeVisible();
    const gotIt = page.getByRole('button', { name: NB.gotIt });
    await expect(gotIt).toBeFocused();
    const box = await gotIt.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    const after = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(after.scrollWidth, 'explanation makes the page too wide').toBeLessThanOrEqual(
      after.clientWidth,
    );
    await expectNoA11yViolations(page);

    // Space works too (a real button); then the next question starts without the explanation.
    await page.keyboard.press('Space');
    await expect(page.getByText('Spørsmål 2 av 10')).toBeVisible();
    await expect(why).toHaveCount(0);
  });
});

/** How much of `selector` (0..1, by height) is inside the viewport right now. */
async function visibleShare(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => {
    const g = globalThis as unknown as {
      innerHeight: number;
      document: {
        querySelector(s: string): { getBoundingClientRect(): { top: number; bottom: number } };
      };
    };
    const r = g.document.querySelector(sel).getBoundingClientRect();
    const seen = Math.min(r.bottom, g.innerHeight) - Math.max(r.top, 0);
    return Math.max(0, seen) / (r.bottom - r.top);
  }, selector);
}

for (const viewport of [
  { width: 375, height: 667 },
  { width: 320, height: 568 },
]) {
  test.describe(`tell the time: clock stays in view after a wrong answer at ${viewport.width} x ${viewport.height} (BUG-0012)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('the labelled clock and the explanation show together, Got it is focused and visible', async ({
      page,
      pageErrors,
    }, testInfo) => {
      await loginAsLearner(page);
      await openGame(page);
      const options = page.getByRole('group', { name: NB.options }).getByRole('button');
      const right = timeInWords(await timeOnClock(page), 'nb');
      const texts = await options.allTextContents();
      await options.nth(texts.findIndex((t) => t !== right)).click();

      const why = page.getByRole('status').getByTestId('tt-why');
      await expect(why).toBeVisible();
      const gotIt = page.getByRole('button', { name: NB.gotIt });
      await expect(gotIt).toBeFocused();
      await expect(gotIt).toBeInViewport();
      // Let a smooth scroll (if any) settle before measuring.
      await page.waitForTimeout(300);
      const clock = await visibleShare(page, 'svg.tt-clock');
      const explanation = await visibleShare(page, '[data-testid="tt-why"]');
      await page.screenshot({ path: testInfo.outputPath('bug-0012-after-wrong.png') });
      expect(clock, 'share of the clock on screen').toBeGreaterThanOrEqual(0.8);
      expect(explanation, 'some of the explanation on screen').toBeGreaterThan(0.25);
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      expect(pageErrors).toEqual([]);
    });
  });
}

/** Signs in as the admin. Retries while e2e/setup.spec.ts briefly removes it (BUG-0004). */
/** Seeds a tell-time kid (see `seedLearner` in e2e/helpers/seed.ts). */
function seedKid(
  page: Page,
  prefix: string,
  progress: Omit<SeededProgress, 'appId'>,
  language: 'nb' | 'en' = 'nb',
) {
  return seedLearner(page, prefix, { language, progress: { appId: 'tell-time', ...progress } });
}

const deleteKid = deleteLearner;

/** Every one of the 720 times in words, longest first. */
function longestWordings(locale: 'en' | 'nb' | 'fr', count: number): string[] {
  const all: string[] = [];
  for (let h = 1; h <= 12; h++)
    for (let m = 0; m < 60; m++) all.push(timeInWords({ h, m }, locale));
  return all.sort((a, b) => b.length - a.length).slice(0, count);
}

test.describe('tell the time: level 5 wordings on a 375 px phone (ENH-0031)', () => {
  test.skip(!isLocalTarget(), 'sets the level in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('the longest wordings wrap inside the buttons, >= 44 px high, no horizontal scroll', async ({
    page,
    pageErrors,
  }) => {
    kid = await seedKid(page, 'tt-l5', {
      version: 1,
      xp: 400,
      level: 5,
      data: { rounds: 4, best: 9, last: 9, lastPlayedAt: null },
    });
    await page.goto('/');
    await page.getByRole('link', { name: NB.card }).click();
    await pickMode(page);
    await expect(page.getByText('Nivå 5', { exact: true })).toBeVisible();
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    await expect(options).toHaveCount(4);

    // The words the AC names, plus the longest of all 720 times in each language. The round
    // is random, so the spec writes them into the 4 real buttons (same CSS, same font).
    const longest = [
      'twenty-three minutes past twelve',
      'fjorten minutter over halv elleve',
      ...longestWordings('en', 3),
      ...longestWordings('nb', 3),
      // ENH-0041: the longest French wordings (e.g. "quatre heures moins vingt et une").
      ...longestWordings('fr', 3),
    ];
    for (let i = 0; i < longest.length; i += 4) {
      const texts = longest.slice(i, i + 4);
      while (texts.length < 4) texts.push(longest[0]!);
      const boxes = await page.evaluate((words) => {
        type El = {
          textContent: string;
          scrollWidth: number;
          clientWidth: number;
          getBoundingClientRect(): { left: number; right: number; height: number };
          querySelector(sel: string): El;
        };
        const doc = (
          globalThis as unknown as {
            document: {
              querySelectorAll(sel: string): El[];
              documentElement: { scrollWidth: number; clientWidth: number };
            };
          }
        ).document;
        const buttons = [...doc.querySelectorAll('.tt-option')];
        return {
          page: {
            scrollWidth: doc.documentElement.scrollWidth,
            clientWidth: doc.documentElement.clientWidth,
          },
          buttons: buttons.map((button, n) => {
            const span = button.querySelector('span');
            span.textContent = words[n]!;
            const b = button.getBoundingClientRect();
            const s = span.getBoundingClientRect();
            return {
              text: span.textContent,
              height: b.height,
              overflow: button.scrollWidth - button.clientWidth,
              inside: s.left >= b.left - 0.5 && s.right <= b.right + 0.5,
            };
          }),
        };
      }, texts);
      for (const b of boxes.buttons) {
        expect(b.height, `"${b.text}" button height`).toBeGreaterThanOrEqual(44);
        expect(b.overflow, `"${b.text}" overflows its button`).toBeLessThanOrEqual(0);
        expect(b.inside, `"${b.text}" stays inside its button`).toBe(true);
      }
      expect(boxes.page.scrollWidth, 'horizontal scroll').toBeLessThanOrEqual(
        boxes.page.clientWidth,
      );
    }
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time: level 4 to 5 (ENH-0031)', () => {
  test.skip(!isLocalTarget(), 'sets the level in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('a kid on level 4 with one good round plays 5-minute times, gets 10 right, reaches 5', async ({
    page,
    pageErrors,
  }, testInfo) => {
    // ENH-0032: level up needs two good rounds in a row; this kid already has one.
    kid = await seedKid(page, 'tt-lvl', {
      version: 2,
      xp: 300,
      level: 4,
      data: { ...V2_EMPTY, rounds: 3, best: 9, last: 9, goodRounds: 1 },
    });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
    const card = page.getByRole('link', { name: NB.card });
    await expect(card).toContainText('Nivå 4');
    await card.click();
    await pickMode(page);
    await expect(page.getByText('Nivå 4', { exact: true })).toBeVisible();

    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    const minutes = new Set<number>();
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Spørsmål ${i + 1} av 10`)).toBeVisible();
      const time = await timeOnClock(page);
      expect(time.m % 5, 'level 4 asks every 5 minutes').toBe(0);
      minutes.add(time.m);
      const right = timeInWords(time, 'nb');
      for (const text of await options.allTextContents()) {
        expect(text, 'level 4 options are 5-minute times').not.toMatch(/^(sju|åtte|ni) /);
      }
      // A real look at the clock: answers under 300 ms never count for levels (ENH-0032).
      await page.waitForTimeout(400);
      await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
      if (i >= 2) await expect(page.getByTestId('game-streak')).toHaveText(NB.streak(i + 1));
      await page.getByRole('button', { name: i < 9 ? NB.next : NB.finish }).click();
    }
    // At least half the round practises the new 5-minute steps (not :00, :15, :30, :45).
    expect([...minutes].some((m) => m % 15 !== 0)).toBe(true);

    await expect(page.getByRole('heading', { level: 2, name: NB.result(10) })).toBeVisible();
    await expect(page.getByText(NB.levelUp(5))).toBeVisible();
    await expect(page.getByTestId('tt-practise')).toHaveCount(0);
    // ENH-0012: a perfect round is 3 stars and 100 + 16 XP; level 5 is the top.
    await expect(page.getByRole('img', { name: NB.stars(3) })).toBeVisible();
    await expect(page.getByTestId('tt-xp')).toHaveText(NB.xpBonus(116, 16));
    await expect(page.getByTestId('game-level-badge')).toHaveText(NB.badge(5, 416));
    await expect(page.getByTestId('tt-goal')).toHaveText(NB.goalTop);
    // ENH-0037: every answer counted, so no "too fast" line.
    await expect(page.getByTestId('game-too-fast')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('s2-adaptive-level-up.png') });
    await page.getByRole('button', { name: NB.home }).click();
    await expect(page.getByRole('link', { name: NB.card })).toContainText('Nivå 5');
    await expect(page.getByRole('link', { name: NB.card })).toContainText('416 XP');

    // Level 5 asks any minute and is the top level.
    await page.getByRole('link', { name: NB.card }).click();
    await expect(page.getByText('Nivå 5', { exact: true })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time adapts: drop back and tricky times (ENH-0032)', () => {
  test.skip(!isLocalTarget(), 'sets the level in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  /** Answers all 10 questions wrong; returns the times asked and which had the tag. */
  async function playAllWrong(page: Page, onQuestion?: (i: number) => Promise<void>) {
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    const asked: { h: number; m: number; retry: boolean }[] = [];
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Spørsmål ${i + 1} av 10`)).toBeVisible();
      const time = await timeOnClock(page);
      const retry = (await page.getByTestId('tt-retry').count()) > 0;
      if (retry) await expect(page.getByTestId('tt-retry')).toHaveText(NB.retryTag);
      asked.push({ ...time, retry });
      const right = timeInWords(time, 'nb');
      const texts = await options.allTextContents();
      await options.nth(texts.findIndex((t) => t !== right)).click();
      await onQuestion?.(i);
      await page.getByRole('button', { name: NB.gotIt }).click();
    }
    return asked;
  }

  test('two hard rounds at level 2 drop to level 1 kindly, XP kept; wrong times come back tagged', async ({
    page,
    pageErrors,
  }, testInfo) => {
    // A progress row saved before ENH-0032 (data version 1): migrated on read.
    kid = await seedKid(page, 'tt-adapt', {
      version: 1,
      xp: 300,
      level: 2,
      data: { rounds: 5, best: 8, last: 7, lastPlayedAt: null },
    });
    // Date.now stands still, so every answer takes 0 ms: rushed (and never a plausible right).
    await page.clock.setFixedTime(new Date('2026-11-29T10:00:00.000Z'));
    await page.goto('/');
    const card = page.getByRole('link', { name: NB.card });
    await expect(card).toContainText('Nivå 2');
    await expect(card).toContainText('300 XP');
    await card.click();
    await pickMode(page);
    await expect(page.getByText('Nivå 2', { exact: true })).toBeVisible();

    // Round 1: all wrong and fast. The 2nd rushed wrong answer shows the nudge once.
    const status = page.getByRole('status');
    const first = await playAllWrong(page, async (i) => {
      const nudge = status.getByTestId('tt-nudge');
      if (i === 1) {
        await expect(nudge).toHaveText(NB.nudge);
        const gotIt = page.getByRole('button', { name: NB.gotIt });
        await expect(gotIt).toBeFocused();
        await expect(gotIt).toBeInViewport();
        const { scrollWidth, clientWidth } = await page.evaluate(() => {
          const el = (globalThis as unknown as BrowserDoc).document.documentElement;
          return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
        });
        expect(scrollWidth, 'nudge makes the page too wide').toBeLessThanOrEqual(clientWidth);
      } else {
        await expect(nudge).toHaveCount(0);
      }
    });
    expect(
      first.some((q) => q.retry),
      'no tricky times before the first wrong answer',
    ).toBe(false);
    await expect(page.getByRole('heading', { level: 2, name: NB.result(0) })).toBeVisible();
    await expect(page.getByTestId('tt-level-line')).toHaveText(NB.stay(2));
    await expect(page.getByTestId('tt-practise')).toContainText(NB.practise);
    const listed = page.getByTestId('tt-practise').getByRole('listitem');
    await expect(listed).toHaveCount(10);
    const t0 = first[0]!;
    await expect(listed.first()).toHaveText(
      `${timeInWords(t0, 'nb')} (${t0.h}:${String(t0.m).padStart(2, '0')})`,
    );
    await page.screenshot({
      path: testInfo.outputPath('s2-adaptive-tricky-times.png'),
      fullPage: true,
    });

    // Round 2: 3 of round 1's wrong times come back, tagged. All wrong again -> level 1.
    await page.getByRole('button', { name: NB.again }).click();
    const second = await playAllWrong(page);
    const tagged = second.filter((q) => q.retry);
    expect(tagged, 'three tricky times are mixed in').toHaveLength(3);
    const firstTimes = first.map((q) => `${q.h}:${q.m}`);
    for (const q of tagged) expect(firstTimes).toContain(`${q.h}:${q.m}`);

    await expect(page.getByRole('heading', { level: 2, name: NB.result(0) })).toBeVisible();
    await expect(page.getByText('+0 XP')).toBeVisible();
    await expect(page.getByTestId('tt-level-line')).toHaveText(NB.dropTo1);
    await page.screenshot({
      path: testInfo.outputPath('s2-adaptive-drop-back.png'),
      fullPage: true,
    });

    await page.getByRole('button', { name: NB.home }).click();
    await expect(card).toContainText('Nivå 1');
    await expect(card).toContainText('300 XP');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time: points, streak and stars on a 375 px phone (ENH-0012)', () => {
  test.skip(!isLocalTarget(), 'sets the level in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  for (const locale of ['en', 'nb'] as const) {
    const L = locale === 'nb' ? NB : EN;

    test(`${locale}: a perfect round shows the streak, 3 stars, the bonus and the level-up`, async ({
      page,
      pageErrors,
    }, testInfo) => {
      // Level 2 with one good round: a second perfect round moves up to 3.
      kid = await seedKid(
        page,
        `tt-pts-${locale}`,
        {
          version: 2,
          xp: 200,
          level: 2,
          data: { ...V2_EMPTY, rounds: 2, best: 9, last: 9, goodRounds: 1 },
        },
        locale,
      );
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await page.getByRole('link', { name: L.card }).click();
      await pickMode(page);
      const options = page.getByRole('group', { name: L.options }).getByRole('button');

      for (let i = 0; i < 10; i++) {
        await expect(options).toHaveCount(4);
        await expect(options.first()).toBeEnabled();
        const right = timeInWords(await timeOnClock(page, L.clock), locale);
        await page.waitForTimeout(350);
        await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
        const streak = page.getByRole('status').getByTestId('game-streak');
        const next = page.getByRole('button', { name: i < 9 ? L.next : L.finish });
        if (i < 2) {
          await expect(streak).toHaveCount(0);
        } else {
          await expect(streak).toHaveText(L.streak(i + 1));
          // The streak sits on the feedback line: Next stays on screen.
          await expect(next).toBeInViewport();
        }
        if (i === 3) {
          await page.waitForTimeout(400); // let the streak pop finish for a crisp picture
          await page.screenshot({ path: testInfo.outputPath(`s2-points-streak-${locale}.png`) });
        }
        await next.click();
      }

      await expect(page.getByRole('heading', { level: 2, name: L.result(10) })).toBeVisible();
      await expect(page.getByRole('img', { name: L.stars(3) })).toBeVisible();
      await expect(page.getByTestId('tt-xp')).toHaveText(L.xpBonus(116, 16));
      await expect(page.getByTestId('tt-level-line')).toHaveText(L.levelUp(3));
      await expect(page.getByTestId('game-level-badge')).toHaveText(L.badge(3, 316));
      await expect(page.getByTestId('tt-goal')).toHaveText(L.goalTwo(4));
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth, 'result page too wide').toBeLessThanOrEqual(clientWidth);
      // BUG-0020: axe must see the level badge after its 600 ms level-up pop, not mid-fade.
      await waitForAnimationsToFinish(page);
      await expectNoA11yViolations(page);
      await page.screenshot({
        path: testInfo.outputPath(`s2-points-result-${locale}.png`),
        fullPage: true,
      });
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('tell the time: Otto cheers and helps on a 375 px phone (ENH-0027)', () => {
  test.skip(!isLocalTarget(), 'creates a kid in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  for (const locale of ['en', 'nb'] as const) {
    const L = locale === 'nb' ? NB : EN;

    test(`${locale}: cheer on a right answer, gentle help on a wrong one, cheer for 8 of 10`, async ({
      page,
      pageErrors,
    }, testInfo) => {
      kid = await seedKid(
        page,
        `tt-otto-${locale}`,
        { version: 2, xp: 0, level: 2, data: { ...V2_EMPTY } },
        locale,
      );
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await page.getByRole('link', { name: L.card }).click();
      await pickMode(page);
      const options = page.getByRole('group', { name: L.options }).getByRole('button');
      const status = page.getByRole('status');
      const otto = status.getByTestId('game-mascot');

      // Questions 2 and 5 wrong, the rest right: 8 of 10.
      for (let i = 0; i < 10; i++) {
        await expect(options).toHaveCount(4);
        await expect(options.first()).toBeEnabled();
        await expect(otto).toHaveCount(0);
        const right = timeInWords(await timeOnClock(page, L.clock), locale);
        const texts = await options.allTextContents();
        const wrongPick = i === 1 || i === 4;
        await page.waitForTimeout(350);
        const pick = wrongPick ? texts.find((t) => t !== right)! : right;
        await options.filter({ hasText: new RegExp(`^${pick}$`) }).click();

        if (wrongPick) {
          await expect(otto).toHaveAttribute('data-mood', 'help');
          await expect(otto).toHaveText(oneOf(L.ottoWrong));
          await expect(status.getByTestId('tt-why')).toContainText(L.why);
          const gotIt = page.getByRole('button', { name: L.gotIt });
          await expect(gotIt).toBeFocused();
          await expect(gotIt).toBeInViewport();
          if (i === 1) {
            await page.waitForTimeout(600); // let Otto's tilt finish for a still picture
            await page.screenshot({
              path: testInfo.outputPath(`s2-otto-game-wrong-${locale}.png`),
            });
          }
          await gotIt.click();
        } else {
          await expect(otto).toHaveAttribute('data-mood', 'cheer');
          await expect(otto).toHaveText(oneOf(L.ottoRight));
          await expect(otto.locator('svg.mascot')).toHaveAttribute('aria-hidden', 'true');
          // Small Otto: the answer buttons keep their size and Next stays on screen.
          const box = await options.first().boundingBox();
          expect(box!.height).toBeGreaterThanOrEqual(44);
          const next = page.getByRole('button', { name: i < 9 ? L.next : L.finish });
          await expect(next).toBeFocused();
          await expect(next).toBeInViewport();
          if (i === 0) {
            await page.waitForTimeout(600); // let Otto's hop finish for a still picture
            await page.screenshot({
              path: testInfo.outputPath(`s2-otto-game-right-${locale}.png`),
            });
          }
          await next.click();
        }
      }

      await expect(page.getByRole('heading', { level: 2, name: L.result(8) })).toBeFocused();
      const head = page.locator('.tt-result__head');
      await expect(head.locator('svg.mascot')).toHaveAttribute('data-mood', 'cheer');
      await expect(head.locator('svg.mascot')).toHaveAttribute('aria-hidden', 'true');
      await expect(page.getByTestId('tt-otto-line')).toHaveText(L.ottoRoundCheer);
      await expect(page.getByRole('img', { name: L.stars(2) })).toBeVisible();
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth, 'result page too wide').toBeLessThanOrEqual(clientWidth);
      await expectNoA11yViolations(page);
      await page.waitForTimeout(600);
      await page.screenshot({ path: testInfo.outputPath(`s2-otto-game-result-${locale}.png`) });
      expect(pageErrors).toEqual([]);
    });
  }

  test('reduced motion: Otto changes mood without animating', async ({ page, pageErrors }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await loginAsLearner(page);
    await openGame(page);
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    const right = timeInWords(await timeOnClock(page), 'nb');
    await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
    const picture = page.getByRole('status').getByTestId('game-mascot').locator('svg.mascot');
    await expect(picture).toHaveAttribute('data-mood', 'cheer');
    await expect(picture).not.toHaveClass(/mascot--animate/);
    const animations = await picture.evaluate(
      (el) =>
        (el as unknown as { getAnimations(o: object): unknown[] }).getAnimations({ subtree: true })
          .length,
    );
    expect(animations).toBe(0);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time: "too fast to count" on the result (ENH-0037)', () => {
  test.skip(!isLocalTarget(), 'seeds a learner in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('10 right but all too fast: "10 of 10", the line, then 0 stars and +0 XP', async ({
    page,
    pageErrors,
  }, testInfo) => {
    kid = await seedKid(page, 'tt-fast', { version: 3, xp: 0, level: 1, data: {} });
    // The ENH-0012 fast-tap round: Date.now stands still, so every answer takes 0 ms.
    await page.clock.setFixedTime(new Date('2026-11-29T10:00:00.000Z'));
    await page.goto('/');
    await page.getByRole('link', { name: NB.card }).click();
    await pickMode(page);
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Spørsmål ${i + 1} av 10`)).toBeVisible();
      const right = timeInWords(await timeOnClock(page), 'nb');
      await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
      await page.getByRole('button', { name: i < 9 ? NB.next : NB.finish }).click();
    }
    await expect(page.getByRole('heading', { level: 2, name: NB.result(10) })).toBeVisible();
    const line = page.getByTestId('game-too-fast');
    await expect(line).toHaveText('10 svar gikk for fort og telte ikke. Se nøye før du trykker!');
    await expect(page.getByRole('img', { name: NB.stars(0) })).toBeVisible();
    await expect(page.getByTestId('tt-xp')).toHaveText('+0 XP');
    // Read in order: title, the line, then the stars.
    const order = await page
      .getByTestId('tell-time')
      .locator('h2, [data-testid="game-too-fast"], [data-testid="game-stars"]')
      .evaluateAll((els) =>
        els.map((e) => (e as unknown as { dataset: { testid?: string } }).dataset.testid ?? 'h2'),
      );
    expect(order).toEqual(['h2', 'game-too-fast', 'game-stars']);
    await expectNoA11yViolations(page);
    await page.screenshot({ path: testInfo.outputPath('enh-0037-too-fast.png'), fullPage: true });
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time on a 320 px phone with 200% text (BUG-0032)', () => {
  test.skip(!isLocalTarget(), 'sets the level in the local database');
  // BUG-0014: seeding the local D1 takes 18-27 s in a loaded full run.
  test.describe.configure({ retries: 2, timeout: SEEDED_TIMEOUT_MS + 60_000 });
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('level 5 (nb): the marked answers, "how to read it" and "practise these again" wrap between words', async ({
    page,
    pageErrors,
  }) => {
    kid = await seedKid(page, 'tt-ww', {
      version: 1,
      xp: 400,
      level: 5,
      data: { rounds: 4, best: 9, last: 9, lastPlayedAt: null },
    });
    // A fixed round: the app seeds its round with Date.now().
    await page.clock.setFixedTime(Date.UTC(2026, 11, 8));
    await page.goto('/apps/tell-time');
    await pickMode(page);
    await expect(page.getByText('Nivå 5', { exact: true })).toBeVisible();
    await page.evaluate(() => {
      (
        globalThis as unknown as { document: { documentElement: { style: { fontSize: string } } } }
      ).document.documentElement.style.fontSize = '200%';
    });
    const options = page.getByRole('group', { name: NB.options }).getByRole('button');
    const noSideways = async (label: string) => {
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth, `${label}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
    };

    for (let i = 0; i < 10; i++) {
      await expect(options).toHaveCount(4);
      const right = timeInWords(await timeOnClock(page), 'nb');
      const texts = await options.allTextContents();
      await page.waitForTimeout(350);
      if (i === 0) {
        const wrong = texts.find((t) => t !== right)!;
        await options.filter({ hasText: new RegExp(`^${wrong}$`) }).click();
        await expect(page.getByTestId('tt-why')).toBeVisible();
        await expect(page.locator('.tt-option[data-state]')).toHaveCount(2);
        // The time in words on the marked buttons (the icon may sit above it), the explanation
        // with its rule, the feedback line and "Skjønner!".
        await expectWholeWords(page, 'marked answers', '.tt-option');
        await expectWholeWords(page, 'how to read it', '.tt-why');
        await expectWholeWords(page, 'feedback', '.tt-feedback');
        await expectWholeWords(page, 'got it', '.tt-button');
        for (let k = 0; k < 4; k++) {
          const button = options.nth(k);
          const b = (await button.boundingBox())!;
          expect(b.height).toBeGreaterThanOrEqual(44);
          expect(b.x).toBeGreaterThanOrEqual(0);
          expect(b.x + b.width).toBeLessThanOrEqual(320);
          const spill = await button.evaluate((el) => {
            const e = el as unknown as { scrollWidth: number; clientWidth: number };
            return e.scrollWidth - e.clientWidth;
          });
          expect(spill, `button ${k + 1} content wider than the button`).toBeLessThanOrEqual(0);
        }
        await noSideways('after a wrong answer');
        await page.getByRole('button', { name: NB.gotIt }).click();
      } else {
        await options.filter({ hasText: new RegExp(`^${right}$`) }).click();
        await page.getByRole('button', { name: i < 9 ? NB.next : NB.finish }).click();
      }
    }
    await expect(page.getByRole('heading', { level: 2, name: NB.result(9) })).toBeVisible();
    await expect(page.getByTestId('tt-practise')).toContainText(NB.practise);
    await expectWholeWords(page, 'practise these again', '.tt-practise');
    await noSideways('result');
    expect(pageErrors).toEqual([]);
  });
});
