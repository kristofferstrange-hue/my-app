import {
  KINDS,
  makeRound,
  nextOf,
  seededRng,
  type Pattern,
} from '../src/apps/pattern-hunt/logic/patterns';
import { scoreRound } from '../src/shared/game/scoring';
import { test, expect, type Page } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';

/**
 * "Pattern hunt" (ENH-0046): a new kid sees the "Pattern hunt" card with "New!" and its icon,
 * opens the game on level 1 and plays a round of 10 ("4, 7, 10, 13, 16, ?" or shapes, 4
 * buttons). A wrong number answer shows the jumps, the rule and the equation (en); a wrong
 * shape answer shows the repeating block boxed (nb). On a 320 px phone with 200% text the
 * terms wrap without overlap and the buttons stay reachable. Forged results get 400 VALIDATION
 * and store nothing. Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random: the spec reads each one from `data-question` ("add:4:3") and works
 * out the answer with the game's own `nextOf`.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

const TEXT = {
  en: {
    card: /^Pattern hunt/,
    question: 'What comes next?',
    options: 'Choose the answer',
    sequence: 'The pattern',
    next: 'what comes next',
    progress: (n: number) => `Question ${n} of 10`,
    right: 'Right!',
    wrong: 'Not quite. The right answer is',
    why: 'How to think',
    gotIt: 'Got it',
    nextButton: 'Next',
    finish: 'See my result',
    result: (n: number) => `You got ${n} of 10`,
    home: 'Back to the start page',
    jumps: 'Look at the jumps between the numbers!',
    repeat: 'Look for the part that repeats!',
    repeats: (n: number) => `The pattern repeats every ${n} shapes.`,
  },
  nb: {
    card: /^Mønsterjakt/,
    question: 'Hva kommer etterpå?',
    options: 'Velg svaret',
    sequence: 'Mønsteret',
    next: 'hva som kommer etterpå',
    progress: (n: number) => `Oppgave ${n} av 10`,
    right: 'Riktig!',
    wrong: 'Ikke helt. Riktig svar er',
    why: 'Slik kan du tenke',
    gotIt: 'Skjønner!',
    nextButton: 'Neste',
    finish: 'Se resultatet',
    result: (n: number) => `Du fikk ${n} av 10`,
    home: 'Tilbake til startsiden',
    jumps: 'Se på hoppene mellom tallene!',
    repeat: 'Se etter biten som gjentar seg!',
    repeats: (n: number) => `Mønsteret gjentar seg etter ${n} figurer.`,
  },
} as const;
type Lang = keyof typeof TEXT;

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** "alt:10:5:2" -> {kind: 'alt', a: 10, b: 5, c: 2} */
function parseQuestion(key: string): Pattern {
  const [kind, a, b, c] = key.split(':');
  expect(KINDS).toContain(kind);
  return {
    kind: kind as Pattern['kind'],
    a: Number(a),
    b: Number(b),
    ...(c === undefined ? {} : { c: Number(c) }),
  };
}

async function currentQuestion(page: Page): Promise<Pattern> {
  return parseQuestion((await page.getByTestId('ph-seq').getAttribute('data-question'))!);
}

const option = (page: Page, value: number) => page.locator(`.ph-option[data-value="${value}"]`);

/** The `data-value` of every answer button (the number, or the shape index). */
async function valuesOf(options: ReturnType<Page['locator']>): Promise<(string | null)[]> {
  const out: (string | null)[] = [];
  for (let i = 0; i < (await options.count()); i++)
    out.push(await options.nth(i).getAttribute('data-value'));
  return out;
}

async function showInNorwegian(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
}

/**
 * Plays a full round. The first question of kind `missOn` ('number' or 'shape') is answered
 * wrong, every other one right. Ends on the result screen and checks the server's XP.
 */
