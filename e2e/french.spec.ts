import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { postJson } from './helpers/api';
import { expectExplanationThenGotIt } from './helpers/got-it';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { signInAsAdmin } from './helpers/seed';
import { timeInWords } from '../src/apps/tell-time/logic/wording';

/**
 * French kids play the games (ENH-0041). A kid whose account is French (made by the admin,
 * who now sees Français in the New user form) plays a round of Tell the time and a round of Math
 * in French, each with one wrong answer: French answer buttons, "La bonne réponse est ...", the
 * explanation naming "la petite aiguille" / "la grande aiguille", Otto in French and the French
 * result screen. Then both games at 320 px with 200% text: no sideways scroll, big buttons.
 *
 * Plays rounds (writes progress), so it skips on production.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

const NNBSP = ' '; // before ! and ?, as French typography wants
const NBSP = ' '; // before :

const FR = {
  ttCard: 'Lire l’heure',
  mathCard: /^Maths/,
  clock: 'Horloge à aiguilles',
  ttOptions: 'Choisis l’heure',
  mathOptions: 'Choisis la réponse',
  progress: (n: number) => `Question ${n} sur 10`,
  right: `C’est juste${NNBSP}!`,
  ttWrong: (time: string) => `Pas tout à fait. La bonne réponse est${NBSP}: ${time}`,
  mathWrong: (n: number) => `Pas tout à fait. La bonne réponse est ${n}.`,
  ttWhy: 'Comment lire l’heure',
  hourHand: 'La petite aiguille montre l’heure.',
  minuteHand: 'La grande aiguille montre les minutes.',
  handWords: { hour: 'heures', minute: 'minutes' },
  mathWhy: 'Comment réfléchir',
  gotIt: 'J’ai compris',
  next: 'Suivant',
  finish: 'Voir mon résultat',
  result: (n: number) => `Tu as ${n} sur 10`,
  xpBonus: (xp: number, bonus: number) => `+${xp} XP, dont +${bonus} de bonus de série`,
  stars: (n: number) => `${n} étoiles sur 3`,
  ottoRoundCheer: `Quelle manche${NNBSP}! Je suis fier de toi${NNBSP}!`,
  home: 'Retour à l’accueil',
  level: /Niveau \d/,
};

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** A fresh learner whose account language is French, signed in on `page`. */
async function signInFrenchKid(page: Page) {
  const kid = { username: uniqueUsername('fr'), pin: '1357' };
  await signInAsAdmin(page);
  const res = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language: 'fr',
  });
  expect(res.status(), 'create French kid').toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
  return kid;
}

async function timeOnClock(page: Page): Promise<{ h: number; m: number }> {
  const clock = page.getByRole('img', { name: FR.clock });
  const hour = Number(await clock.getAttribute('data-hour-angle'));
  const minute = Number(await clock.getAttribute('data-minute-angle'));
  return { h: Math.floor(hour / 30) || 12, m: minute / 6 };
}

/** The number that goes in the blank of "a op b = c" (see math.spec.ts). */
async function mathAnswer(page: Page): Promise<number> {
  const problem = (await page.getByTestId('m-problem').getAttribute('data-problem'))!;
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

const exact = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

async function expectNoSidewaysScroll(page: Page, label: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const el = (globalThis as unknown as BrowserDoc).document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(scrollWidth, `${label}: page is wider than the screen`).toBeLessThanOrEqual(clientWidth);
}

async function expectBigButtons(page: Page, group: string, label: string) {
  const options = page.getByRole('group', { name: group }).getByRole('button');
  await expect(options).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    const box = (await options.nth(i).boundingBox())!;
    expect(box.height, `${label}: button height`).toBeGreaterThanOrEqual(44);
    expect(box.width, `${label}: button width`).toBeGreaterThanOrEqual(44);
  }
}

/**
 * A round of Tell the time in French; question 1 wrong. `check` runs the layout checks on the
 * question, the explanation and the result screen (used at 320 px / 200% text).
 */
async function playTellTime(page: Page, check?: (label: string) => Promise<void>) {
  const options = page.getByRole('group', { name: FR.ttOptions }).getByRole('button');
  const status = page.getByRole('status');
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(FR.progress(i + 1))).toBeVisible();
    await expect(options).toHaveCount(4);
    const right = timeInWords(await timeOnClock(page), 'fr');
    const texts = await options.allTextContents();
    expect(new Set(texts).size, 'four different times').toBe(4);
    expect(texts).toContain(right);
    if (i === 0 && check) await check('tell-time question');
    await page.waitForTimeout(350); // a real look: under 300 ms earns no XP
    if (i === 0) {
      const wrong = texts.find((t) => t !== right)!;
      await options.filter({ hasText: exact(wrong) }).click();
      await expect(page.getByTestId('tt-feedback')).toHaveText(FR.ttWrong(right));
      const why = status.getByTestId('tt-why');
      await expect(why).toContainText(FR.ttWhy);
      await expect(why).toContainText(FR.hourHand);
      await expect(why).toContainText(FR.minuteHand);
      // The rule ends with the right time in French words ("... On dit trois heures et quart.").
      await expect(why.getByTestId('tt-why-rule')).toHaveText(new RegExp(` ${right}\\.$`));
      const clock = page.getByRole('img', { name: FR.clock });
      await expect(clock.locator('text', { hasText: FR.handWords.hour })).toHaveCount(1);
      await expect(clock.locator('text', { hasText: FR.handWords.minute })).toHaveCount(1);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      if (check) await check('tell-time explanation');
      await page.getByRole('button', { name: FR.gotIt }).click();
    } else {
      await options.filter({ hasText: exact(right) }).click();
      await expect(page.getByTestId('tt-feedback')).toContainText(FR.right);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
      await page.getByRole('button', { name: i < 9 ? FR.next : FR.finish }).click();
    }
  }
  await expect(page.getByRole('heading', { level: 2, name: FR.result(9) })).toBeVisible();
  await expect(page.getByTestId('tt-xp')).toHaveText(FR.xpBonus(104, 14));
  await expect(page.getByRole('img', { name: FR.stars(2) })).toBeVisible();
  await expect(page.getByTestId('tt-otto-line')).toHaveText(FR.ottoRoundCheer);
  if (check) await check('tell-time result');
}

