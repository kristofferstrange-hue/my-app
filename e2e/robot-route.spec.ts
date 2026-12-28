import {
  LEVELS,
  makePuzzle,
  makeRound,
  seededRng,
  type Puzzle,
} from '../src/apps/robot-route/logic/puzzles';
import { scoreRound } from '../src/shared/game/scoring';
import { test, expect, type Page } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { expectButtonsFit } from './helpers/layout';
import { signInAsAdmin } from './helpers/seed';
import { expectWholeWords } from './helpers/words';

/**
 * "Robot route" (ENH-0062): plan a list of steps that brings the robot to the flag. A keyboard-only
 * round, a round by tapping, a miss and a fix, three misses, reduced motion, forged rounds (400,
 * nothing stored), and at 320 px with 200% text every level x language x result line.
 *
 * The specs work out their routes from the grid ON SCREEN with their own little robot below, not
 * with the game's: if the two ever disagree, a test fails. Plays rounds (writes progress), so it
 * skips on production.
 */

test.skip(isProductionTarget(), 'plays rounds (writes progress)');

type Lang = 'en' | 'nb' | 'fr';
const LANGS: readonly Lang[] = ['en', 'nb', 'fr'];
const NNBSP = '\u202f';
const NBSP = '\u00a0';

const TEXT = {
  en: {
    card: /^Robot route/,
    description: 'Plan the steps that bring the robot to the flag.',
    puzzle: (n: number) => `Puzzle ${n} of 5`,
    goal: 'The robot reached the flag!',
    end: 'The list ended before the robot reached the flag.',
    rock: 'The robot bumped into a rock at step',
    edge: 'The robot bumped into the edge at step',
    way: 'One way that works',
    gotIt: 'Got it',
    solved: (n: number) => `You solved ${n} of 5`,
  },
  nb: {
    card: /^Robotruta/,
    description: 'Planlegg stegene som får roboten fram til flagget.',
    puzzle: (n: number) => `Oppgave ${n} av 5`,
    goal: 'Roboten kom fram til flagget!',
    end: 'Lista tok slutt før roboten kom fram til flagget.',
    rock: 'Roboten krasjet i en stein på steg',
    edge: 'Roboten krasjet i kanten på steg',
    way: 'Én måte som virker',
    gotIt: 'Skjønner!',
    solved: (n: number) => `Du løste ${n} av 5`,
  },
  fr: {
    card: /^Le chemin du robot/,
    description: 'Prépare les étapes qui mènent le robot au drapeau.',
    puzzle: (n: number) => `Énigme ${n} sur 5`,
    goal: `Le robot est arrivé au drapeau${NNBSP}!`,
    end: 'La liste s’est terminée avant le drapeau.',
    rock: 'Le robot a heurté un rocher à l’étape',
    edge: 'Le robot a heurté le bord à l’étape',
    way: 'Un chemin qui marche',
    gotIt: 'J’ai compris',
    solved: (n: number) => `Énigmes résolues${NBSP}: ${n} sur 5`,
  },
} as const;

type BrowserDoc = {
  document: { documentElement: { style: { fontSize: string } } };
};

// ---- the spec's own robot ----

interface Screen {
  size: number;
  x: number;
  y: number;
  dir: number;
  goal: string;
  rocks: Set<string>;
  maxSteps: number;
  maxTimes: number;
}
interface Plan {
  steps: string;
  times: number;
}
interface End {
  outcome: 'goal' | 'rock' | 'edge' | 'end';
  /** Step in the list, and the time through it. */
  step: number;
  lap: number;
}

const MOVES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

function walk(s: Screen, { steps, times }: Plan): End {
  let { x, y, dir } = s;
  for (let lap = 1; lap <= times; lap++) {
    for (let step = 1; step <= steps.length; step++) {
      const what = steps[step - 1];
      if (what === 'L') dir = (dir + 3) % 4;
      if (what === 'R') dir = (dir + 1) % 4;
      if (what !== 'F') continue;
      x += MOVES[dir]![0];
      y += MOVES[dir]![1];
      if (x < 0 || y < 0 || x >= s.size || y >= s.size) return { outcome: 'edge', step, lap };
      if (s.rocks.has(`${x},${y}`)) return { outcome: 'rock', step, lap };
      if (`${x},${y}` === s.goal) return { outcome: 'goal', step, lap };
    }
  }
  return { outcome: 'end', step: steps.length, lap: times };
}

