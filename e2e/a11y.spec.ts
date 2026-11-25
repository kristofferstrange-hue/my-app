import { test } from './fixtures';
import { expectNoA11yViolations } from './helpers/a11y';

/**
 * Automated accessibility checks (TASK-0003 AC5). Add one test per public page as pages land
 * (login, request account, landing, settings, admin, game).
 */

test.describe('accessibility', () => {
  test('home page has no serious or critical axe violations', async ({ gotoApp, page }) => {
    await gotoApp('/');
    await expectNoA11yViolations(page);
  });
});