/** A round of Math in French; question 1 wrong. */
async function playMath(page: Page, check?: (label: string) => Promise<void>) {
  const options = page.getByRole('group', { name: FR.mathOptions }).getByRole('button');
  const status = page.getByRole('status');
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(FR.progress(i + 1))).toBeVisible();
    await expect(options).toHaveCount(4);
    const answer = await mathAnswer(page);
    const texts = await options.allTextContents();
    expect(texts).toContain(String(answer));
    if (i === 0 && check) await check('math question');
    await page.waitForTimeout(350);
    if (i === 0) {
      const wrong = texts.find((x) => x !== String(answer))!;
      await options.filter({ hasText: exact(wrong) }).click();
      await expect(page.getByTestId('m-feedback')).toHaveText(FR.mathWrong(answer));
      const why = status.getByTestId('m-why');
      await expect(why).toContainText(FR.mathWhy);
      await expect(why).toContainText(`= ${answer}`);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      if (check) await check('math explanation');
      await page.getByRole('button', { name: FR.gotIt }).click();
    } else {
      await options.filter({ hasText: exact(String(answer)) }).click();
      await expect(page.getByTestId('m-feedback')).toContainText(FR.right);
      await page.getByRole('button', { name: i < 9 ? FR.next : FR.finish }).click();
    }
  }
  await expect(page.getByRole('heading', { level: 2, name: FR.result(9) })).toBeVisible();
  await expect(page.getByTestId('m-xp')).toHaveText(FR.xpBonus(104, 14));
  if (check) await check('math result');
}

test.describe('French kid plays the games (ENH-0041)', () => {
  test.setTimeout(120_000);

  test('a round of Tell the time and a round of Math, all in French', async ({
    page,
    pageErrors,
  }) => {
    await signInFrenchKid(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

    await page.getByRole('link', { name: FR.ttCard }).click();
    await expect(page).toHaveURL(/\/apps\/tell-time$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(FR.ttCard);
    await page.getByTestId('tt-mode-read-clock').click(); // ENH-0011: the mode picker
    await playTellTime(page);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: FR.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: FR.ttCard })).toContainText(FR.level);

    await page.getByRole('link', { name: FR.mathCard }).click();
    await expect(page).toHaveURL(/\/apps\/math$/);
    await playMath(page);
    await page.getByRole('button', { name: FR.home }).click();
    await expect(page.getByRole('link', { name: FR.mathCard })).toContainText('104 XP');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('French games on a 320 px phone with 200% text (ENH-0041)', () => {
  test.setTimeout(120_000);
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  test('question, explanation and result fit: no sideways scroll, big buttons', async ({
    page,
    pageErrors,
  }) => {
    await signInFrenchKid(page);
    const bigText = () =>
      page.evaluate(() => {
        (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
      });

    await page.goto('/apps/tell-time');
    await page.getByTestId('tt-mode-read-clock').click(); // ENH-0011: the mode picker
    await expect(page.getByRole('img', { name: FR.clock })).toBeVisible();
    await bigText();
    await playTellTime(page, async (label) => {
      await expectNoSidewaysScroll(page, label);
      if (label === 'tell-time question') await expectBigButtons(page, FR.ttOptions, label);
      if (label === 'tell-time explanation') {
        // BUG-0022: focus on the explanation, Tab = "J'ai compris" (in the flow, not sticky).
        const gotIt = page.getByRole('button', { name: FR.gotIt });
        await expectExplanationThenGotIt(page, gotIt);
        await expect(gotIt).toBeInViewport();
      }
      if (label === 'tell-time result') {
        await expect(page.getByRole('button', { name: FR.home })).toBeVisible();
      }
    });

    await page.goto('/apps/math');
    await expect(page.getByTestId('m-problem')).toBeVisible();
    await bigText();
    await playMath(page, async (label) => {
      await expectNoSidewaysScroll(page, label);
      if (label === 'math question') await expectBigButtons(page, FR.mathOptions, label);
    });
    expect(pageErrors).toEqual([]);
  });
});