/** The first plan the level allows (shortest list first) whose end `want` accepts. */
function findPlan(s: Screen, want: (end: End) => boolean, longest = s.maxSteps): Plan | null {
  let lists = [''];
  for (let length = 1; length <= longest; length++) {
    // Turning left and straight back is never needed; leaving it out keeps the search small.
    lists = lists.flatMap((l) =>
      ['F', 'L', 'R'].map((c) => l + c).filter((n) => !/LR|RL|RR.?R|LLL/.test(n)),
    );
    for (const steps of lists)
      for (let times = 1; times <= s.maxTimes; times++)
        if (want(walk(s, { steps, times }))) return { steps, times };
  }
  return null;
}

/** A shortest plan to the flag: by search over places when lists get too long to try them all. */
function solvePlan(s: Screen): Plan {
  if (s.maxTimes > 1) {
    const plan = findPlan(s, (e) => e.outcome === 'goal');
    expect(plan, 'the grid on screen can be solved').not.toBeNull();
    return plan!;
  }
  const seen = new Set<string>();
  let front = [{ x: s.x, y: s.y, dir: s.dir, steps: '' }];
  while (front.length > 0) {
    const next: typeof front = [];
    for (const at of front) {
      for (const c of 'FLR') {
        const [dx, dy] = c === 'F' ? MOVES[at.dir]! : [0, 0];
        const dir = (at.dir + (c === 'R' ? 1 : c === 'L' ? 3 : 0)) % 4;
        const to = { x: at.x + dx, y: at.y + dy, dir, steps: at.steps + c };
        const key = `${to.x},${to.y}`;
        if (to.x < 0 || to.y < 0 || to.x >= s.size || to.y >= s.size || s.rocks.has(key)) continue;
        if (key === s.goal) return { steps: to.steps, times: 1 };
        if (seen.has(`${key},${dir}`)) continue;
        seen.add(`${key},${dir}`);
        next.push(to);
      }
    }
    front = next;
  }
  throw new Error('the grid on screen has no route');
}

// ---- the page ----

const board = (page: Page) => page.getByTestId('rr-question').getByTestId('rr-board');
const robot = (page: Page) => page.getByTestId('rr-question').getByTestId('rr-robot');
const feedback = (page: Page) => page.getByTestId('rr-feedback');
const add = (page: Page, step: string) => page.locator(`.rr-add[data-step="${step}"]`);
const go = (page: Page) => page.locator('.rr-go');
const next = (page: Page) => page.locator('.rr-next');
const timesButton = (page: Page, n: number) => page.locator('.rr-times').nth(n - 1);

/** The grid as drawn, plus the limits of `level`. */
async function readScreen(page: Page, level: number): Promise<Screen> {
  const d = await board(page).evaluate((el) => ({
    ...(el as unknown as { dataset: Record<string, string> }).dataset,
  }));
  const size = Number(d.size);
  const xy = (cell: number) => [cell % size, Math.floor(cell / size)] as const;
  const [cell, dir] = d.start!.split(':').map(Number) as [number, number];
  const [x, y] = xy(cell);
  const rocks = d.rocks === '' ? [] : d.rocks!.split(',').map(Number);
  await expect(board(page).getByTestId('rr-rock')).toHaveCount(rocks.length);
  const { maxSteps, maxTimes } = LEVELS[level]!;
  return {
    size,
    x,
    y,
    dir,
    goal: xy(Number(d.goal)).join(','),
    rocks: new Set(rocks.map((c) => xy(c).join(','))),
    maxSteps,
    maxTimes,
  };
}

