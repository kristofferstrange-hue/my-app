import { test, expect, type Page } from './fixtures';
import { describeGotIt, expectExplanationThenGotIt } from './helpers/got-it';
import { expectNoA11yViolations, waitForAnimationsToFinish } from './helpers/a11y';
import { loginAsLearner } from './helpers/auth';
import { isLocalTarget, isProductionTarget } from './helpers/env';
import { expectWholeWords } from './helpers/words';
import { deleteLearner, SEEDED_TIMEOUT_MS, seedLearner, type SeededProgress } from './helpers/seed';
import { timeInWords } from '../src/apps/tell-time/logic/wording';
import { postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { uniqueUsername } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { signInAsAdmin } from './helpers/seed';
import {
  digitalInWords,
  digitalTime,
  faceTime,
  is24Hour,
  partOfDay,
} from '../src/apps/tell-time/logic/digital';
import { makeMatchRound } from '../src/apps/tell-time/logic/match';
import { seededRng, type Question } from '../src/apps/tell-time/logic/questions';
import { makeSetRound, startTime, type SetQuestion } from '../src/apps/tell-time/logic/set';
import type { TellTimeMode } from '../src/apps/tell-time/server';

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

/** ENH-0011: the game opens on the mode picker; start "Read the clock" (or another mode). */
async function pickMode(page: Page, mode: TellTimeMode = 'read-clock') {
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
      // BUG-0022: after the wrong answer focus is on the explanation; Tab goes to "Skjønner!".
      if (i === 0) await expectExplanationThenGotIt(page, next);
      else await expect(next).toBeFocused();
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
    // BUG-0022: focus on the explanation, then Tab to "Got it".
    await expectExplanationThenGotIt(page, gotIt);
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

    test('the labelled clock and the explanation show together, focus on the explanation', async ({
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
      // BUG-0022: focus on the explanation ("Got it" follows it in the flow, never sticky).
      await expect(page.getByTestId('game-why')).toBeFocused();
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
        await expectExplanationThenGotIt(page, gotIt);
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
          await expectExplanationThenGotIt(page, gotIt);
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

// ---------------------------------------------------------------------------------------------
// ENH-0011: the mode picker and "Match the clock".
// ---------------------------------------------------------------------------------------------

type Lang = 'en' | 'nb' | 'fr';
const NNBSP = '\u202f';
const NBSP = '\u00a0';

/** ENH-0011 texts per language. */
const MATCH = {
  en: {
    pick: 'How do you want to play?',
    read: 'Read the clock',
    match: 'Match the clock',
    level: (n: number) => `Level ${n}`,
    question: 'Which clock shows this time?',
    group: 'Choose the clock',
    clock: (n: number) => `Clock ${n}`,
    rightTag: 'Right answer',
    wrongTag: 'Not this one',
    right: 'Right!',
    wrong: 'Not quite.',
    says: (d: string, w: string) => `${d} is ${w}.`,
    hour24: (h: number, f: number, p: string) => `${h} is ${f} ${p} (${h} - 12 = ${f})`,
    why: 'How to read it',
    gotIt: 'Got it',
    next: 'Next',
    finish: 'See my result',
    result: (n: number) => `You got ${n} of 10`,
    again: 'Play again',
    back: 'Back to menu',
    leaveTitle: 'Leave this round?',
    stay: 'Keep playing',
  },
  nb: {
    pick: 'Hvordan vil du spille?',
    read: 'Les klokka',
    match: 'Finn riktig klokke',
    level: (n: number) => `Nivå ${n}`,
    question: 'Hvilken klokke viser denne tiden?',
    group: 'Velg klokka',
    clock: (n: number) => `Klokke ${n}`,
    rightTag: 'Riktig svar',
    wrongTag: 'Ikke denne',
    right: 'Riktig!',
    wrong: 'Ikke helt.',
    says: (d: string, w: string) => `${d} er ${w}.`,
    hour24: (h: number, f: number, p: string) => `${h} er ${f} ${p} (${h} - 12 = ${f})`,
    why: 'Slik leser du klokka',
    gotIt: 'Skjønner!',
    next: 'Neste',
    finish: 'Se resultatet',
    result: (n: number) => `Du fikk ${n} av 10`,
    again: 'Spill igjen',
    back: 'Tilbake til menyen',
    leaveTitle: 'Vil du avslutte runden?',
    stay: 'Spill videre',
  },
  fr: {
    pick: `Comment veux-tu jouer${NNBSP}?`,
    read: 'Lire l’horloge',
    match: 'Trouver la bonne horloge',
    level: (n: number) => `Niveau ${n}`,
    question: `Quelle horloge montre cette heure${NNBSP}?`,
    group: 'Choisis l’horloge',
    clock: (n: number) => `Horloge ${n}`,
    rightTag: 'Bonne réponse',
    wrongTag: 'Pas celle-ci',
    right: `C’est juste${NNBSP}!`,
    wrong: 'Pas tout à fait.',
    says: (d: string, w: string) => `${d}, c’est ${w}.`,
    hour24: (h: number, f: number, p: string) =>
      `${h}${NBSP}h, c’est ${f}${NBSP}h ${p} (${h} - 12 = ${f})`,
    why: 'Comment lire l’heure',
    gotIt: 'J’ai compris',
    next: 'Suivant',
    finish: 'Voir mon résultat',
    result: (n: number) => `Tu as ${n} sur 10`,
    again: 'Rejouer',
    back: 'Retour au menu',
    leaveTitle: `Quitter cette manche${NNBSP}?`,
    stay: 'Continuer à jouer',
  },
} as const;

/** A fresh kid in `language` (admin API), signed in on `page`. Delete with `deleteKid`. */
async function newKid(page: Page, prefix: string, language: Lang) {
  const kid = { username: uniqueUsername(prefix), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language,
  });
  expect(created.status()).toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
  return kid;
}

/** A perfect read-the-clock round (10 different times, a real look at each). */
const PERFECT = {
  answers: Array.from({ length: 10 }, (_, i) => ({
    h: i + 1,
    m: 0,
    chosen: { h: i + 1, m: 0 },
    ms: 2500,
  })),
};

/** Levels the signed-in kid up from `from` to `to` through the real API (2 good rounds a level). */
async function levelUp(page: Page, from: number, to: number) {
  for (let level = from; level < to; level++) {
    for (let r = 0; r < 2; r++) {
      const res = await postJson(page.request, '/api/apps/tell-time/results', PERFECT);
      expect(res.status()).toBe(200);
    }
  }
  const res = await page.request.get('/api/apps/tell-time/progress');
  expect(((await res.json()) as { progress: { level: number } }).progress.level).toBe(to);
}

const MATCH_SEED_BASE = Date.UTC(2026, 11, 15, 9);

/**
 * The first fixed seed (the page clock; the app seeds its round with Date.now()) whose match
 * round on `level` passes `want`. Deterministic, so every run plays the same round.
 */
function matchSeed(level: number, want: (round: Question[]) => boolean) {
  for (let seed = MATCH_SEED_BASE; seed < MATCH_SEED_BASE + 5000; seed++) {
    const round = makeMatchRound(level, seededRng(seed));
    if (want(round)) return { seed, round };
  }
  throw new Error(`no match seed for level ${level}`);
}

const clockButtons = (page: Page, L: (typeof MATCH)[Lang]) =>
  page.getByRole('group', { name: L.group }).getByRole('button');

/** The clock picture that shows `t`, by its hand angles. */
function handsSelector(t: { h: number; m: number }) {
  const f = faceTime(t);
  return `svg[data-hour-angle="${(f.h % 12) * 30 + f.m * 0.5}"][data-minute-angle="${f.m * 6}"]`;
}

/** The button of the clock that shows `t`. */
const clockFor = (page: Page, t: { h: number; m: number }) =>
  page.locator('.tt-clock-option').filter({ has: page.locator(handsSelector(t)) });

/** Opens the game with the page clock at `seed`, checks the picker, starts "Match the clock". */
async function openMatch(page: Page, L: (typeof MATCH)[Lang], seed: number, level: number) {
  await page.clock.setFixedTime(seed);
  await page.goto('/apps/tell-time');
  await expect(page.getByRole('heading', { level: 2, name: L.pick })).toBeVisible();
  await expect(page.getByTestId('tt-level')).toHaveText(L.level(level));
  await page.getByRole('button', { name: L.match, exact: true }).click();
  await expect(page.getByText(L.question)).toBeVisible();
}

const bigText = (page: Page) =>
  page.evaluate(() => {
    (
      globalThis as unknown as { document: { documentElement: { style: { fontSize: string } } } }
    ).document.documentElement.style.fontSize = '200%';
  });

async function noSidewaysScroll(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: sideways scroll`).toBeLessThanOrEqual(clientWidth);
}

/** Every clock picture is at least `min` px wide and high. */
async function expectClocksAtLeast(page: Page, label: string, min: number) {
  const boxes = await page.locator('.tt-clock-option svg.tt-clock').evaluateAll((els) =>
    els.map((e) => {
      const r = (
        e as unknown as { getBoundingClientRect(): { width: number; height: number } }
      ).getBoundingClientRect();
      return Math.min(r.width, r.height);
    }),
  );
  expect(boxes).toHaveLength(4);
  for (const size of boxes) expect(size, `${label}: clock size`).toBeGreaterThanOrEqual(min);
}

/**
 * ENH-0059: the digital time is `px` big, on one line, inside its box, and the box is on screen.
 */
async function expectDigitalTime(page: Page, label: string, px: number) {
  const box = page.getByTestId('tt-digital');
  const m = await box.evaluate((el) => {
    type Rect = { left: number; right: number; height: number };
    const win = globalThis as unknown as {
      document: {
        documentElement: { clientWidth: number };
        createRange(): { selectNodeContents(n: unknown): void; getClientRects(): ArrayLike<Rect> };
      };
      getComputedStyle(e: unknown): Record<'fontSize' | 'lineHeight' | 'paddingTop', string>;
    };
    const range = win.document.createRange();
    range.selectNodeContents(el);
    const text = Array.from(range.getClientRects());
    const b = (el as unknown as { getBoundingClientRect(): Rect }).getBoundingClientRect();
    const css = win.getComputedStyle(el);
    return {
      font: parseFloat(css.fontSize),
      lines: (b.height - 2 * parseFloat(css.paddingTop)) / parseFloat(css.lineHeight),
      box: { left: b.left, right: b.right },
      text: {
        left: Math.min(...text.map((r) => r.left)),
        right: Math.max(...text.map((r) => r.right)),
      },
      screen: win.document.documentElement.clientWidth,
    };
  });
  expect(m.font, `${label}: digital time font size`).toBeCloseTo(px, 1);
  expect(m.lines, `${label}: digital time on one line`).toBeCloseTo(1, 1);
  expect(m.text.left, `${label}: digital time inside its box`).toBeGreaterThanOrEqual(m.box.left);
  expect(m.text.right, `${label}: digital time inside its box`).toBeLessThanOrEqual(m.box.right);
  expect(m.box.left, `${label}: digital box on screen`).toBeGreaterThanOrEqual(0);
  expect(m.box.right, `${label}: digital box on screen`).toBeLessThanOrEqual(m.screen);
}

test.describe('tell the time: the digital time is big (ENH-0059)', () => {
  test.skip(!isLocalTarget(), 'creates a kid in the local database');
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('56 px with normal text on this device; the question keeps its size', async ({ page }) => {
    kid = await newKid(page, 'tt-dig', 'en');
    await openMatch(page, MATCH.en, MATCH_SEED_BASE, 1);
    await expectDigitalTime(page, 'normal text', 56);
    await expect(page.locator('.tt-question')).toHaveCSS('font-size', '18px');
    await noSidewaysScroll(page, 'normal text');
  });
});

test.describe('tell the time: mode picker (ENH-0011)', () => {
  test.skip(!isLocalTarget(), 'creates a kid in the local database');
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('three big mode buttons and my level; keyboard starts a mode; Back to menu leaves at once', async ({
    page,
    pageErrors,
  }) => {
    const L = MATCH.en;
    kid = await newKid(page, 'tt-pick', 'en');
    await page.goto('/apps/tell-time');
    await expect(page.getByRole('heading', { level: 2, name: L.pick })).toBeVisible();
    await expect(page.getByTestId('tt-level')).toHaveText(L.level(1));
    const modes = page.locator('.tt-mode');
    await expect(modes).toHaveCount(3);
    await expect(page.getByRole('button', { name: L.read, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: L.match, exact: true })).toBeVisible();
    await expectButtonsFit(page, 'picker 375', '.tt-mode', 375);
    await expectNoA11yViolations(page);

    // No round in progress on the picker: Back to menu leaves without asking.
    await page.getByRole('button', { name: L.back, exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Keyboard: focus "Match the clock", Enter starts it; the question gets focus.
    await page.goto('/apps/tell-time');
    await page.getByRole('button', { name: L.match, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(L.question)).toBeFocused();
    await expect(clockButtons(page, L)).toHaveCount(4);
    // Not yet answered: still no question when leaving.
    await page.getByRole('button', { name: L.back, exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');

    // After the first answer the round is in progress: Back to menu asks first.
    await page.goto('/apps/tell-time');
    await page.getByRole('button', { name: L.match, exact: true }).click();
    await clockButtons(page, L).first().click();
    await page.getByRole('button', { name: L.back, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: L.leaveTitle });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: L.stay }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.tt-next')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time: a Match the clock round in en at 375 px (ENH-0011)', () => {
  test.skip(!isLocalTarget(), 'creates a kid in the local database');
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS });
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('2 x 2 clocks >= 120 px, Clock 1-4, a wrong 24-hour time explained, result, Play again', async ({
    page,
    pageErrors,
  }, testInfo) => {
    const L = MATCH.en;
    kid = await newKid(page, 'tt-match', 'en');
    await levelUp(page, 1, 4);
    // A round whose first question is a 24-hour time.
    const { seed, round } = matchSeed(4, (r) => is24Hour(r[0]!.time));
    const sent: unknown[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/apps/tell-time/results'))
        sent.push(req.postDataJSON());
    });
    await openMatch(page, L, seed, 4);

    for (let i = 0; i < 10; i++) {
      const q = round[i]!;
      await expect(page.getByTestId('tt-progress')).toHaveText(`Question ${i + 1} of 10`);
      await expect(page.getByTestId('tt-digital')).toHaveText(digitalTime(q.time));
      const clocks = clockButtons(page, L);
      await expect(clocks).toHaveCount(4);
      if (i === 0) {
        // Named Clock 1..4 only; the pictures are hidden, so nothing gives the time away.
        for (let n = 0; n < 4; n++)
          await expect(clocks.nth(n)).toHaveAccessibleName(L.clock(n + 1));
        await expect(page.getByRole('img', { name: 'Analog clock' })).toHaveCount(0);
        // 2 x 2 on a 375 px phone: two clocks side by side, two rows.
        const boxes = await Promise.all(
          [0, 1, 2, 3].map(async (n) => (await clocks.nth(n).boundingBox())!),
        );
        expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThan(1);
        expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1);
        await expectClocksAtLeast(page, '375', 120);
        await expectButtonsFit(page, 'clocks 375', '.tt-clock-option', 375);
        await expectNoA11yViolations(page);
      }
      // A real look at the clocks: the page clock moves 1 s per answer (ENH-0012 300 ms rule).
      await page.clock.setFixedTime(seed + (2 * i + 1) * 1000);
      const right = clockFor(page, q.time);
      if (i === 0) {
        // Pick the first clock that is not the right one.
        const index = await clocks.evaluateAll(
          (els, sel) =>
            els.findIndex(
              (el) => !(el as unknown as { querySelector(s: string): unknown }).querySelector(sel),
            ),
          handsSelector(q.time),
        );
        await clocks.nth(index).click();
        const face = faceTime(q.time);
        await expect(page.getByTestId('tt-feedback')).toHaveText(
          `${L.wrong} ${L.says(digitalTime(q.time), digitalInWords(q.time, 'en'))}`,
        );
        await expect(clocks.nth(index)).toHaveAttribute('data-state', 'wrong');
        await expect(clocks.nth(index).getByTestId('tt-clock-tag')).toHaveText(L.wrongTag);
        await expect(right).toHaveAttribute('data-state', 'right');
        await expect(right.getByTestId('tt-clock-tag')).toHaveText(L.rightTag);
        await expect(right.locator('svg.tt-clock')).toHaveAttribute('data-highlight', 'true');
        const status = page.getByRole('status');
        await expect(status.getByTestId('tt-why')).toContainText(L.why);
        await expect(status.getByTestId('tt-hour24')).toHaveText(
          L.hour24(q.time.h, face.h, partOfDay(q.time.h, 'en')),
        );
        await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
        const gotIt = page.getByRole('button', { name: L.gotIt });
        await expectExplanationThenGotIt(page, gotIt);
        await noSidewaysScroll(page, 'after a wrong answer');
        await expectNoA11yViolations(page);
        await page.screenshot({ path: testInfo.outputPath('enh-0011-match-wrong-en.png') });
      } else {
        await right.click();
        await expect(page.getByTestId('tt-feedback')).toContainText(
          `${L.right} ${L.says(digitalTime(q.time), digitalInWords(q.time, 'en'))}`,
        );
        await expect(page.getByRole('status').getByTestId('game-mascot')).toHaveAttribute(
          'data-mood',
          'cheer',
        );
      }
      await page.clock.setFixedTime(seed + (2 * i + 2) * 1000);
      await page.locator('.tt-next').click();
    }

    // 9 right in a row after a wrong start: the same scoring as Read the clock (ENH-0012).
    await expect(page.getByRole('heading', { level: 2, name: L.result(9) })).toBeVisible();
    await expect(page.getByTestId('tt-xp')).toHaveText('+104 XP, including +14 streak bonus');
    const body = sent[0] as { mode: string; answers: { h: number }[] };
    expect(body.mode).toBe('match-clock');
    expect(body.answers.map((a) => a.h)).toEqual(round.map((q) => q.time.h));
    await noSidewaysScroll(page, 'result');
    await waitForAnimationsToFinish(page);
    await expectNoA11yViolations(page);

    // Play again keeps the mode.
    await page.getByRole('button', { name: L.again }).click();
    await expect(page.getByTestId('tt-digital')).toBeVisible();
    await expect(clockButtons(page, L)).toHaveCount(4);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('tell the time: Match the clock at 320 px / 200% text, fixed rounds (ENH-0011)', () => {
  test.skip(!isLocalTarget(), 'creates a kid in the local database');
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS + 60_000 });
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  /** The question screen: clocks fit (2 x 2, or 1 column rather than < 120 px), whole words. */
  async function checkQuestion(page: Page, label: string) {
    await expect(page.locator('.tt-clock-option')).toHaveCount(4);
    await expectDigitalTime(page, label, 57.6); // 18vw of 320 px (ENH-0059)
    await expectButtonsFit(page, label, '.tt-clock-option', 320);
    await expectClocksAtLeast(page, label, 120);
    await expectWholeWords(page, `${label} question`, '.tt-question');
    await expectWholeWords(page, `${label} meta`, '.tt-meta');
    await expectWholeWords(page, `${label} clock names`, '.tt-clock-option__name');
    await noSidewaysScroll(page, label);
  }

  for (const lang of ['en', 'nb', 'fr'] as const) {
    const L = MATCH[lang];

    test(`${lang}: picker, levels 1-5 (12 h and 24 h), the 24-hour explanation and the result`, async ({
      page,
      pageErrors,
    }, testInfo) => {
      kid = await newKid(page, `tt-m320${lang}`, lang);

      // The mode picker.
      await page.clock.setFixedTime(MATCH_SEED_BASE);
      await page.goto('/apps/tell-time');
      await expect(page.getByRole('heading', { level: 2, name: L.pick })).toBeVisible();
      await bigText(page);
      await expectButtonsFit(page, `${lang} picker`, '.tt-mode', 320);
      await expectWholeWords(page, `${lang} picker`, '.tt-mode > span, .tt-pick__title, .tt-meta');
      await noSidewaysScroll(page, `${lang} picker`);

      for (let level = 1; level <= 5; level++) {
        if (level > 1) await levelUp(page, level - 1, level);
        // Levels 4-5: question 1 is a 24-hour time and question 2 a 12-hour time.
        const { seed, round } = matchSeed(level, (r) =>
          level < 4 ? true : is24Hour(r[0]!.time) && !is24Hour(r[1]!.time),
        );
        await openMatch(page, L, seed, level);
        await bigText(page);
        const label = `${lang} level ${level}`;
        await expect(page.getByTestId('tt-digital')).toHaveText(digitalTime(round[0]!.time));
        await checkQuestion(page, `${label} q1 (${is24Hour(round[0]!.time) ? '24 h' : '12 h'})`);
        if (level < 4) continue;

        const q = round[0]!;
        const face = faceTime(q.time);
        if (level === 4) {
          // A wrong pick on the 24-hour time: tags, explanation and the "15 - 12" line fit.
          const index = await clockButtons(page, L).evaluateAll(
            (els, sel) =>
              els.findIndex(
                (el) =>
                  !(el as unknown as { querySelector(s: string): unknown }).querySelector(sel),
              ),
            handsSelector(q.time),
          );
          await clockButtons(page, L).nth(index).click();
          const status = page.getByRole('status');
          await expect(status.getByTestId('tt-why')).toContainText(L.why);
          await expect(status.getByTestId('tt-hour24')).toHaveText(
            L.hour24(q.time.h, face.h, partOfDay(q.time.h, lang)),
          );
          await expect(page.getByTestId('tt-feedback')).toHaveText(
            `${L.wrong} ${L.says(digitalTime(q.time), digitalInWords(q.time, lang))}`,
          );
          await expectButtonsFit(page, `${label} after wrong`, '.tt-clock-option', 320);
          await expectWholeWords(page, `${label} tags`, '.tt-clock-option__tag');
          await expectWholeWords(page, `${label} feedback`, '.tt-feedback');
          await expectWholeWords(page, `${label} how to read it`, '.tt-why');
          await expectWholeWords(page, `${label} 24-hour line`, '.tt-why__hour24');
          await expectWholeWords(page, `${label} got it`, '.tt-next');
          await expectButtonsFit(page, `${label} got it`, '.tt-next', 320);
          await noSidewaysScroll(page, `${label} after wrong`);
          await page.screenshot({
            path: testInfo.outputPath(`enh-0011-320-why-${lang}.png`),
            fullPage: true,
          });
          await page.getByRole('button', { name: L.gotIt }).click();
        } else {
          // A real look at each clock from here on (1 s per answer), as a kid plays.
          await page.clock.setFixedTime(seed + 1000);
          await clockFor(page, q.time).click();
          await expect(page.getByTestId('tt-feedback')).toContainText(L.right);
          await expectWholeWords(page, `${label} feedback`, '.tt-feedback');
          await expectWholeWords(page, `${label} tags`, '.tt-clock-option__tag');
          await page.clock.setFixedTime(seed + 2000);
          await page.getByRole('button', { name: L.next }).click();
        }
        await expect(page.getByTestId('tt-digital')).toHaveText(digitalTime(round[1]!.time));
        await checkQuestion(page, `${label} q2 (12 h)`);

        if (level === 5) {
          // Play to the result screen: all right, 1 s each, so a perfect round with 3 stars.
          for (let i = 1; i < 10; i++) {
            await expect(page.getByTestId('tt-digital')).toHaveText(digitalTime(round[i]!.time));
            await page.clock.setFixedTime(seed + (2 * i + 1) * 1000);
            await clockFor(page, round[i]!.time).click();
            await page.clock.setFixedTime(seed + (2 * i + 2) * 1000);
            await page.getByRole('button', { name: i < 9 ? L.next : L.finish }).click();
          }
          await expect(page.getByRole('heading', { level: 2, name: L.result(10) })).toBeVisible();
          await expect(page.getByTestId('tt-xp')).toContainText('116');
          await waitForAnimationsToFinish(page);
          await expectWholeWords(page, `${lang} result`, '.tt-result');
          await expectButtonsFit(page, `${lang} result`, '.tt-actions .tt-button', 320);
          await noSidewaysScroll(page, `${lang} result`);
          await page.screenshot({
            path: testInfo.outputPath(`enh-0011-320-result-${lang}.png`),
            fullPage: true,
          });
        }
      }
      expect(pageErrors).toEqual([]);
    });
  }
});

/**
 * BUG-0043 (retro 06: every string variant per language): after a wrong 24-hour time in Match
 * the clock, every part of the day the "15 is 3 in the afternoon (15 - 12 = 3)" line can say
 * (nb "om ettermiddagen" / "om kvelden", en afternoon / evening / night, fr après-midi / soir)
 * wraps between words, and both answer tags ("Bonne réponse", "Ta réponse"...) fit inside their
 * clock buttons, on 320 and 375 px phones with 200% text. Level 5 and, per part of the day, the
 * fixed seed whose feedback line is the longest, so the longest words show.
 */
const PARTS_24H = {
  en: ['in the afternoon', 'in the evening', 'at night'],
  nb: ['om ettermiddagen', 'om kvelden'],
  fr: ['de l’après-midi', 'du soir'],
} as const;

/** The fixed seed (level 5) whose first question is a 24-hour time said with `part`, longest feedback first. */
function hour24Seed(lang: Lang, part: string) {
  let best: { seed: number; round: Question[]; length: number } | undefined;
  for (let seed = MATCH_SEED_BASE; seed < MATCH_SEED_BASE + 3000; seed++) {
    const round = makeMatchRound(5, seededRng(seed));
    const t = round[0]!.time;
    if (t.h < 13 || partOfDay(t.h, lang) !== part) continue;
    const length = digitalInWords(t, lang).length;
    if (!best || length > best.length) best = { seed, round, length };
  }
  if (!best) throw new Error(`no level 5 seed for ${lang} "${part}"`);
  return best;
}

for (const width of [320, 375] as const) {
  test.describe(`tell the time: Match the clock 24-hour lines and tags at ${width} px / 200% text (BUG-0043)`, () => {
    test.skip(!isLocalTarget(), 'creates a kid in the local database');
    test.describe.configure({ timeout: SEEDED_TIMEOUT_MS + 60_000 });
    test.use({ viewport: { width, height: 700 }, hasTouch: true, isMobile: true });

    let kid: { username: string } | undefined;
    test.afterEach(() => deleteKid(kid));

    for (const lang of ['en', 'nb', 'fr'] as const) {
      const L = MATCH[lang];

      test(`${lang}: every part of the day on the 24-hour line, both tags inside their clocks`, async ({
        page,
        pageErrors,
      }, testInfo) => {
        kid = await newKid(page, `tt-h24-${width}${lang}`, lang);
        await levelUp(page, 1, 5);

        for (const part of PARTS_24H[lang]) {
          const { seed, round } = hour24Seed(lang, part);
          const q = round[0]!;
          const face = faceTime(q.time);
          const label = `${lang} ${width} ${digitalTime(q.time)} "${part}"`;
          await openMatch(page, L, seed, 5);
          await bigText(page);
          await expect(page.getByTestId('tt-digital')).toHaveText(digitalTime(q.time));
          const index = await clockButtons(page, L).evaluateAll(
            (els, sel) =>
              els.findIndex(
                (el) =>
                  !(el as unknown as { querySelector(s: string): unknown }).querySelector(sel),
              ),
            handsSelector(q.time),
          );
          await clockButtons(page, L).nth(index).click();
          const status = page.getByRole('status');
          await expect(status.getByTestId('tt-hour24')).toHaveText(
            L.hour24(q.time.h, face.h, part),
          );
          await expect(page.getByTestId('tt-feedback')).toHaveText(
            `${L.wrong} ${L.says(digitalTime(q.time), digitalInWords(q.time, lang))}`,
          );
          await expect(clockButtons(page, L).nth(index).getByTestId('tt-clock-tag')).toHaveText(
            L.wrongTag,
          );
          await expect(clockFor(page, q.time).getByTestId('tt-clock-tag')).toHaveText(L.rightTag);

          await expectWholeWords(page, `${label} 24-hour line`, '.tt-why__hour24');
          await expectWholeWords(page, `${label} feedback`, '.tt-feedback');
          await expectWholeWords(page, `${label} how to read it`, '.tt-why');
          await expectWholeWords(page, `${label} tags`, '.tt-clock-option__tag');
          await expectWholeWords(page, `${label} clock names`, '.tt-clock-option__name');
          await expectButtonsFit(page, `${label} clocks`, '.tt-clock-option', width);
          // Each tag fits its clock button: nothing wider than the button's content box.
          const spills = await page.locator('.tt-clock-option').evaluateAll((els) =>
            els.flatMap((el) => {
              const e = el as unknown as {
                scrollWidth: number;
                clientWidth: number;
                textContent: string | null;
                querySelector(s: string): { scrollWidth: number; clientWidth: number } | null;
              };
              const tag = e.querySelector('.tt-clock-option__tag');
              const out: string[] = [];
              if (e.scrollWidth > e.clientWidth)
                out.push(`"${e.textContent}" button ${e.scrollWidth} > ${e.clientWidth}`);
              if (tag && tag.scrollWidth > tag.clientWidth)
                out.push(`"${e.textContent}" tag ${tag.scrollWidth} > ${tag.clientWidth}`);
              return out;
            }),
          );
          expect(spills, `${label}: tag wider than its clock`).toEqual([]);
          await noSidewaysScroll(page, label);
          await page.screenshot({
            path: testInfo.outputPath(`bug-0043-${width}-${lang}-${q.time.h}.png`),
            fullPage: true,
          });
        }
        expect(pageErrors).toEqual([]);
      });
    }
  });
}

/**
 * BUG-0042: the 0-star result line ("Bel entraînement ! On recommence ?") wraps inside the result
 * card at whole words on a 320 px phone with 200% text, in every language. Fixed page clock: every
 * answer takes 0 ms, so none counts and the round ends with 0 stars.
 */
test.describe('tell the time: the 0-star line at 320 px with 200% text (BUG-0042)', () => {
  test.skip(!isLocalTarget(), 'creates a kid');
  test.describe.configure({ timeout: 120_000 });
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  let kid: { username: string } | undefined;
  test.afterEach(() => {
    deleteKid(kid);
    kid = undefined;
  });

  const LINE = {
    en: 'Good practice! Try again?',
    nb: 'Godt øvd! Vil du prøve igjen?',
    fr: 'Bel entraînement ! On recommence ?',
  } as const;

  for (const lang of ['fr', 'en', 'nb'] as const) {
    test(`${lang}: the line stays inside the card, whole words, no sideways scroll`, async ({
      page,
      pageErrors,
    }) => {
      kid = await newKid(page, `tt-0star-${lang}`, lang);
      await page.clock.setFixedTime(Date.UTC(2026, 11, 8, 10));
      await page.goto('/apps/tell-time');
      await pickMode(page);
      await page.evaluate(() => {
        (
          globalThis as unknown as {
            document: { documentElement: { style: { fontSize: string } } };
          }
        ).document.documentElement.style.fontSize = '200%';
      });
      for (let i = 0; i < 10; i++) {
        await page.locator('.tt-option').first().click();
        await page.locator('.tt-next').click();
      }
      const line = page.getByTestId('tt-encourage');
      await expect(line).toHaveText(LINE[lang]);
      await expectWholeWords(page, `${lang} 0-star line`, '.tt-result__otto');
      await expectWholeWords(page, `${lang} result title`, '.tt-result__title');
      const card = (await page.getByTestId('tell-time').boundingBox())!;
      const b = (await line.boundingBox())!;
      expect(b.x, 'line starts left of the card').toBeGreaterThanOrEqual(card.x - 0.5);
      expect(b.x + b.width, 'line ends right of the card').toBeLessThanOrEqual(
        Math.min(card.x + card.width, 320) + 0.5,
      );
      const spill = await line.evaluate((el) => {
        const e = el as unknown as { scrollWidth: number; clientWidth: number };
        return e.scrollWidth - e.clientWidth;
      });
      expect(spill, 'text wider than the line').toBeLessThanOrEqual(0);
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth, 'sideways scroll').toBeLessThanOrEqual(clientWidth);
      expect(pageErrors).toEqual([]);
    });
  }
});

/** ENH-0019 texts per language. */
const SET = {
  en: {
    mode: 'Set the clock',
    question: 'Set the clock to this time.',
    hour: ['Hour, one back', 'Hour, one forward'],
    minutes: (n: number) => [`Minutes, ${n} back`, `Minutes, ${n} forward`],
    check: 'Check',
    mine: 'Your clock',
    right: 'The right clock',
  },
  nb: {
    mode: 'Still klokka',
    question: 'Still klokka til denne tiden.',
    hour: ['Time, én tilbake', 'Time, én fram'],
    minutes: (n: number) => [`Minutter, ${n} tilbake`, `Minutter, ${n} fram`],
    check: 'Sjekk',
    mine: 'Din klokke',
    right: 'Riktig klokke',
  },
  fr: {
    mode: 'Règle l’horloge',
    question: 'Règle l’horloge sur cette heure.',
    hour: ['Heure, une en arrière', 'Heure, une en avant'],
    minutes: (n: number) => [`Minutes, ${n} en arrière`, `Minutes, ${n} en avant`],
    check: 'Vérifier',
    mine: 'Ton horloge',
    right: 'La bonne horloge',
  },
} as const;

/** The Set the clock round on `level` whose first question (in words) is longest in `lang`. */
function longestSetRound(level: number, lang: Lang) {
  let best: { seed: number; round: SetQuestion[]; length: number } | undefined;
  for (let seed = MATCH_SEED_BASE; seed < MATCH_SEED_BASE + 1000; seed++) {
    const round = makeSetRound(level, seededRng(seed));
    // From level 4 the second question is a 24-hour time, for the "15 is 3 in the afternoon" line.
    if (level >= 4 && !is24Hour(round[1]!.time)) continue;
    const length = timeInWords(round[0]!.time, lang).length;
    if (!best || length > best.length) best = { seed, round, length };
  }
  return best!;
}

/** Opens the game with the page clock at `seed` and starts "Set the clock". */
async function openSet(page: Page, lang: Lang, seed: number) {
  await page.clock.setFixedTime(seed);
  await page.goto('/apps/tell-time');
  await page.getByRole('button', { name: SET[lang].mode, exact: true }).click();
  await expect(page.getByText(SET[lang].question)).toBeFocused();
}

const setClock = (page: Page) => page.locator('svg.tt-clock--set');

/** The hands of the clock being set, as a clock time. */
async function handsNow(page: Page): Promise<{ h: number; m: number }> {
  const svg = setClock(page);
  const hour = Number(await svg.getAttribute('data-hour-angle'));
  const m = Number(await svg.getAttribute('data-minute-angle')) / 6;
  return { h: Math.round((hour - m / 2) / 30) || 12, m };
}

/** The point on the page `r` (of 100) from the centre of the clock, at `angle` degrees. */
async function onClock(page: Page, angle: number, r: number) {
  const b = (await setClock(page).boundingBox())!;
  const a = (angle * Math.PI) / 180;
  return {
    x: b.x + b.width / 2 + (r / 200) * b.width * Math.sin(a),
    y: b.y + b.height / 2 - (r / 200) * b.height * Math.cos(a),
  };
}

const scrollTop = (page: Page) =>
  page.evaluate(() => (globalThis as unknown as { scrollY: number }).scrollY);

test.describe('tell the time: Set the clock (ENH-0019)', () => {
  test.skip(!isLocalTarget(), 'creates a kid in the local database');
  test.describe.configure({ timeout: SEEDED_TIMEOUT_MS + 60_000 });

  let kid: { username: string } | undefined;
  test.afterEach(() => deleteKid(kid));

  test('a full round with the keyboard only: one wrong with both clocks, nine right', async ({
    page,
    pageErrors,
  }) => {
    kid = await newKid(page, 'tt-set-k', 'en');
    await levelUp(page, 1, 4);
    const { seed, round } = longestSetRound(4, 'en');
    const sent: unknown[] = [];
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/apps/tell-time/results'))
        sent.push(req.postDataJSON());
    });
    await openSet(page, 'en', seed);
    await expectNoA11yViolations(page);

    const key = async (name: string, times = 1) => {
      for (let i = 0; i < times; i++) await page.keyboard.press(name);
    };
    for (let i = 0; i < 10; i++) {
      const { time, show } = round[i]!;
      await expect(page.getByTestId('tt-progress')).toHaveText(`Question ${i + 1} of 10`);
      await expect(page.getByText(SET.en.question)).toBeFocused();
      if (show === 'words')
        await expect(page.getByTestId('tt-words')).toHaveText(timeInWords(time, 'en'));
      else await expect(page.getByTestId('tt-digital')).toHaveText(digitalTime(time));

      const face = faceTime(time);
      const start = startTime(time);
      expect(await handsNow(page)).toEqual(start);
      // Tab order: hour back, hour forward, minutes back, minutes forward, Check.
      await key('Tab', 2);
      await expect(page.getByRole('button', { name: SET.en.hour[1] })).toBeFocused();
      if (i > 0) await key('Enter', (face.h - start.h + 12) % 12);
      await key('Tab', 2);
      await expect(page.getByRole('button', { name: SET.en.minutes(5)[1]! })).toBeFocused();
      if (i > 0) {
        await key('Space', face.m / 5);
        expect(await handsNow(page)).toEqual(face);
        await expect(page.getByTestId('tt-hands')).toHaveText(
          `Short hand: ${face.h}. Long hand: ${face.m / 5 || 12}.`,
        );
      }
      await key('Tab');
      await expect(page.getByRole('button', { name: SET.en.check })).toBeFocused();
      await page.clock.setFixedTime(seed + (2 * i + 1) * 1000);
      await key('Enter');
      if (i === 0) {
        await expect(page.getByTestId('tt-set-card')).toHaveCount(2);
        await expect(page.getByTestId('tt-set-card').first()).toContainText(SET.en.mine);
        await expect(page.getByTestId('tt-set-card').last()).toContainText(SET.en.right);
        await expect(
          page.getByTestId('tt-set-card').last().locator(handsSelector(time)),
        ).toHaveCount(1);
        await expectExplanationThenGotIt(page, page.getByRole('button', { name: 'Got it' }));
        await expectNoA11yViolations(page);
      } else {
        await expect(page.getByTestId('tt-feedback')).toContainText(
          `Right! ${digitalTime(time)} is ${digitalInWords(time, 'en')}.`,
        );
        await expect(page.locator('.tt-next')).toBeFocused();
      }
      await page.clock.setFixedTime(seed + (2 * i + 2) * 1000);
      await key('Enter');
    }

    await expect(page.getByRole('heading', { level: 2, name: 'You got 9 of 10' })).toBeVisible();
    await expect(page.getByTestId('tt-xp')).toHaveText('+104 XP, including +14 streak bonus');
    const body = sent[0] as { mode: string; answers: { h: number }[] };
    expect(body.mode).toBe('set-clock');
    expect(body.answers.map((a) => a.h)).toEqual(round.map((q) => q.time.h));
    expect(pageErrors).toEqual([]);
  });

  test('dragging with the mouse: the long hand past 12 keeps the hour, then the short hand', async ({
    page,
    pageErrors,
  }) => {
    kid = await newKid(page, 'tt-set-m', 'en');
    await openSet(page, 'en', MATCH_SEED_BASE);
    const drag = async (from: [number, number], to: [number, number][]) => {
      await setClock(page).scrollIntoViewIfNeeded();
      const p = await onClock(page, ...from);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      for (const point of to) {
        const q = await onClock(page, ...point);
        await page.mouse.move(q.x, q.y, { steps: 5 });
      }
      await page.mouse.up();
    };
    const { h } = await handsNow(page);
    // Both hands start on top of each other or opposite; the long one is grabbed near its tip.
    await drag(
      [0, 80],
      [
        [90, 80],
        [180, 80],
        [268, 80],
      ],
    );
    expect(await handsNow(page)).toEqual({ h, m: 45 });
    await drag(
      [270, 80],
      [
        [330, 80],
        [31, 80],
      ],
    );
    expect(await handsNow(page)).toEqual({ h, m: 5 });
    // The short hand to 3 (at 5 past it stands a little after the number).
    await drag(
      [(h % 12) * 30 + 2.5, 30],
      [
        [60, 40],
        [94, 40],
      ],
    );
    expect(await handsNow(page)).toEqual({ h: 3, m: 5 });
    // Released: moving on changes nothing.
    const away = await onClock(page, 200, 60);
    await page.mouse.move(away.x, away.y);
    expect(await handsNow(page)).toEqual({ h: 3, m: 5 });
    expect(pageErrors).toEqual([]);
  });

  test.describe('by touch on a 375 px phone', () => {
    test.use({ viewport: { width: 375, height: 560 }, hasTouch: true, isMobile: true });

    test('a finger on a hand drags it and the page stays; anywhere else the page scrolls', async ({
      page,
      pageErrors,
    }) => {
      kid = await newKid(page, 'tt-set-t', 'en');
      await openSet(page, 'en', MATCH_SEED_BASE);
      const cdp = await page.context().newCDPSession(page);
      const swipe = async (points: { x: number; y: number }[]) => {
        const [first, ...rest] = points;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first!] });
        let last = first!;
        for (const p of rest) {
          for (let k = 1; k <= 6; k++)
            await cdp.send('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: [
                { x: last.x + ((p.x - last.x) * k) / 6, y: last.y + ((p.y - last.y) * k) / 6 },
              ],
            });
          last = p;
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(300);
      };
      await setClock(page).evaluate((el) =>
        (el as unknown as { scrollIntoView(o: object): void }).scrollIntoView({ block: 'center' }),
      );
      const before = await scrollTop(page);
      const start = await handsNow(page);

      // Drag the long hand from 12 to 6, down the right side: a swipe down that does not scroll.
      await swipe([
        await onClock(page, 0, 80),
        await onClock(page, 90, 80),
        await onClock(page, 180, 80),
      ]);
      expect(await handsNow(page)).toEqual({ h: start.h, m: 30 });
      expect(await scrollTop(page)).toBe(before);

      // The same clock, on the face but away from the hands: the page scrolls, the hands stay.
      const face = await onClock(page, 285, 75);
      await swipe([face, { x: face.x, y: face.y - 90 }]);
      expect(await scrollTop(page)).toBeGreaterThan(before + 30);
      expect(await handsNow(page)).toEqual({ h: start.h, m: 30 });

      // The buttons work by touch too.
      await page.getByRole('button', { name: SET.en.minutes(5)[0]! }).tap();
      expect(await handsNow(page)).toEqual({ h: start.h, m: 25 });
      expect(pageErrors).toEqual([]);
    });
  });

  test.describe('at 320 px with 200% text, fixed rounds', () => {
    test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

    for (const lang of ['en', 'nb', 'fr'] as const) {
      const S = SET[lang];
      const L = MATCH[lang];

      test(`${lang}: levels 1-5, words and digital, the wrong and the right screen`, async ({
        page,
        pageErrors,
      }, testInfo) => {
        kid = await newKid(page, `tt-s320${lang}`, lang);
        for (let level = 1; level <= 5; level++) {
          if (level > 1) await levelUp(page, level - 1, level);
          const { seed, round } = longestSetRound(level, lang);
          await openSet(page, lang, seed);
          await bigText(page);
          const step = level === 5 ? 1 : 5;

          for (const i of [0, 1, 2]) {
            const { time, show } = round[i]!;
            const label = `${lang} level ${level} ${show} ${digitalTime(time)}`;
            if (show === 'digital') await expectDigitalTime(page, label, 57.6);
            else {
              await expect(page.getByTestId('tt-words')).toHaveText(timeInWords(time, lang));
              await expectWholeWords(page, `${label} words`, '.tt-words');
            }
            for (const name of [...S.hour, ...S.minutes(step)])
              await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
            await expectButtonsFit(page, label, '.tt-step, .tt-check', 320);
            await expectWholeWords(page, label, '.tt-question, .tt-meta, .tt-set__name, .tt-check');
            // The area to grab a hand is at least 44 px wide.
            const drag = await page.locator('.tt-drag').evaluateAll((els) =>
              els.map((el) => {
                const e = el as unknown as {
                  getAttribute(n: string): string;
                  ownerSVGElement: { getBoundingClientRect(): { width: number } };
                };
                const scale = e.ownerSVGElement.getBoundingClientRect().width / 200;
                return Number(e.getAttribute('stroke-width')) * scale;
              }),
            );
            expect(drag).toHaveLength(2);
            for (const w of drag) expect(w, `${label}: drag area`).toBeGreaterThanOrEqual(44);

            if (i === 2) {
              // Set it right with the buttons (the shorter way round for the minutes).
              const face = faceTime(time);
              const hours = (face.h - startTime(time).h + 12) % 12;
              const back = face.m > 30;
              const name = S.minutes(step)[back ? 0 : 1]!;
              for (let n = 0; n < hours; n++)
                await page.getByRole('button', { name: S.hour[1], exact: true }).click();
              for (let n = 0; n < (back ? 60 - face.m : face.m) / step; n++)
                await page.getByRole('button', { name, exact: true }).click();
            }
            await page.clock.setFixedTime(seed + (2 * i + 1) * 1000);
            await page.getByRole('button', { name: S.check }).click();
            if (i < 2) {
              const cards = page.getByTestId('tt-set-card');
              await expect(cards).toHaveCount(2);
              await expect(cards.first()).toContainText(S.mine);
              await expect(cards.last()).toContainText(S.right);
              await expectButtonsFit(page, `${label} cards`, '.tt-set-card', 320);
              await expectWholeWords(page, `${label} cards`, '.tt-clock-option__tag');
              await expectWholeWords(page, `${label} why`, '.tt-why');
              if (is24Hour(time))
                await expectWholeWords(page, `${label} 24-hour line`, '.tt-why__hour24');
              if (level === 5)
                await page.screenshot({
                  path: testInfo.outputPath(`enh-0019-320-wrong-${lang}-${show}.png`),
                  fullPage: true,
                });
            } else {
              await expect(page.getByTestId('tt-feedback')).toContainText(L.right);
            }
            await expectWholeWords(page, `${label} feedback`, '.tt-feedback, .tt-next');
            await expectButtonsFit(page, `${label} next`, '.tt-next', 320);
            await noSidewaysScroll(page, `${label} answered`);
            await page.clock.setFixedTime(seed + (2 * i + 2) * 1000);
            await page.locator('.tt-next').click();
            await expect(page.getByTestId('tt-progress')).toHaveText(new RegExp(`${i + 2}`));
          }
        }
        expect(pageErrors).toEqual([]);
      });
    }
  });
});

// BUG-0022, BUG-0030: "Got it" in the page flow after the explanation, at 320/200 and 375 x 667,
// in every mode.
describeGotIt({
  id: 'tell-time',
  p: 'tt',
  picture: '.tt-clock-wrap',
  options: '.tt-option',
  start: (page) => pickMode(page),
});
describeGotIt({
  id: 'tell-time',
  name: 'tell-time match',
  p: 'tt',
  picture: '.tt-clocks',
  options: '.tt-clock-option',
  start: (page) => pickMode(page, 'match-clock'),
});
describeGotIt({
  id: 'tell-time',
  name: 'tell-time set',
  p: 'tt',
  picture: '.tt-clocks',
  // Checking the hands where they start is always wrong; then the two labelled clocks show.
  options: '.tt-check, .tt-set-card',
  start: (page) => pickMode(page, 'set-clock'),
});
