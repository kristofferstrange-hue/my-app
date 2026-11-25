import { test, expect } from './fixtures';

/**
 * Hello page of the walking skeleton (TASK-0002 AC1). Read-only, safe against any target.
 * Replace with the login page flow once ENH-0002 lands.
 */

test.describe('hello page', () => {
  test('shows the SkillQuest heading and a Hello message', async ({
    gotoApp,
    page,
    pageErrors,
  }) => {
    await gotoApp('/');

    await expect(page).toHaveTitle('SkillQuest');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('SkillQuest');
    await expect(page.getByRole('main')).toContainText('Hello');
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
  });
});