async function playRound(page: Page, lang: Lang, missOn: 'number' | 'shape') {
  const t = TEXT[lang];
  const options = page.getByRole('group', { name: t.options }).getByRole('button');
  const played: { right: boolean; ms: number }[] = [];
  let missed = false;
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(t.progress(i + 1))).toBeVisible();
    await expect(page.getByText(t.question, { exact: true })).toBeVisible();
    await expect(options).toHaveCount(4);
    const seq = page.getByRole('list', { name: t.sequence });
    await expect(seq.getByRole('listitem')).toHaveCount(6);
    await expect(seq.getByRole('listitem').last()).toHaveText(`${t.next}?`);
    const q = await currentQuestion(page);
    const answer = nextOf(q);
    const values = await valuesOf(options);
    expect(new Set(values).size).toBe(4);
    expect(values).toContain(String(answer));
    // A real think: answers under 300 ms earn no XP.
    await page.waitForTimeout(350);
    const status = page.getByRole('status');
    const isShape = q.kind === 'shape';
    if (!missed && (missOn === 'shape') === isShape) {
      missed = true;
      const wrong = Number(values.find((v) => v !== String(answer)));
      await option(page, wrong).click();
      await expect(page.getByTestId('ph-feedback')).toContainText(t.wrong);
      const why = status.getByTestId('ph-why');
      await expect(why).toContainText(t.why);
      await expect(why.getByTestId('ph-rule')).toBeVisible();
      if (isShape) {
        await expect(why.getByTestId('ph-rule')).toHaveText(t.repeats(q.a));
        await expect(why.getByTestId('ph-block')).toHaveCount(Math.ceil(6 / q.a));
        await expect(status.getByTestId('game-mascot')).toContainText(t.repeat);
      } else {
        await expect(why.getByTestId('ph-jump')).toHaveCount(5);
        await expect(why.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));
        await expect(status.getByTestId('game-mascot')).toContainText(t.jumps);
      }
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      await page.getByRole('button', { name: t.gotIt }).click();
      played.push({ right: false, ms: 2000 });
    } else {
      await option(page, answer).click();
      await expect(page.getByTestId('ph-feedback')).toContainText(t.right);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
      await expect(status.getByTestId('ph-why')).toHaveCount(0);
      await page.getByRole('button', { name: i < 9 ? t.nextButton : t.finish }).click();
      played.push({ right: true, ms: 2000 });
    }
  }
  expect(missed).toBe(true);
  await expect(page.getByRole('heading', { level: 2, name: t.result(9) })).toBeVisible();
  await expect(page.getByTestId('ph-xp')).toContainText(`+${scoreRound(played).xp} XP`);
  await expect(page.getByTestId('game-stars')).toBeVisible();
}

/** API login as the admin; waits while setup.spec.ts briefly has no admin. */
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

/** A fresh kid (admin API), signed in on `page`. */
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
}

/** Forged rounds the server must refuse with 400 VALIDATION, storing nothing. */
async function postForgedResults(page: Page) {
  const good = makeRound(1, seededRng(7)).map(({ kind, a, b, c }) => ({
    kind,
    a,
    b,
    ...(c === undefined ? {} : { c }),
    chosen: 0,
    ms: 2000,
  }));
  const last = good[9]!;
  const forged = [
    good.slice(0, 9), // 9 answers
    [...good, last], // 11 answers
    [...good.slice(0, 9), good[0]], // a question twice
    [...good.slice(0, 9), { ...last, kind: 'add', a: 990, b: 5, chosen: 1000 }], // above 1000
    [...good.slice(0, 9), { ...last, kind: 'sub', a: 20, b: 5, chosen: 0 }], // below 0
    [...good.slice(0, 9), { ...last, kind: 'mul', a: 1, b: 10, chosen: 0 }], // not a factor
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 5, b: 0, chosen: 0 }], // period 5
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 2, b: 9999, chosen: 0 }], // no block
    [...good.slice(0, 9), { ...last, kind: 'shape', a: 2, b: 0, chosen: 4 }], // no 5th shape
  ];
  for (const answers of forged) {
    const res = await postJson(page.request, '/api/apps/pattern-hunt/results', {
      answers,
      xp: 1000,
      correct: 10,
    });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION');
  }
}