/** The same for a puzzle of the generator, to pick seeds with. */
function screenOf(p: Puzzle): Screen {
  const xy = (cell: number) => `${cell % p.size},${Math.floor(cell / p.size)}`;
  return {
    size: p.size,
    x: p.start.cell % p.size,
    y: Math.floor(p.start.cell / p.size),
    dir: p.start.dir,
    goal: xy(p.goal),
    rocks: new Set(p.rocks.map(xy)),
    maxSteps: p.maxSteps,
    maxTimes: p.maxTimes,
  };
}

type Press = (target: ReturnType<Page['locator']>) => Promise<void>;
const byClick: Press = (target) => target.click();

/** Replaces the list on screen by `plan`. */
async function buildPlan(page: Page, plan: Plan, press: Press = byClick) {
  if ((await page.locator('.rr-step').count()) > 0) await press(page.locator('.rr-clear'));
  for (const step of plan.steps) await press(add(page, step));
  if ((await page.locator('.rr-times').count()) > 0) await press(timesButton(page, plan.times));
  await expect(page.locator('.rr-step')).toHaveCount(plan.steps.length);
}

/** A fresh kid (admin API) with account language `language`, signed in on `page`. */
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

const RESULTS = '/api/apps/robot-route/results';

/** A perfect round as the client would send it. */
const perfect = (level: number, seed: number) => ({
  level,
  puzzles: makeRound(level, seededRng(seed)).map((p) => ({
    n: p.n,
    tries: [p.solution],
    ms: 5000,
  })),
});

async function levelUpTo(page: Page, target: number) {
  let level = 1;
  for (let i = 0; i < 10 && level < target; i++) {
    const res = await postJson(page.request, RESULTS, perfect(level, 3000 + i));
    expect(res.status()).toBe(200);
    level = ((await res.json()) as { progress: { level: number } }).progress.level;
  }
  expect(level).toBe(target);
}

async function progressOf(page: Page) {
  const res = await page.request.get('/api/apps/robot-route/progress');
  expect(res.status()).toBe(200);
  return ((await res.json()) as { progress: { xp: number; level: number; data: object } }).progress;
}

