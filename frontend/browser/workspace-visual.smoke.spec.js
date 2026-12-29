import { openHubProfile } from './hubProfileControls.js';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const accounts = [
  { id: 'admin', username: 'Aadmin', displayName: 'Andrea Silva', status: 'active', roles: ['ADMIN'] },
  { id: 'trainer', username: 'Ttorres', displayName: 'Tomás Torres', status: 'active', roles: ['TRAINER'] },
  { id: 'applicant', username: 'Lsalas', displayName: 'Lucía Fernanda Salas de la Cruz', status: 'deactivated', roles: ['POSTULANTE'] },
];

async function expectNoHorizontalScroll(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('account directory searches server results and separates the administrator profile', async ({ page }, testInfo) => {
  const queries = [];
  let profileReads = 0;
  await page.route('**/api/hub/context', route => route.fulfill({ json: { subject: { username: 'Aadmin', displayName: 'Andrea Silva', roles: ['ADMIN'] } } }));
  await page.route('**/api/hub/admin/accounts*', route => {
    const params = new URL(route.request().url()).searchParams;
    const search = params.get('search') || '';
    const status = params.get('status') || '';
    queries.push({ search, status });
    const matches = accounts.filter(account => (!status || account.status === status) && `${account.displayName} ${account.username}`.toLowerCase().includes(search.toLowerCase()));
    return route.fulfill({ json: { accounts: matches, page: { total: matches.length } } });
  });
  await page.route('**/api/hub/admin/profile', route => {
    profileReads += 1;
    return route.fulfill({ json: { firstName: 'Andrea', surname: 'Silva', username: 'Aadmin' } });
  });

  await page.goto('/hub#hub-people');
  const directory = page.getByRole('region', { name: 'User accounts' });
  await expect(directory.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Administrator configuration' })).toBeHidden();
  expect(profileReads).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('accounts-desktop.png') });
  await directory.getByRole('searchbox').fill('Lu');
  await directory.getByRole('searchbox').fill('Lucía');
  await expect(directory.getByText(accounts[2].displayName)).toBeVisible();
  await expect(directory.getByRole('row')).toHaveCount(2);
  expect(queries.at(-1)).toEqual({ search: 'Lucía', status: '' });
  expect(queries.some(query => query.search === 'Lu')).toBe(false);
  await directory.getByRole('combobox', { name: 'Account status' }).selectOption('active');
  await expect(directory.getByText('No accounts match your filters.')).toBeVisible();
  expect(queries.at(-1)).toEqual({ search: 'Lucía', status: 'active' });
  await directory.getByRole('searchbox').clear();
  await expect(directory.getByRole('row')).toHaveCount(3);
  await openHubProfile(page);await page.getByRole('link', { name: 'My account' }).click();
  await expect(page.getByRole('heading', { name: 'Administrator configuration' })).toBeVisible();
  await expect(page.getByLabel('Login username')).toHaveValue('Aadmin');
  expect(profileReads).toBe(1);

  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: 'Workspace menu' }).click();
  await page.getByRole('link', { name: 'Team & Roles' }).click();
  await expect(directory.getByRole('button', { name: 'Reset password for Ttorres' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await directory.getByRole('button', { name: 'Reset password for Ttorres' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reset password' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expectNoHorizontalScroll(page);
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('reset-mobile.png') });
});

test('trainer confirmation retries only sessions that failed to delete', async ({ page }, testInfo) => {
  let sessions = [
    { id: 'first', trainee_name: 'Sam Example', status: 'completed', started_at: '2026-08-20T12:00:00Z' },
    { id: 'second', trainee_name: 'Jamie Example', status: 'completed', started_at: '2026-08-21T12:00:00Z' },
  ];
  const deletes = [];
  let fail = true;
  await page.route('**/api/trainer/settings', route => route.fulfill({ json: {} }));
  await page.route('**/api/trainer/sessions', route => route.fulfill({ json: sessions }));
  await page.route('**/api/trainer/sessions/*', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    expect(route.request().method()).toBe('DELETE');
    deletes.push(id);
    if (id === 'second' && fail) return route.fulfill({ status: 503, json: {} });
    sessions = sessions.filter(session => session.id !== id);
    return route.fulfill({ json: {} });
  });
  await page.goto('/trainer');
  await expect(page.getByText('Sam Example', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Select visible' }).click();
  await page.getByRole('button', { name: 'Delete selected' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 2 sessions?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(deletes).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('trainer-confirmation.png') });
  await dialog.getByRole('button', { name: 'Delete Sessions' }).click();
  const retry = page.getByRole('dialog', { name: 'Delete 1 session?' });
  await expect(retry.getByRole('alert')).toContainText('1 session could not be deleted.');
  fail = false;
  await retry.getByRole('button', { name: 'Delete Session' }).click();
  await expect(page.getByText('No trainee sessions match the current filter.')).toBeVisible();
  expect(deletes.filter(id => id === 'first')).toHaveLength(1);
  expect(deletes.filter(id => id === 'second')).toHaveLength(2);
});
