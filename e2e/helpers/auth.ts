import { expect, test, type Page } from '@playwright/test';
import { postJson } from './api';
import { credentials, type TestCredentials } from './env';

/**
 * Login helpers for the auth API and login page (ENH-0002). Selectors use roles and labels
 * (en + nb), never CSS classes. On local targets the seed accounts are used by default
 * (see `credentials()` in ./env.ts).
 */

/** Accessible names on the login form, in both supported languages. */
export const LABELS = {
  username: /^(username|brukernavn)$/i,
  pin: /^(pin|pin-kode|pinkode)$/i,
  signIn: /^(sign in|logg inn)$/i,
  signOut: /^(sign out|logg ut)$/i,
};

/**
 * Fast login through the API. The session cookie lands in the page's browser context,
 * because `page.request` shares the context's cookie jar. Use this in every spec that
 * is not testing the login UI itself.
 */
export async function loginViaApi(page: Page, creds: TestCredentials): Promise<void> {
  const response = await postJson(page.request, '/api/auth/login', {
    username: creds.username,
    pin: creds.pin,
  });
  expect(response.status(), `login as ${creds.username} failed`).toBe(200);
}

/** Login by filling in the real form. Use only in specs that test the login flow. */
export async function loginViaUi(page: Page, creds: TestCredentials): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(LABELS.username).fill(creds.username);
  await page.getByLabel(LABELS.pin).fill(creds.pin);
  await page.getByRole('button', { name: LABELS.signIn }).click();
}

/** Logs out through the API and clears cookies in the context. */
export async function logout(page: Page): Promise<void> {
  await postJson(page.request, '/api/auth/logout', {});
  await page.context().clearCookies();
}

/**
 * Returns the configured credentials for a role, or skips the current test with a clear
 * reason if they are not configured for this target.
 */
export function requireCredentials(role: 'admin' | 'learner'): TestCredentials {
  const creds = credentials(role);
  test.skip(
    !creds,
    `No ${role} test credentials: set E2E_${role.toUpperCase()}_USERNAME and _PIN (see docs/testing.md)`,
  );
  // test.skip throws when the condition is true, so creds is defined here.
  return creds as TestCredentials;
}

/** Signs in as the seeded/test admin through the API. */
export async function loginAsAdmin(page: Page): Promise<void> {
  await loginViaApi(page, requireCredentials('admin'));
}

/** Signs in as the seeded/test learner through the API. */
export async function loginAsLearner(page: Page): Promise<void> {
  await loginViaApi(page, requireCredentials('learner'));
}