test.describe('pattern hunt (ENH-0046)', () => {
  test.setTimeout(90_000);

  test('a new kid: card with "New!", level 1, a round in en with a wrong number answer', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'ph', 'en');

    // Forged results are refused and store nothing: the kid is still new, with 0 XP.
    await postForgedResults(page);
    const progress = await (await page.request.get('/api/apps/pattern-hunt/progress')).json();
    expect(progress).toMatchObject({ progress: { xp: 0, level: 1, data: { rounds: 0 } } });

    await page.goto('/');
    const card = page.getByRole('link', { name: TEXT.en.card });
    await expect(card).toContainText('New!');
    await expect(card).toContainText('Find what comes next in the pattern.');
    await expect(card.locator('img')).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL(/\/apps\/pattern-hunt$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
    await playRound(page, 'en', 'number');
    await page.getByRole('button', { name: TEXT.en.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: TEXT.en.card })).not.toContainText('New!');
    expect(pageErrors).toEqual([]);
  });

  test('a round in nb with a wrong shape answer: the block is boxed', async ({
    page,
    pageErrors,
  }) => {
    // A fresh kid on level 1 (shapes are asked on levels 1, 2 and 5 only).
    await newKid(page, 'phnb', 'en');
    await page.goto('/');
    await showInNorwegian(page);
    await page.getByRole('link', { name: TEXT.nb.card }).click();
    await expect(page).toHaveURL(/\/apps\/pattern-hunt$/);
    await playRound(page, 'nb', 'shape');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('pattern hunt on a 320 px phone with 200% text', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(90_000);

  test('terms wrap without overlap, buttons stay big and reachable, no sideways scroll', async ({
    page,
  }) => {
    await newKid(page, 'ph320', 'en');
    await page.goto('/apps/pattern-hunt');
    const options = page.getByRole('group', { name: TEXT.en.options }).getByRole('button');
    await expect(options).toHaveCount(4);
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
    type Box = { x: number; y: number; width: number; height: number };
    const overlaps = (a: Box, b: Box) =>
      a.x < b.x + b.width - 0.5 &&
      b.x < a.x + a.width - 0.5 &&
      a.y < b.y + b.height - 0.5 &&
      b.y < a.y + a.height - 0.5;

    // Find a number question (the first 3 or so can be shapes), answering right until then.
    for (let i = 0; i < 10; i++) {
      const q = await currentQuestion(page);
      if (q.kind !== 'shape') break;
      await option(page, nextOf(q)).click();
      await page.getByRole('button', { name: TEXT.en.nextButton }).click();
    }
    const q = await currentQuestion(page);
    const terms = page.getByTestId('ph-seq').getByRole('listitem');
    const boxes: Box[] = [];
    for (let i = 0; i < (await terms.count()); i++) boxes.push((await terms.nth(i).boundingBox())!);
    expect(boxes).toHaveLength(6);
    for (let i = 0; i < boxes.length; i++) {
      expect(boxes[i]!.x).toBeGreaterThanOrEqual(0);
      expect(boxes[i]!.x + boxes[i]!.width).toBeLessThanOrEqual(320);
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i]!, boxes[j]!)).toBe(false);
    }

    const answer = nextOf(q);
    const values = await valuesOf(options);
    await option(page, Number(values.find((v) => v !== String(answer)))).click();
    await expect(page.getByTestId('ph-why')).toBeVisible();
    await expect(page.getByTestId('ph-eq')).toHaveText(new RegExp(`= ${answer}$`));

    const seq = (await page.getByTestId('ph-seq').boundingBox())!;
    const otto = (await page.getByTestId('game-mascot').boundingBox())!;
    const why = (await page.getByTestId('ph-why').boundingBox())!;
    expect(seq.y + seq.height).toBeLessThanOrEqual(otto.y + 1);
    expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
    for (let i = 0; i < 4; i++) {
      const b = (await options.nth(i).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThanOrEqual(why.y + why.height - 1);
    }
    // "Got it" stays reachable.
    const gotIt = page.getByRole('button', { name: TEXT.en.gotIt });
    await gotIt.scrollIntoViewIfNeeded();
    await expect(gotIt).toBeInViewport();
    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await gotIt.click();
    await expect(page.getByTestId('ph-why')).toHaveCount(0);
  });
});
