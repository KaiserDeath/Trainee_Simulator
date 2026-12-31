import spanish from '../src/i18n/hub-es.json' with { type: 'json' };
import { expect, test } from '@playwright/test';

const session = {
  id: 'golden-dragon-browser-session',
  trainee_name: 'Golden Dragon Postulante',
  status: 'active'
};

const customerId = '4815162';

const changedAccount = {
  id: 'gd-changed-account',
  session_id: session.id,
  customer_id: 'gd-customer',
  game: 'Golden Dragon',
  game_username: 'M-123-456-789',
  password: `CHANGED:${customerId}`,
  balance: 300,
  customer: { first_name: 'Quin', last_name: 'Cooper' },
  created_at: '2026-10-29T10:00:00.000Z'
};

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket('**/socket.io/**', (webSocket) => webSocket.close());
  await page.addInitScript((savedSession) => {
    window.localStorage.setItem('casino_trainer_session', JSON.stringify(savedSession));
  }, session);
  await page.route(`**/api/sessions/${session.id}`, (route) => route.fulfill({
    json: session
  }));
  await page.route(`**/api/games/${session.id}/customers/**`, (route) => route.fulfill({
    json: []
  }));
});

// A changed password hides the Customer ID behind Reset; only Reset → OK
// puts the Customer ID back so the trainee can copy it into the Backend.
test('a changed Golden Dragon password shows the Customer ID only after Reset', async ({ page }) => {
  let account = { ...changedAccount };
  const resets = [];

  await page.route(`**/api/games/${session.id}/Golden-Dragon/accounts**`, (route) => route.fulfill({
    json: [account]
  }));
  await page.route(`**/api/games/accounts/${changedAccount.id}/reset-password`, async (route) => {
    const body = route.request().postDataJSON();
    resets.push(body);
    account = { ...account, password: body.newPassword };
    await route.fulfill({ json: account });
  });

  await page.goto(`/games/golden-dragon/${session.id}`);
  await page.getByRole('row', { name: /M-123-456-789/ }).getByRole('button', { name: 'Select' }).click();

  // Customer ID row only; Mobile Password shows Reset instead of the ID.
  await expect(page.getByText(customerId, { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByText('Reset password to Customer ID?')).toBeVisible();
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  await expect.poll(() => resets).toEqual([{ newPassword: customerId }]);
  await expect(page.getByText('Password reset successfully')).toBeVisible();
  // Mobile Password now shows the Customer ID too.
  await expect(page.getByText(customerId, { exact: true })).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toHaveCount(0);
});

test('switching simulator languages preserves the search criterion and entered ID', async ({ page }) => {
  await page.route(`**/api/games/${session.id}/Golden-Dragon/accounts**`, route => route.fulfill({
    json: [changedAccount]
  }));
  await page.goto(`/games/golden-dragon/${session.id}`);
  await page.getByLabel('Search field').selectOption('Mobile ID');
  await page.getByLabel('Search value').fill(changedAccount.game_username);

  await page.getByRole('button', { name: 'Español', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('option', { name: 'ID móvil', exact: true })).toHaveAttribute('value', 'Mobile ID');
  await expect(page.getByLabel('Campo de búsqueda')).toHaveValue('Mobile ID');
  await expect(page.getByLabel('Valor de búsqueda')).toHaveValue(changedAccount.game_username);

  const search = page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === changedAccount.game_username);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await search;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeVisible();
});

for (const width of [320, 390]) {
  for (const locale of ['en', 'es']) {
    test('Golden Dragon controls fit at ' + width + 'px in ' + locale, async ({ page }) => {
      await page.setViewportSize({ width, height: 680 });
      await page.route('**/api/games/' + session.id + '/Golden-Dragon/accounts**', route =>
        route.fulfill({ json: [{ ...changedAccount, game_wallet_balance: 500 }] }));
      const reportCode = 'GOLDEN-DRAGON-MOBILE-REPORT-123456';
      await page.route('**/api/games/' + session.id + '/customers/**', route => route.fulfill({
        json: [{ id: 'movement', game: 'Golden Dragon', type: 'GAME ADD CREDITS', amount: 25, created_at: changedAccount.created_at, operationCode: reportCode }],
      }));
      await page.goto('/games/golden-dragon/' + session.id);
      if (locale === 'es') await page.getByRole('button', { name: 'Español', exact: true }).click();
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const name = key => locale === 'es' ? spanish[key] : key;
      const button = (scope, key) => scope.getByRole('button', { name: name(key), exact: true });
      const main = page.locator('.golden-dragon main');
      const dialog = page.locator('.golden-dragon-dialog');
      const fits = async () => {
        const overflow = await page.evaluate(() => {
          const surfaces = [document.documentElement, ...document.querySelectorAll('.simulator-workspace-body, .golden-dragon-dialog')];
          const controls = [...document.querySelectorAll('.golden-dragon :is(button, input, select), .golden-dragon-dialog :is(button, input, select)')];
          return [
            ...surfaces.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.className),
            ...controls.filter(node => {
              const r = node.getBoundingClientRect();
              return r.width && (r.left < -1 || r.right > innerWidth + 1 || r.height < 44);
            }).map(node => node.getAttribute('aria-label') || node.textContent),
          ];
        });
        expect(overflow).toEqual([]);
      };
      await page.getByLabel(name('Search field')).selectOption('Mobile ID');
      await page.getByLabel(name('Search value')).fill(changedAccount.game_username);
      await button(main, 'Search').click();
      await button(main, 'Select').click();
      await fits();
      for (const key of ['New Customer', 'Purchase', 'Redeem', 'Game History', 'Reset']) {
        await button(main, key).click();
        await expect(dialog).toBeVisible();
        if (key === 'New Customer') await dialog.getByLabel(name('First Name'), { exact: true }).fill('Mobile Fixture');
        if (key === 'Purchase' || key === 'Redeem') await dialog.getByRole("button", { name: "$1", exact: true }).click();
        await fits();
        await button(dialog, 'Close').click();
      }
      await button(page.locator('.golden-dragon aside'), 'Drawer').click();
      await fits();
      await button(dialog, 'Close').click();
      await button(page.locator('.golden-dragon aside'), 'Transaction Report').click();
      await expect(main.getByRole('heading', { name: name('Transaction Summary') })).toBeVisible();
      await main.locator('input').first().fill(customerId);
      await button(main, 'Reports').click();
      await expect(main.getByText(reportCode, { exact: true })).toBeVisible();
      await fits();
    });
  }
}
