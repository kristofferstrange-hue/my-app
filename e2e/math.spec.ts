import { answerOf, makeRound, seededRng, type Question } from '../src/apps/math/logic/problems';
import { test, expect, type Page } from './fixtures';
import { describeGotIt } from './helpers/got-it';
import { errorCode, postJson } from './helpers/api';
import { loginAsLearner, loginViaApi, logout, requireCredentials } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectWholeWords } from './helpers/words';
import { formatProblem } from '../src/apps/math/logic/explain';

/**
 * "Math" slice 1 (ENH-0015): a new kid sees the Math card with "New!", plays a round of 10
 * ("8 + 5 = ?", 4 number buttons) with one wrong answer that shows the "make ten" explanation,
 * and gets the result screen (en). The same round in nb. On a 320 px phone with 200% text the
 * problem, the buttons and Otto do not overlap. A forged result gets 400 VALIDATION.
 * Plays rounds (writes progress), so it skips on production.
 *
 * The questions are random: the spec reads the problem from `data-problem` ("? + 5 = 12").
 *
 * Slice 2 (ENH-0038): a kid who levels up past level 5 (rounds posted through the API, scored
 * by the server as usual) gets the 2, 5 and 10 tables on level 6 with a repeated-addition
 * explanation, and division on level 8 (nb, and on a 320 px phone with 200% text).
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

const TEXT = {
  en: {
    card: /^Math/,
    options: 'Choose the answer',
    progress: (n: number) => `Question ${n} of 10`,
    right: 'Right!',
    wrong: (answer: number) => `Not quite. The right answer is ${answer}.`,
    why: 'How to think',
    gotIt: 'Got it',
    next: 'Next',
    finish: 'See my result',
    result: (n: number) => `You got ${n} of 10`,
    home: 'Back to the start page',
    again: 'Play again',
    levelUp: (level: number) => `Level up! You are now on level ${level}.`,
    makeTen: "Let's make ten.",
  },
  nb: {
    card: /^Matte/,
    options: 'Velg svaret',
    progress: (n: number) => `Oppgave ${n} av 10`,
    right: 'Riktig!',
    wrong: (answer: number) => `Ikke helt. Riktig svar er ${answer}.`,
    why: 'Slik kan du tenke',
    gotIt: 'Skjønner!',
    next: 'Neste',
    finish: 'Se resultatet',
    result: (n: number) => `Du fikk ${n} av 10`,
    home: 'Tilbake til startsiden',
    again: 'Spill igjen',
    levelUp: (level: number) => `Nytt nivå! Du er nå på nivå ${level}.`,
    makeTen: 'La oss lage ti.',
  },
} as const;
type Lang = keyof typeof TEXT;

type BrowserDoc = {
  document: {
    documentElement: { scrollWidth: number; clientWidth: number; style: { fontSize: string } };
  };
};

/** The number that goes in the blank of "a op b = c" (+, −, × and :). */
function solve(problem: string): number {
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (op === '×') return n(a) * n(b);
  if (op === ':') return n(a) / n(b);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

async function currentAnswer(page: Page): Promise<number> {
  const problem = await page.getByTestId('m-problem').getAttribute('data-problem');
  return solve(problem!);
}

async function showInNorwegian(page: Page) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH' ? route.abort() : route.fallback(),
  );
  await page.getByRole('button', { name: 'Norsk (bokmål)' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
}

/**
 * What "How to think" must show for a times or division question (ENH-0038): 4 × 3 as
 * "4 × 3 = 3 + 3 + 3 + 3 = 12"; 56 : 8 as "56 : 8 = 7" and then "7 × 8 = 8 + ... = 56".
 */
function tablesWhy(problem: string): string[] {
  const [a, op, b] = problem.split(' ').map((x) => (x === '×' || x === ':' ? x : Number(x)));
  const timesEq = (x: number, y: number) =>
    x === 1
      ? `1 × ${y} = ${y}`
      : `${x} × ${y} = ${Array.from({ length: x }, () => y).join(' + ')} = ${x * y}`;
  if (op === '×') return [timesEq(a as number, b as number)];
  const q = (a as number) / (b as number);
  return [`${a} : ${b} = ${q}`, timesEq(q, b as number)];
}

/**
 * What "How to think" must start with for a level 9-11 question (ENH-0039): the tens and ones
 * split, "47 + 28 = 40 + 20 + ..." or "72 − 38 = 72 − 30 − ...". Both numbers are 10..99 on
 * levels 9 and 10, so their tens are never 0. When the split would only repeat the question
 * ("23 − 10", "20 + 30": no ones to split off), the app goes straight to the answer.
 */
function splitWhy(problem: string): string {
  const [a, op, b] = problem.split(' ');
  const [x, y] = [Number(a), Number(b)];
  const tens = (n: number) => String(Math.floor(n / 10) * 10);
  if (op === '+') {
    return x % 10 === 0 && y % 10 === 0
      ? `${a} + ${b} = ${x + y}`
      : `${a} + ${b} = ${tens(x)} + ${tens(y)}`;
  }
  return y % 10 === 0 ? `${a} − ${b} = ${x - y}` : `${a} − ${b} = ${a} − ${tens(y)}`;
}

/**
 * Plays a full round; question 1 is answered wrong. Ends on the result screen. With `op`, every
 * question must be that kind (× or :) and the explanation must be the tables one. With `within`
 * (ENH-0039, levels 9-11), every question is + or − of two numbers of 10 or more with a result
 * from 1 to `within`; on levels 9-10 (`within` 100) the explanation splits tens and ones.
 */
async function playRound(page: Page, lang: Lang, op?: '×' | ':', within?: 100 | 1000) {
  const t = TEXT[lang];
  const options = page.getByRole('group', { name: t.options }).getByRole('button');
  for (let i = 0; i < 10; i++) {
    await expect(page.getByText(t.progress(i + 1))).toBeVisible();
    await expect(options).toHaveCount(4);
    const answer = await currentAnswer(page);
    const problem = (await page.getByTestId('m-problem').getAttribute('data-problem'))!;
    if (op) {
      expect(problem.split(' ')[1]).toBe(op);
      expect(Number.isInteger(answer)).toBe(true);
      if (op === ':') expect(problem).not.toMatch(/: 0 /);
    }
    if (within) {
      const [a, sign, b] = problem.split(' ');
      expect(['+', '−']).toContain(sign);
      expect(Number(a)).toBeGreaterThanOrEqual(within === 1000 ? 100 : 10);
      expect(Number(b)).toBeGreaterThanOrEqual(10);
      expect(answer).toBeGreaterThanOrEqual(1);
      expect(answer).toBeLessThanOrEqual(within);
    }
    const texts = await options.allTextContents();
    expect(new Set(texts).size).toBe(4);
    expect(texts).toContain(String(answer));
    for (const x of texts) expect(Number(x)).toBeGreaterThanOrEqual(0);
    // A real think: answers under 300 ms earn no XP.
    await page.waitForTimeout(350);
    const status = page.getByRole('status');
    if (i === 0) {
      const wrong = texts.find((x) => x !== String(answer))!;
      await options.filter({ hasText: new RegExp(`^${wrong}$`) }).click();
      await expect(page.getByTestId('m-feedback')).toHaveText(t.wrong(answer));
      const why = status.getByTestId('m-why');
      await expect(why).toContainText(t.why);
      await expect(why).toContainText(`= ${answer}`);
      if (op) for (const line of tablesWhy(problem)) await expect(why).toContainText(line);
      if (within === 100) await expect(why).toContainText(splitWhy(problem));
      // Otto only says "Let's make ten" when the explanation makes ten.
      if (within) await expect(status.getByTestId('game-mascot')).not.toContainText(t.makeTen);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
      await page.getByRole('button', { name: t.gotIt }).click();
    } else {
      await options.filter({ hasText: new RegExp(`^${answer}$`) }).click();
      await expect(page.getByTestId('m-feedback')).toContainText(t.right);
      await expect(status.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
      await expect(status.getByTestId('m-why')).toHaveCount(0);
      await page.getByRole('button', { name: i < 9 ? t.next : t.finish }).click();
    }
  }
  await expect(page.getByRole('heading', { level: 2, name: t.result(9) })).toBeVisible();
  // 9 right in a row after a wrong start: 90 + 7 x 2, 2 stars (same rules as Tell the time).
  await expect(page.getByTestId('m-xp')).toContainText('+104 XP');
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

/** Forged rounds the server must refuse with 400 VALIDATION, storing nothing. */
async function postForgedResults(page: Page) {
  const answer = (i: number) => ({ a: 2, op: '+', b: i, blank: 'c', chosen: 2 + i, ms: 2000 });
  const good = Array.from({ length: 10 }, (_, i) => answer(i));
  const forged = [
    good.slice(0, 9), // wrong length
    [...good.slice(0, 9), good[0]], // a question twice
    [...good.slice(0, 9), { ...good[9]!, a: 25 }], // a number out of range
    [...good.slice(0, 9), { a: 3, op: '-', b: 8, blank: 'c', chosen: 0, ms: 2000 }], // negative
    [...good.slice(0, 9), { a: 15, op: '+', b: 9, blank: 'c', chosen: 20, ms: 2000 }], // above 20
    [...good.slice(0, 9), { a: 5, op: ':', b: 0, blank: 'c', chosen: 0, ms: 2000 }], // by 0
    [...good.slice(0, 9), { a: 57, op: ':', b: 8, blank: 'c', chosen: 7, ms: 2000 }], // not whole
    [...good.slice(0, 9), { a: 11, op: 'x', b: 9, blank: 'c', chosen: 99, ms: 2000 }], // table 11
  ];
  for (const answers of forged) {
    const res = await postJson(page.request, '/api/apps/math/results', { answers, xp: 1000 });
    expect(res.status()).toBe(400);
    expect(await errorCode(res)).toBe('VALIDATION');
  }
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

/**
 * Plays perfect rounds through the API (the server scores them as usual: two good rounds in a
 * row move up a level) until the kid is on `target`. Returns the level reached.
 */
async function levelUpTo(page: Page, target: number, goodRoundsAtTarget = 0) {
  let level = 1;
  let good = 0;
  for (let i = 0; i < 40 && (level < target || good < goodRoundsAtTarget); i++) {
    const answers = makeRound(level, seededRng(Date.now() + i)).map((q) => ({
      a: q.a,
      op: q.op,
      b: q.b,
      blank: q.blank,
      chosen: answerOf(q),
      ms: 2000,
    }));
    const res = await postJson(page.request, '/api/apps/math/results', { answers });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as {
      progress: { level: number; data: { goodRounds: number } };
    };
    level = body.progress.level;
    good = body.progress.data.goodRounds;
  }
  expect(level).toBe(target);
  return level;
}

test.describe('math (ENH-0015)', () => {
  test.setTimeout(90_000);

  test('a new kid: Math card with "New!", a round in en, result, card no longer new', async ({
    page,
    pageErrors,
  }) => {
    const kid = { username: uniqueUsername('math'), pin: '2468' };
    await signInAsAdmin(page);
    const created = await postJson(page.request, '/api/admin/users', {
      ...kid,
      role: 'learner',
      language: 'en',
    });
    expect(created.status()).toBe(201);
    await logout(page);
    await loginViaApi(page, kid);

    // Forged results are refused and store nothing: the kid is still new, with 0 XP.
    await postForgedResults(page);
    const progress = await (await page.request.get('/api/apps/math/progress')).json();
    expect(progress).toMatchObject({ progress: { xp: 0, level: 1, data: { rounds: 0 } } });

    await page.goto('/');
    const card = page.getByRole('link', { name: TEXT.en.card });
    await expect(card).toContainText('New!');
    await card.click();
    await expect(page).toHaveURL(/\/apps\/math$/);
    await playRound(page, 'en');
    await page.getByRole('button', { name: TEXT.en.home }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: TEXT.en.card })).not.toContainText('New!');
    await expect(page.getByRole('link', { name: TEXT.en.card })).toContainText('104 XP');
    expect(pageErrors).toEqual([]);
  });

  test('a round in nb', async ({ page, pageErrors }) => {
    await loginAsLearner(page);
    await page.goto('/');
    await showInNorwegian(page);
    await page.getByRole('link', { name: TEXT.nb.card }).click();
    await expect(page).toHaveURL(/\/apps\/math$/);
    await playRound(page, 'nb');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('math on a 320 px phone with 200% text', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  test('problem, buttons and Otto do not overlap; buttons are big; no sideways scroll', async ({
    page,
  }) => {
    await loginAsLearner(page);
    await page.goto('/apps/math');
    const options = page.getByRole('group', { name: TEXT.en.options }).getByRole('button');
    await expect(options).toHaveCount(4);
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
    const answer = await currentAnswer(page);
    const texts = await options.allTextContents();
    await options
      .filter({ hasText: new RegExp(`^${texts.find((x) => x !== String(answer))}$`) })
      .click();
    await expect(page.getByTestId('m-why')).toBeVisible();

    const box = async (l: ReturnType<Page['getByTestId']>) => (await l.boundingBox())!;
    const overlaps = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const problem = await box(page.getByTestId('m-problem'));
    const otto = await box(page.getByTestId('game-mascot'));
    expect(overlaps(problem, otto)).toBe(false);
    for (let i = 0; i < 4; i++) {
      const b = (await options.nth(i).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(overlaps(b, problem)).toBe(false);
      expect(overlaps(b, otto)).toBe(false);
    }
    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe('math tables and division (ENH-0038)', () => {
  test.setTimeout(120_000);

  test('after level 5 a kid levels up into the 2, 5 and 10 tables (en)', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'mathx', 'en');
    // On level 5 with one good round: one more good round moves the kid up.
    await levelUpTo(page, 5, 1);
    await page.goto('/apps/math');
    await playRound(page, 'en');
    await expect(page.getByTestId('m-level-line')).toHaveText(TEXT.en.levelUp(6));
    await page.getByRole('button', { name: TEXT.en.again }).click();
    await playRound(page, 'en', '×');
    expect(pageErrors).toEqual([]);
  });

  test('on level 8 a kid divides within the 10 x 10 table (nb)', async ({ page, pageErrors }) => {
    await newKid(page, 'mathdiv', 'nb');
    await levelUpTo(page, 8);
    await page.goto('/apps/math');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
    await playRound(page, 'nb', ':');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('math division on a 320 px phone with 200% text (ENH-0038)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(120_000);

  test('the division explanation wraps: no overlap, no sideways scroll', async ({ page }) => {
    await newKid(page, 'mathdiv320', 'en');
    await levelUpTo(page, 8);
    await page.goto('/apps/math');
    const options = page.getByRole('group', { name: TEXT.en.options }).getByRole('button');
    await expect(options).toHaveCount(4);
    await page.evaluate(() => {
      (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
    });
    const answer = await currentAnswer(page);
    const texts = await options.allTextContents();
    await options
      .filter({ hasText: new RegExp(`^${texts.find((x) => x !== String(answer))}$`) })
      .click();
    await expect(page.getByTestId('m-why')).toContainText(`= ${answer}`);
    const problem = (await page.getByTestId('m-problem').boundingBox())!;
    const otto = (await page.getByTestId('game-mascot').boundingBox())!;
    const why = (await page.getByTestId('m-why').boundingBox())!;
    expect(problem.y + problem.height).toBeLessThanOrEqual(otto.y + 1);
    expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
    for (let i = 0; i < 4; i++) {
      const b = (await options.nth(i).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.y).toBeGreaterThanOrEqual(why.y + why.height - 1);
    }
    const { scrollWidth, clientWidth } = await page.evaluate(() => {
      const el = (globalThis as unknown as BrowserDoc).document.documentElement;
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
    });
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe('math within 100 and 1000 (ENH-0039)', () => {
  test.setTimeout(150_000);

  test('after division a kid levels up to within 100 and gets the tens-and-ones split (en)', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page, 'math100', 'en');
    // On level 8 with one good round: the old top is no longer the end.
    await levelUpTo(page, 8, 1);
    await page.goto('/apps/math');
    await playRound(page, 'en', ':');
    await expect(page.getByTestId('m-level-line')).toHaveText(TEXT.en.levelUp(9));
    await page.getByRole('button', { name: TEXT.en.again }).click();
    await expect(page.locator('.m-badge')).toHaveText('Level 9');
    await playRound(page, 'en', undefined, 100);
    expect(pageErrors).toEqual([]);
  });

  test('on level 11 a kid adds and takes away within 1000 (nb)', async ({ page, pageErrors }) => {
    await newKid(page, 'math1000', 'nb');
    await levelUpTo(page, 11);
    await page.goto('/apps/math');
    await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
    await expect(page.locator('.m-badge')).toHaveText('Nivå 11');
    await playRound(page, 'nb', undefined, 1000);
    expect(pageErrors).toEqual([]);
  });

  test('forged level 9-11 results get 400 VALIDATION', async ({ page }) => {
    await newKid(page, 'math1000f', 'en');
    const ok = { a: 347, op: '+', b: 285, blank: 'c', chosen: 632, ms: 2000 };
    const good = Array.from({ length: 10 }, (_, i) => ({ ...ok, b: 285 + i, chosen: 632 + i }));
    const forged = [
      { a: 38, op: '-', b: 72, blank: 'c', chosen: 0, ms: 2000 }, // negative
      { a: 600, op: '+', b: 401, blank: 'c', chosen: 1001, ms: 2000 }, // above 1000
      { a: 347, op: '+', b: 285, blank: 'a', chosen: 347, ms: 2000 }, // no missing numbers
      { a: 1001, op: '-', b: 10, blank: 'c', chosen: 991, ms: 2000 },
    ];
    expect(
      (await postJson(page.request, '/api/apps/math/results', { answers: good })).status(),
    ).toBe(200);
    for (const bad of forged) {
      const answers = [...good.slice(0, 9), bad];
      const res = await postJson(page.request, '/api/apps/math/results', { answers });
      expect(res.status()).toBe(400);
      expect(await errorCode(res)).toBe('VALIDATION');
    }
  });
});

/** A fixed round: the app seeds its round with Date.now(), so the spec fixes the page clock. */
const SEED = Date.UTC(2026, 11, 8);

/**
 * The first fixed seed from SEED whose round on `level` starts with a question that `want`
 * accepts. The search is deterministic, so every run gets the same round.
 */
function seedFor(level: number, want: (q: Question) => boolean): { seed: number; q: Question } {
  for (let seed = SEED; seed < SEED + 5000; seed++) {
    const q = makeRound(level, seededRng(seed))[0]!;
    if (want(q)) return { seed, q };
  }
  throw new Error(`no seed for level ${level}`);
}

type Box = { x: number; y: number; width: number; height: number };

/** Four answer boxes in two rows of two (the 2 x 2 grid). */
function expectTwoByTwo(label: string, boxes: Box[]) {
  const rows = new Set(boxes.map((b) => Math.round(b.y)));
  const cols = new Set(boxes.map((b) => Math.round(b.x)));
  expect(rows.size, `${label}: rows`).toBe(2);
  expect(cols.size, `${label}: columns`).toBe(2);
}

test.describe('math within 1000 on a phone with 200% text (ENH-0039, BUG-0036)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(150_000);

  // BUG-0036: a level 11 question with only 1- and 2-digit answers kept two columns, so after a
  // pick the check or cross pushed the number out of its button. Fixed seeds, so every run draws
  // the same question (the old random round failed only now and then).
  const cases: { name: string; width: number; want: (q: Question) => boolean }[] = [
    { name: '1- and 2-digit answers', width: 320, want: (q) => Math.max(...q.options) < 100 },
    { name: '3-digit answers', width: 320, want: (q) => Math.min(...q.options) >= 100 },
    { name: '1- and 2-digit answers', width: 375, want: (q) => Math.max(...q.options) < 100 },
  ];
  for (const { name, width, want } of cases) {
    test(`${width} px, level 11, ${name}: numbers and the split explanation fit, no overlap, no sideways scroll`, async ({
      page,
      pageErrors,
    }) => {
      await page.setViewportSize({ width, height: 640 });
      await newKid(page, `m1k${width}${name[0]}`, 'en');
      await levelUpTo(page, 11);
      const { seed, q } = seedFor(11, want);
      await page.clock.setFixedTime(seed);
      await page.goto('/apps/math');
      await expect(page.getByTestId('m-problem')).toHaveAttribute('data-problem', formatProblem(q));
      const options = page.getByRole('group', { name: TEXT.en.options }).getByRole('button');
      await expect(options).toHaveCount(4);
      // 100% text: still 2 x 2.
      const small: Box[] = [];
      for (let i = 0; i < 4; i++) small.push((await options.nth(i).boundingBox())!);
      expectTwoByTwo(`${width} px 100%`, small);
      await page.evaluate(() => {
        (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
      });
      const answer = answerOf(q);
      await options
        .filter({ hasText: new RegExp(`^${q.options.find((x) => x !== answer)}$`) })
        .click();
      await expect(page.getByTestId('m-why')).toContainText(`= ${answer}`);
      const problem = (await page.getByTestId('m-problem').boundingBox())!;
      const otto = (await page.getByTestId('game-mascot').boundingBox())!;
      const why = (await page.getByTestId('m-why').boundingBox())!;
      expect(problem.y + problem.height).toBeLessThanOrEqual(otto.y + 1);
      expect(otto.y + otto.height).toBeLessThanOrEqual(why.y + 1);
      const boxes: Box[] = [];
      for (let i = 0; i < 4; i++) {
        const button = options.nth(i);
        const b = (await button.boundingBox())!;
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(width);
        expect(b.y).toBeGreaterThanOrEqual(why.y + why.height - 1);
        // The number (and the check or cross) stays inside its button.
        const spill = await button.evaluate((el) => {
          const e = el as unknown as { scrollWidth: number; clientWidth: number };
          return e.scrollWidth - e.clientWidth;
        });
        expect(spill, `button ${i + 1} content wider than the button`).toBeLessThanOrEqual(0);
        boxes.push(b);
      }
      for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) {
          const [a, b] = [boxes[i]!, boxes[j]!];
          const apart =
            a.x + a.width <= b.x + 0.5 ||
            b.x + b.width <= a.x + 0.5 ||
            a.y + a.height <= b.y + 0.5 ||
            b.y + b.height <= a.y + 0.5;
          expect(apart, `buttons ${i + 1} and ${j + 1} overlap`).toBe(true);
        }
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('math large text, fixed rounds (BUG-0031)', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(150_000);

  const cases: { level: number; lang: Lang }[] = [
    { level: 1, lang: 'en' },
    { level: 8, lang: 'nb' },
    { level: 11, lang: 'nb' },
  ];
  for (const { level, lang } of cases) {
    test(`320 px / 200%: level ${level} (${lang}), "How to think", the feedback and the buttons wrap between words`, async ({
      page,
      pageErrors,
    }) => {
      await newKid(page, `mathww${level}`, lang);
      if (level > 1) await levelUpTo(page, level);
      const q = makeRound(level, seededRng(SEED))[0]!;
      await page.clock.setFixedTime(SEED);
      await page.goto('/apps/math');
      await expect(page.getByTestId('m-problem')).toHaveAttribute('data-problem', formatProblem(q));
      await page.evaluate(() => {
        (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
      });
      const answer = answerOf(q);
      const options = page.getByRole('group', { name: TEXT[lang].options }).getByRole('button');
      await options
        .filter({ hasText: new RegExp(`^${q.options.find((x) => x !== answer)}$`) })
        .click();
      await expect(page.getByTestId('m-why')).toContainText(`= ${answer}`);

      const label = `L${level} ${lang}`;
      await expectWholeWords(page, `${label} how to think`, '.m-why');
      await expectWholeWords(page, `${label} feedback`, '.m-feedback');
      await expectWholeWords(page, `${label} buttons`, '.m-option, .m-button');
      const why = (await page.getByTestId('m-why').boundingBox())!;
      expect(why.x).toBeGreaterThanOrEqual(0);
      expect(why.x + why.width).toBeLessThanOrEqual(320);
      // The answer buttons: big, inside the screen, apart, and the number (with its check or
      // cross) inside its button.
      const boxes: { x: number; y: number; width: number; height: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const button = options.nth(i);
        const b = (await button.boundingBox())!;
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(320);
        expect(b.y).toBeGreaterThanOrEqual(why.y + why.height - 1);
        const spill = await button.evaluate((el) => {
          const e = el as unknown as { scrollWidth: number; clientWidth: number };
          return e.scrollWidth - e.clientWidth;
        });
        expect(
          spill,
          `${label}: button ${i + 1} content wider than the button`,
        ).toBeLessThanOrEqual(0);
        boxes.push(b);
      }
      for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) {
          const [a, b] = [boxes[i]!, boxes[j]!];
          const apart =
            a.x + a.width <= b.x + 0.5 ||
            b.x + b.width <= a.x + 0.5 ||
            a.y + a.height <= b.y + 0.5 ||
            b.y + b.height <= a.y + 0.5;
          expect(apart, `${label}: buttons ${i + 1} and ${j + 1} overlap`).toBe(true);
        }
      const { scrollWidth, clientWidth } = await page.evaluate(() => {
        const el = (globalThis as unknown as BrowserDoc).document.documentElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
      });
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      expect(pageErrors).toEqual([]);
    });
  }
});

// BUG-0022, BUG-0030: "Got it" in the page flow after the explanation, at 320/200 and 375 x 667.
describeGotIt({ id: 'math', p: 'm', picture: '.m-question' });