test.describe('robot route (ENH-0062)', () => {
  test.setTimeout(120_000);

  test('forged rounds: 400 VALIDATION, nothing stored', async ({ page }) => {
    await newKid(page, 'rrforge', 'en');
    const before = await progressOf(page);
    const good = perfect(1, 7);
    const [first, ...rest] = good.puzzles;
    const swap = (p: object) => ({ ...good, puzzles: [{ ...first, ...p }, ...rest] });
    const miss = { steps: 'L', times: 1 };
    const solution = first!.tries[0]!;
    const forged = [
      { ...good, score: 10, xp: 1000 },
      swap({ solved: true }),
      swap({ grid: makePuzzle(1, first!.n) }),
      swap({ tries: [{ ...solution, outcome: 'goal' }] }),
      { ...good, level: 6 },
      swap({ n: 200 }),
      { ...good, puzzles: [rest[0], ...rest] },
      { ...good, puzzles: rest },
      swap({ tries: [{ steps: '', times: 1 }] }),
      swap({ tries: [miss, miss, { steps: 'L'.repeat(9), times: 1 }] }),
      swap({ tries: [{ steps: `${solution.steps}X`, times: 1 }] }),
      swap({ tries: [{ ...solution, times: 2 }] }),
      swap({ tries: [{ steps: 'L', times: 1e9 }] }),
      swap({ tries: [solution, miss] }),
      swap({ tries: [] }),
      swap({ tries: [miss, miss, miss, solution] }),
      swap({ tries: [miss, miss] }),
    ];
    for (const body of forged) {
      const res = await postJson(page.request, RESULTS, body);
      expect(res.status(), JSON.stringify(body)).toBe(400);
      expect(await errorCode(res)).toBe('VALIDATION');
    }
    expect(await progressOf(page)).toEqual(before);
    // The same round, not forged, is fine.
    expect((await postJson(page.request, RESULTS, good)).status()).toBe(200);
  });

  test('a new kid: card with "New!", then a whole round with the keyboard only', async ({
    page,
    pageErrors,
  }) => {
    const t = TEXT.en;
    await newKid(page, 'rrkey', 'en');
    await page.goto('/');
    const card = page.getByRole('link', { name: t.card });
    await expect(card).toContainText('New!');
    await expect(card).toContainText(t.description);
    await expect(card.locator('img')).toHaveCount(1);
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/apps\/robot-route$/);
    await expect(page.getByText('Level 1', { exact: true })).toBeVisible();
    await expect(page.locator('.rr-times')).toHaveCount(0);

    /** Tabs (or Shift+Tabs) to `target`: every control has to be a Tab stop. */
    const tabTo: Press = async (target) => {
      const here = () =>
        target.evaluate(
          (el) =>
            (globalThis as unknown as { document: { activeElement: unknown } }).document
              .activeElement === el,
        );
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < 25; i++) {
          if (await here()) return;
          await page.keyboard.press(key);
        }
      }
      expect(await here(), `Tab reaches ${String(target)}`).toBe(true);
    };
    let enter = true;
    const byKey: Press = async (target) => {
      await tabTo(target);
      // Enter and Space both work.
      await page.keyboard.press(enter ? 'Enter' : 'Space');
      enter = !enter;
    };
    await add(page, 'F').focus();

    for (let i = 1; i <= 5; i++) {
      await expect(page.getByTestId('rr-progress')).toHaveText(t.puzzle(i));
      const s = await readScreen(page, 1);
      // A real think: puzzles solved in under 300 ms earn no XP.
      await page.waitForTimeout(350);
      await buildPlan(page, solvePlan(s), byKey);
      await byKey(go(page));
      if (i > 1) {
        // Skip has the focus while the robot runs.
        await expect(page.locator('.rr-skip')).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(feedback(page)).toContainText(t.goal);
      await expect(next(page)).toBeFocused();
      await page.keyboard.press('Enter');
    }
    const title = page.getByRole('heading', { level: 2, name: t.solved(5) });
    await expect(title).toBeFocused();
    await expect(page.getByTestId('rr-result-points')).toHaveText('10 of 10 route points');
    const all = Array.from({ length: 10 }, () => ({ right: true, ms: 5000 }));
    await expect(page.getByTestId('rr-xp')).toContainText(`+${scoreRound(all).xp} XP`);
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Back to the start page' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('link', { name: t.card })).not.toContainText('New!');
    expect(pageErrors).toEqual([]);
  });

  test('a round by tapping, on a level with repeat', async ({ page, pageErrors, hasTouch }) => {
    const t = TEXT.en;
    const press: Press = hasTouch ? (target) => target.tap() : byClick;
    await newKid(page, 'rrtap', 'en');
    await levelUpTo(page, 4);
    await page.goto('/apps/robot-route');
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByTestId('rr-progress')).toHaveText(t.puzzle(i));
      const plan = solvePlan(await readScreen(page, 4));
      expect(plan.times, 'the flag needs repeat').toBeGreaterThan(1);
      await buildPlan(page, plan, press);
      await expect(page.getByTestId('rr-times')).toHaveText(`Do the list ${plan.times} times`);
      await press(go(page));
      await press(page.locator('.rr-skip'));
      await expect(feedback(page)).toContainText(t.goal);
      await press(next(page));
    }
    await expect(page.getByRole('heading', { level: 2, name: t.solved(5) })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('a miss keeps the list to fix; the robot glides; back-to-menu asks', async ({
    page,
    pageErrors,
  }) => {
    const t = TEXT.en;
    await newKid(page, 'rrfix', 'en');
    await page.goto('/apps/robot-route');
    const s = await readScreen(page, 1);
    const right = solvePlan(s);
    // Everything but the last step: the list ends just before the flag.
    await buildPlan(page, { steps: right.steps.slice(0, -1), times: 1 });
    // A selected step under the mouse keeps its contrast too.
    await page.locator('.rr-step').first().click();
    await expectNoA11yViolations(page);
    await page.locator('.rr-step').first().click();
    const still = (await robot(page).getAttribute('transform'))!;
    await go(page).click();
    // On its way the robot is between two squares or two directions, not only on them.
    const glides = await robot(page).evaluate(async (el) => {
      const g = el as unknown as { getAttribute(n: string): string };
      const raf = (globalThis as unknown as { requestAnimationFrame(f: () => void): void })
        .requestAnimationFrame;
      const seen = new Set<string>();
      for (let i = 0; i < 70; i++) {
        await new Promise<void>((done) => raf(() => done()));
        seen.add(g.getAttribute('transform'));
      }
      return seen.size;
    });
    expect(glides).toBeGreaterThan(4);
    await expect(feedback(page)).toHaveText(t.end);
    await expect(feedback(page)).toBeFocused();
    await expect(page.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'help');
    await expect(page.getByTestId('rr-try')).toHaveText('Try 2 of 3');
    await expect(page.locator('.rr-step')).toHaveCount(right.steps.length - 1);

    await page.getByRole('button', { name: 'Back to menu', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Leave this round?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep playing' }).click();
    await expect(dialog).toBeHidden();

    // Only the missing step is added; the robot is back at the start.
    await add(page, right.steps.at(-1)!).click();
    await expect(robot(page)).toHaveAttribute('transform', still);
    await go(page).click();
    await expect(feedback(page)).toContainText(t.goal);
    await expect(page.getByTestId('rr-points')).toHaveText('+2 route points');
    await expect(page.getByTestId('game-mascot')).toHaveAttribute('data-mood', 'cheer');
    expect(pageErrors).toEqual([]);
  });

  test('three misses: one way that works (it does), then the next puzzle', async ({
    page,
    pageErrors,
  }) => {
    const t = TEXT.en;
    await newKid(page, 'rrmiss', 'en');
    await levelUpTo(page, 4);
    await page.goto('/apps/robot-route');
    const s = await readScreen(page, 4);
    await buildPlan(page, { steps: 'LL', times: 1 });
    for (let i = 1; i <= 3; i++) {
      await expect(page.getByTestId('rr-try')).toHaveText(`Try ${i} of 3`);
      await go(page).click();
      await page.locator('.rr-skip').click();
      await expect(feedback(page)).toHaveText(t.end);
      await expect(feedback(page)).toBeFocused();
    }
    const way = page.getByTestId('rr-way');
    await expect(way).toContainText(t.way);
    const steps = await way
      .locator('li')
      .evaluateAll((els) =>
        els.map((el) => (el as unknown as { dataset: { step: string } }).dataset.step).join(''),
      );
    const times = Number(await page.getByTestId('rr-way-times').getAttribute('data-times'));
    expect(walk(s, { steps, times }).outcome, `${steps} x ${times}`).toBe('goal');
    await expect(go(page)).toHaveCount(0);
    await expectNoA11yViolations(page);
    await page.keyboard.press('Tab');
    await expect(next(page)).toBeFocused();
    await expect(next(page)).toHaveText(t.gotIt);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('rr-progress')).toHaveText(t.puzzle(2));
    await expect(page.locator('.rr-step')).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test('reduced motion: the end and the numbered trail at once, nothing moves', async ({
    page,
    pageErrors,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await newKid(page, 'rrcalm', 'en');
    await page.goto('/apps/robot-route');
    const s = await readScreen(page, 1);
    await buildPlan(page, solvePlan(s));
    await go(page).click();
    await expect(page.locator('.rr-skip')).toHaveCount(0);
    await expect(feedback(page)).toContainText(TEXT.en.goal);
    const flag = await board(page).getAttribute('data-goal');
    await expect(robot(page)).toHaveAttribute('data-at', new RegExp(`^${flag}:`));
    expect(await board(page).getByTestId('rr-mark').count()).toBeGreaterThan(0);
    await expect(page.getByTestId('rr-sparkles')).toHaveCount(0);
    const moving = await page.getByTestId('robot-route').evaluate(
      (el) =>
        (el as unknown as { getAnimations(o: { subtree: boolean }): unknown[] }).getAnimations({
          subtree: true,
        }).length,
    );
    expect(moving).toBe(0);
    expect(pageErrors).toEqual([]);
  });
});

// ---- fixed-seed layout suite (retro sprint 04 + 06) ----

/** Seeds start here (a real date, so nothing in the app sees 1970). */
const SEED_BASE = Date.UTC(2026, 11, 28);

/** The misses to show on the second puzzle of a level; it ends with "One way that works". */
function missesFor(s: Screen, level: number): (Plan | null)[] {
  const plan = (outcome: 'rock' | 'edge', later: boolean) =>
    findPlan(s, (e) => e.outcome === outcome && e.lap > 1 === later, Math.min(s.maxSteps, 5));
  if (level === 1) return [plan('edge', false), plan('edge', false), plan('edge', false)];
  if (level <= 3) return [plan('rock', false), plan('edge', false), plan('rock', false)];
  return [plan('rock', false), plan('rock', true), plan('edge', true)];
}

/** The first seed from SEED_BASE whose second puzzle can show every miss of the level. */
function seedFor(level: number): number {
  for (let seed = SEED_BASE; seed < SEED_BASE + 500; seed++) {
    const second = makeRound(level, seededRng(seed))[1]!;
    if (missesFor(screenOf(second), level).every((m) => m !== null)) return seed;
  }
  throw new Error(`no seed for level ${level}`);
}

async function largeText(page: Page) {
  await page.evaluate(() => {
    (globalThis as unknown as BrowserDoc).document.documentElement.style.fontSize = '200%';
  });
}

/** Everything on screen: buttons fit, words whole, nothing sticks out or scrolls sideways. */
async function expectFits(page: Page, what: string, width: number) {
  await expectButtonsFit(page, what, '.rr button', width);
  // Not the lines for screen readers only: those are 1 px wide on purpose.
  await expectWholeWords(
    page,
    what,
    '.rr button, .rr p:not(.game-sr-only), .rr h2, .rr li, .rr-meta, .rr-program__head, .rr-go-row',
  );
  const right = await page
    .locator('.rr *')
    .evaluateAll((els) =>
      Math.max(
        0,
        ...els.map(
          (el) =>
            (
              el as unknown as { getBoundingClientRect(): { right: number } }
            ).getBoundingClientRect().right,
        ),
      ),
    );
  expect(right, `${what}: something sticks out`).toBeLessThanOrEqual(width);
}

/**
 * One pinned round with every text of the level: an empty, a full and a half-edited list, each
 * kind of miss, 2 points and 1 point, the row counter, "One way that works", Skip and the result.
 */
async function tourOfLevel(page: Page, lang: Lang, level: number, width: number, large: boolean) {
  const t = TEXT[lang];
  const seed = seedFor(level);
  let now = seed;
  const what = (s: string) => `${lang} ${width} L${level} ${s}`;
  const press = async () => {
    // The clock is pinned; a real think keeps the answers from being "too fast".
    now += 5000;
    await page.clock.setFixedTime(now);
    await go(page).click();
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(seed);
  await page.goto('/apps/robot-route');
  await expect(page.getByTestId('rr-progress')).toHaveText(t.puzzle(1));
  if (large) await largeText(page);
  await expectFits(page, what('empty'), width);

  // Puzzle 1: the longest list there is, then a selected step, then solved in the third try.
  const { maxSteps, maxTimes } = LEVELS[level]!;
  let s = await readScreen(page, level);
  await buildPlan(page, { steps: 'L'.repeat(maxSteps), times: maxTimes });
  await expectFits(page, what('full list'), width);
  await press();
  await expect(feedback(page)).toHaveText(t.end);
  await expectFits(page, what('end'), width);
  await page.locator('.rr-step').last().click();
  await expectFits(page, what('last step selected'), width);
  await page.locator('.rr-step').first().click();
  await page.locator('.rr-remove').click();
  await expectFits(page, what('new steps go first'), width);
  await press();
  await buildPlan(page, solvePlan(s));
  await press();
  await expect(feedback(page)).toContainText(t.goal);
  await expectFits(page, what('solved, 1 point'), width);
  await next(page).click();

  // Puzzle 2: every kind of bump, then one way that works.
  await expect(page.getByTestId('rr-progress')).toHaveText(t.puzzle(2));
  s = await readScreen(page, level);
  for (const miss of missesFor(s, level)) {
    const end = walk(s, miss!);
    await buildPlan(page, miss!);
    await press();
    await expect(feedback(page)).toContainText(`${t[end.outcome as 'rock' | 'edge']} ${end.step}`);
    if (miss!.times > 1) await expect(feedback(page)).toContainText(new RegExp(`${end.lap}\\D*$`));
    await expectFits(page, what(`${end.outcome}, time ${end.lap}`), width);
  }
  await expect(page.getByTestId('rr-way')).toContainText(t.way);
  await expect(next(page)).toHaveText(t.gotIt);
  await next(page).click();

  // Puzzles 3-5: solved at once, the first of them with a moving robot and Skip.
  for (let i = 3; i <= 5; i++) {
    await expect(page.getByTestId('rr-progress')).toHaveText(t.puzzle(i));
    await buildPlan(page, solvePlan(await readScreen(page, level)));
    if (i === 3) await page.emulateMedia({ reducedMotion: 'no-preference' });
    await press();
    if (i === 3) {
      await expect(page.locator('.rr-skip')).toBeVisible();
      await expectWholeWords(page, what('running'), '.rr-running');
      await page.locator('.rr-skip').click();
      await page.emulateMedia({ reducedMotion: 'reduce' });
    }
    await expect(feedback(page)).toContainText(t.goal);
    await expect(page.getByTestId('game-streak')).toHaveCount(i === 3 ? 0 : 1);
    await expectFits(page, what(`solved, puzzle ${i}`), width);
    await next(page).click();
  }
  await expect(page.getByRole('heading', { level: 2, name: t.solved(4) })).toBeVisible();
  await expectFits(page, what('result'), width);
}

test.describe('robot route at 320 px / 200% text: every level and result line', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  test.setTimeout(180_000);

  for (const lang of LANGS) {
    for (let level = 1; level <= 5; level++) {
      test(`${lang} level ${level}: fits, whole words, no sideways scroll`, async ({
        page,
        pageErrors,
      }, testInfo) => {
        test.skip(testInfo.project.name !== 'mobile-chromium', 'runs once, in mobile-chromium');
        await newKid(page, `rr320${lang}${level}`, lang);
        await levelUpTo(page, level);
        await tourOfLevel(page, lang, level, 320, true);
        expect(pageErrors).toEqual([]);
      });
    }
  }
});

for (const vp of [
  { width: 375, height: 667, project: 'mobile-chromium' },
  { width: 820, height: 1180, project: 'tablet-chromium' },
  { width: 1280, height: 800, project: 'desktop-chromium' },
]) {
  test.describe(`robot route at ${vp.width} px / 100% text`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.width < 1000 ? { hasTouch: true, isMobile: true } : {}),
    });
    test.setTimeout(180_000);

    for (const lang of LANGS) {
      test(`${lang}: the longest list (level 3) and repeat (level 5) fit; the grid is in view`, async ({
        page,
        pageErrors,
      }, testInfo) => {
        test.skip(testInfo.project.name !== vp.project, `runs once, in ${vp.project}`);
        await newKid(page, `rr${vp.width}${lang}`, lang);
        for (const level of [3, 5]) {
          await levelUpTo(page, level);
          await tourOfLevel(page, lang, level, vp.width, false);
        }
        // After Go the whole grid is on screen, also when the Go button was far below it.
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto('/apps/robot-route');
        await buildPlan(page, { steps: 'LL', times: 1 });
        await go(page).click();
        await expect(page.locator('.rr-skip')).toBeFocused();
        const box = (await board(page).boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(-1);
        expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
        expect(pageErrors).toEqual([]);
      });
    }
  });
}
