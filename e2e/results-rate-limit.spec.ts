import { answerOf, makeRound, seededRng } from '../src/apps/math/logic/problems';
import { test, expect, type Page } from './fixtures';
import { errorCode, postJson } from './helpers/api';
import { loginViaApi, logout } from './helpers/auth';
import { isProductionTarget, uniqueUsername } from './helpers/env';
import { signInAsAdmin } from './helpers/seed';

/**
 * ENH-0024: one account can save at most 60 rounds a minute. A fresh kid sends 60 rounds through
 * the API (far faster than anyone can play), then plays a round in the UI: the server answers
 * `429 RATE_LIMITED` with `Retry-After`, and the game shows its usual "could not save" alert with
 * Try again. That Try again works after Retry-After is covered by the unit tests
 * (src/worker/routes/apps-rate-limit.test.ts); waiting a minute here is not worth it.
 *
 * Creates a kid and saves rounds, so it skips on production.
 */

test.skip(isProductionTarget(), 'creates a kid and saves rounds');

const LIMIT = 60;

/** A fresh learner, signed in on `page`. */
async function newKid(page: Page) {
  const kid = { username: uniqueUsername('rl'), pin: '2468' };
  await signInAsAdmin(page);
  const created = await postJson(page.request, '/api/admin/users', {
    ...kid,
    role: 'learner',
    language: 'en',
  });
  expect(created.status(), 'create kid').toBe(201);
  await logout(page);
  await loginViaApi(page, kid);
}

/** A valid level 1 Math round, all right, as the game would send it. */
function mathRound(seed: number) {
  return makeRound(1, seededRng(seed)).map((q) => ({
    a: q.a,
    op: q.op,
    b: q.b,
    blank: q.blank,
    chosen: answerOf(q),
    ms: 2000,
  }));
}

/** The number that goes in the blank of "a op b = c" (same as math.spec.ts). */
function solve(problem: string): number {
  const [a, op, b, , c] = problem.replace('−', '-').split(' ');
  const n = (s: string | undefined) => Number(s);
  if (c === '?') return op === '+' ? n(a) + n(b) : n(a) - n(b);
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

async function mathXp(page: Page): Promise<number | undefined> {
  const res = await page.request.get('/api/apps');
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { apps: { id: string; xp: number }[] };
  return body.apps.find((a) => a.id === 'math')?.xp;
}

test.describe('saving game results is rate limited (ENH-0024)', () => {
  test.describe.configure({ timeout: 90_000 });

  test('past 60 rounds a minute the game says it could not save, with Try again', async ({
    page,
    pageErrors,
  }) => {
    await newKid(page);
    const seed = Date.now();
    for (let i = 0; i < LIMIT; i++) {
      const res = await postJson(page.request, '/api/apps/math/results', {
        answers: mathRound(seed + i),
      });
      expect(res.status(), `round ${i + 1}`).toBe(200);
    }

    const xpAt60 = await mathXp(page);
    expect(xpAt60).toBeGreaterThan(0);

    // The API answer: 429 RATE_LIMITED with Retry-After (at most a minute).
    const refused = await postJson(page.request, '/api/apps/math/results', {
      answers: mathRound(seed + LIMIT),
    });
    expect(refused.status()).toBe(429);
    expect(await errorCode(refused)).toBe('RATE_LIMITED');
    const retryAfter = Number(refused.headers()['retry-after']);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);

    // In the game: a real round, then the usual save error with Try again.
    await page.goto('/apps/math');
    const options = page.getByRole('group', { name: 'Choose the answer' }).getByRole('button');
    for (let i = 0; i < 10; i++) {
      await expect(page.getByText(`Question ${i + 1} of 10`)).toBeVisible();
      const answer = solve((await page.getByTestId('m-problem').getAttribute('data-problem'))!);
      await options.filter({ hasText: new RegExp(`^${answer}$`) }).click();
      await page.getByRole('button', { name: i < 9 ? 'Next' : 'See my result' }).click();
    }
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('math').getByRole('button', { name: 'Try again' })).toBeVisible();

    // Nothing was stored for the refused rounds: XP is what the 60 saved rounds gave.
    expect(await mathXp(page)).toBe(xpAt60);
    expect(pageErrors).toEqual([]);
  });
});
