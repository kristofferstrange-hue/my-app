import { test, expect } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';
import { LABELS, loginViaApi, requireCredentials } from './helpers/auth';
import { isProductionTarget } from './helpers/env';

/**
 * Automated accessibility checks (TASK-0003 AC5). Add one test per public page as pages land
 * (login, request account, landing, settings, admin, game).
 */

test.describe('accessibility', () => {
  test('login page has no serious or critical axe violations', async ({ gotoApp, page }) => {
    await gotoApp('/login');
    await expect(page.getByLabel(LABELS.username)).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('login page with validation errors has no serious or critical axe violations', async ({
    gotoApp,
    page,
  }) => {
    await gotoApp('/login');
    await page.getByRole('button', { name: LABELS.signIn }).click();
    await expect(page.getByLabel(LABELS.pin)).toHaveAttribute('aria-invalid', 'true');
    await expectNoA11yViolations(page);
  });

  test('signed-in welcome page has no serious or critical axe violations', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/');
    await expect(page.getByRole('button', { name: LABELS.signOut })).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('My rewards page has no serious or critical axe violations (ENH-0035)', async ({
    gotoApp,
    page,
  }) => {
    test.skip(isProductionTarget(), 'signs in (writes a session)');
    await loginViaApi(page, requireCredentials('learner'));
    await gotoApp('/rewards');
    await expect(page.getByTestId('rewards-next')).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
