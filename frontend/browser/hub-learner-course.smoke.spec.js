import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { selectHubLanguage } from './hubProfileControls.js';
import { learnerCourse } from './learnerCourseFixture.js';

async function check(page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map(({id, nodes}) => ({id, targets: nodes.map(node => node.target)}))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
const menu = page => page.getByRole('navigation', {name: 'Learning navigation', exact: true});

test('My course shows one next step and the whole path in order', async ({page}, info) => {
  const state = await learnerCourse(page);
  await page.goto('/hub');
  await expect(page.getByRole('heading', {name: 'Trez Operator Foundation', level: 1})).toBeVisible();
  await expect(menu(page).getByRole('link')).toHaveText(['My course', 'Practice', 'Results']);
  await expect(page.getByText('4 of 15 steps done', {exact: true})).toBeVisible();
  await expect(page.locator('.hub-primary-button:visible')).toHaveCount(1);
  await expect(page.locator('[aria-current="step"]')).toContainText('Add CreditsYou are here');
  await expect(page.getByText('Opens after step 5', {exact: true})).toBeVisible();
  await expect(page.getByRole('link', {name: /Withdraw Credits/})).toHaveCount(0);
  // Finished steps stay folded; later parts name the checkpoint that opens them.
  await expect(page.getByRole('link', {name: /Operator Foundations/})).toBeHidden();
  await page.getByText('4 steps done', {exact: true}).click();
  await expect(page.getByRole('link', {name: /Operator Foundations/})).toBeVisible();
  await expect(page.getByText('Opens after Checkpoint 1', {exact: true}).first()).toBeVisible();
  await expect(page.getByText('Mixed-Operation Practice', {exact: true})).toBeHidden();
  await page.getByText('Operations', {exact: true}).click();
  await expect(page.getByText('Mixed-Operation Practice', {exact: true})).toBeVisible();
  await check(page);
  await page.screenshot({path: info.outputPath('my-course.png'), fullPage: true});
  expect(state.writes.filter(path => !path.endsWith('/learning-resume'))).toEqual([]);
});

test('one button takes a learner through a step to the next one', async ({page}, info) => {
  const state = await learnerCourse(page);
  await page.goto('/hub');
  await page.getByRole('link', {name: 'Continue', exact: true}).click();
  const button = page.getByRole('button', {name: 'Complete and continue', exact: true});
  await expect(page.getByText('Step 5 of 15', {exact: true})).toBeVisible();
  await expect(menu(page).getByRole('link', {name: 'My course'})).toHaveAttribute('aria-current', 'page');

  // An unconfirmed save keeps the learner here and offers a way to check it.
  state.failNext = true;
  await button.click();
  await expect(page.getByRole('alert').filter({hasText: 'Progress could not be confirmed.'})).toBeVisible();
  await expect(page).toHaveURL(/activity=read$/);
  await button.click();
  await expect(page).toHaveURL(/activity=check$/);
  await expect(page.getByRole('heading', {name: 'Check the request', exact: true})).toBeFocused();
  await expect(button).toBeDisabled();
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await button.click();
  await expect(page).toHaveURL(/activity=confirm$/);
  await page.getByRole('checkbox').check();
  await button.click();
  await expect(page.getByRole('heading', {name: 'Add Credits is done', exact: true})).toBeFocused();
  await expect(page.getByText('5 of 15 steps done. Your progress is saved.', {exact: true})).toBeVisible();
  await expect(button).toBeHidden();
  await check(page);
  await page.screenshot({path: info.outputPath('step-done.png'), fullPage: true});
  await page.getByRole('link', {name: 'Next: Withdraw Credits', exact: true}).click();
  await expect(page.getByText('Step 6 of 15', {exact: true})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Read: Withdraw Credits', exact: true})).toBeVisible();
  expect(state.writes.filter(path => path.endsWith('/complete'))).toHaveLength(4);
});

test('a checkpoint is the next step, opens its own page and appears in Results', async ({page}) => {
  await learnerCourse(page, {completed: 8, attempts: [{id: 'first', status: 'scored', result_status: 'unsuccessful', score: 80, attempt_in_set: 1}]});
  await page.goto('/hub');
  // One attempt is used: only the checkpoint page knows what is left, so the home page states the rule.
  await expect(page.getByText('You need 100% to pass. Each checkpoint has 3 attempts.', {exact: true})).toBeVisible();
  await expect(page.getByText(/You have 3 attempts/)).toHaveCount(0);
  await page.getByRole('link', {name: 'Go to checkpoint', exact: true}).click();
  await expect(page).toHaveURL(/#\/evaluations\?checkpoint=checkpoint-game-platforms$/);
  await expect(page.getByText('Attempts remaining: 2 of 3')).toBeVisible();
  // Sending a failed result gives up the remaining attempts, so another attempt is the main action.
  await expect(page.getByRole('button', {name: 'Start next attempt', exact: true})).toHaveClass('hub-primary-button');
  await expect(page.getByRole('button', {name: 'Send latest result', exact: true})).toHaveClass('hub-secondary-button');
  await menu(page).getByRole('link', {name: 'Results'}).click();
  const row = name => page.getByRole('row').filter({hasText: name});
  await expect(row('Checkpoint 1')).toContainText('Not yet submitted');
  await expect(row('Checkpoint 1')).toContainText('80%');
  await expect(row('Checkpoint 2')).toContainText('Opens after step 10');
  await expect(row('Checkpoint 2')).toContainText('Not taken');
});

for (const language of ['English', 'Español']) test(`every trainee screen fits phones and passes accessibility checks in ${language}`, async ({page}) => {
  await learnerCourse(page);
  await page.goto('/hub');
  await selectHubLanguage(page, language);
  for (const hash of ['/home', '/courses/operator/modules/m5?activity=read', '/courses/operator/modules/m5?activity=check', '/courses/operator/modules/m10', '/practice', '/results', '/evaluations?checkpoint=checkpoint-game-platforms']) {
    await page.goto(`/hub#${hash}`);
    await page.locator('[data-learner-view]:not([hidden]) h1').waitFor();
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({width, height: 844});
      await check(page);
    }
  }
});
