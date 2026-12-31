import { expect, test } from '@playwright/test';

const session = {
  id: 'layout-session', trainee_name: 'Lucía Fernanda Salas de la Cruz', status: 'active',
  started_at: new Date().toISOString(), duration_minutes: 30,
};
const movement = {
  id: 'rsqm2c18-0000-0000-0000-000000000001', session_id: session.id, type: 'WITHDRAW CREDITS', status: 'PENDING', amount: 15,
  created_at: session.started_at,
  customer: { username: 'DAREALSEEM', first_name: 'Quin', last_name: 'Cooper', email: 'quin.cooper7@mail.com', balance: 100 },
  game_account: { game: 'Golden Dragon', game_username: 'M-959-957-628', balance: 3.5 },
};
const reconciliation = {
  ...movement, id: '0dyyft2n-0000-0000-0000-000000000002', type: 'ADD CREDITS', amount: 50, needs_reconciliation: true,
  reconciliation_note: 'The bot could not verify the balance. Check the game transaction history for this movement before answering.',
};
const request = { ...movement, id: 'layout-request', type: 'RESET PASSWORD' };
const customer = { ...movement.customer, id: 'layout-customer', game_accounts: [{ id: 'account', ...movement.game_account }] };

async function openSimulator(page, { status = 'active' } = {}) {
  const current = { ...session, status, ended_at: status === 'active' ? null : new Date().toISOString() };
  await page.routeWebSocket('**/socket.io/**', socket => socket.close());
  await page.addInitScript(saved => localStorage.setItem('casino_trainer_session', JSON.stringify(saved)), session);
  await page.route(`**/api/sessions/${session.id}`, route => route.fulfill({ json: current }));
  await page.route(`**/api/sessions/${session.id}/performance`, route => route.fulfill({
    json: { performance: { accuracy: 100, totalOperations: 128, completedOperations: 125, pendingOperations: 3, incorrectOperations: 0, averageProcessingTimeSeconds: 132 } },
  }));
  await page.route(`**/api/operations/${session.id}`, route => route.fulfill({ json: [movement, reconciliation, request] }));
  await page.route(/\/api\/customers\//, route => route.fulfill({ json: route.request().url().includes('/history') ? [{ ...movement, status: 'APPROVED' }] : [customer] }));
  await page.goto('/');
}

/** Text and controls cut off by the screen or their own box. Tables may scroll sideways from 768px up. */
const cutOff = page => page.evaluate(() => {
  const scrolls = element => innerWidth >= 768 && element.closest('.overflow-x-auto');
  const visible = element => {
    const box = element.getBoundingClientRect();
    return box.width > 1 && box.height > 1 && getComputedStyle(element).visibility !== 'hidden';
  };
  return [...document.querySelectorAll('#root :is(button,a,input,select,h1,h2,h3,p,span,strong,b,small)')]
    .filter(element => visible(element) && !scrolls(element))
    .filter(element => {
      const box = element.getBoundingClientRect();
      const inline = getComputedStyle(element).display === 'inline';
      const truncated = getComputedStyle(element).textOverflow === 'ellipsis';
      return box.left < -1 || box.right > innerWidth + 1 || (!inline && !truncated && element.scrollWidth > element.clientWidth + 1);
    })
    .map(element => `${element.tagName} "${(element.textContent || element.placeholder || '').trim().slice(0, 40)}"`);
});

/** Pictures that failed to load, and fonts with no generic fallback (those drop to the browser's serif). */
const brokenLook = page => page.evaluate(() => {
  const shown = element => element.getClientRects().length > 0;
  const hasFallback = element => /(^|[\s,-])(serif|monospace|system-ui)$/.test(getComputedStyle(element).fontFamily);
  return [
    ...[...document.images].filter(image => shown(image) && image.complete && !image.naturalWidth).map(image => `image ${image.getAttribute('src')}`),
    ...[...document.querySelectorAll('main :is(div,p,span,strong,button)')]
      .filter(element => shown(element) && !hasFallback(element))
      .map(element => `font ${getComputedStyle(element).fontFamily}: "${element.textContent.trim().slice(0, 40)}"`),
  ];
});

for (const language of ['English', 'Español']) for (const width of [320, 390, 768, 1024, 1280]) {
  test(`the simulator fits a ${width}px screen in ${language}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await openSimulator(page);
    await page.getByRole('button', { name: language, exact: true }).click();
    const card = page.getByTestId(`operation-${movement.id}`);
    await expect(card).toBeVisible();
    await expect(page.getByText('125', { exact: true }).filter({ visible: true })).toHaveCount(1);
    const views = page.locator('aside nav').getByRole('button').filter({ visible: true });
    // Large screens list the Operations toggle first; small ones start at New Movements.
    const first = width >= 1024 ? 1 : 0;
    await expect(views).toHaveCount(first + 5);
    const menuHeight = await page.locator('aside nav').evaluate(element => element.offsetHeight);
    const check = async name => {
      // On small screens the menu sits above the work, so switching views must not move it.
      if (width < 1024) expect.soft(await page.locator('aside nav').evaluate(element => element.offsetHeight), `${name} menu`).toBe(menuHeight);
      await page.screenshot({ path: info.outputPath(`${name}-${width}.png`), fullPage: true });
      expect.soft(await cutOff(page), name).toEqual([]);
      expect.soft(await brokenLook(page), `${name} look`).toEqual([]);
    };
    await check('movements');
    await page.locator('main button').nth(1).click();
    await expect(page.getByTestId(`reconciliation-${reconciliation.id}`)).toBeVisible();
    await check('reconciliation');
    await views.nth(first + 1).click();
    await expect(page.getByTestId(`operation-${request.id}`)).toBeVisible();
    await check('requests');
    await page.getByTestId(`operation-${request.id}`).getByRole('button').click();
    await expect(page.getByRole('heading', { level: 2 }).last()).toBeVisible();
    await check('request-form');
    await page.locator('.fixed button').first().click();
    await views.nth(first + 2).click();
    const row = page.locator('tbody tr');
    await expect(row).toContainText('DAREALSEEM');
    if (width < 768) for (const button of await row.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 });
    await check('customers');
    await row.getByRole('button').first().click();
    await expect(row).toContainText('RSQM2C18');
    await check('history');
    await views.nth(first + 3).click();
    await expect(page.getByTestId('vblink-launcher-btn')).toBeVisible();
    await check('games');
    await views.nth(first + 4).click();
    await expect(page.getByText('125', { exact: true }).filter({ visible: true })).toHaveCount(1);
    await check('reports');
  });
}

test('on a phone the operation is reachable at once and the timer stays in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSimulator(page);
  const card = page.getByTestId(`operation-${movement.id}`);
  await expect(card.getByRole('button', { name: 'Approve' })).toBeInViewport({ ratio: 1 });
  for (const button of await card.getByRole('button').all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.getByText('Avg Process Time').scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: /End Simulation/ })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/^(30:00|29:\d\d)$/)).toBeInViewport({ ratio: 1 });
});

test('at 1280px every metric has room beside the queue', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSimulator(page);
  const queue = await page.getByTestId(`operation-${movement.id}`).boundingBox();
  const title = page.getByRole('heading', { name: 'Performance', exact: true });
  const panel = await title.locator('xpath=ancestor::div[contains(@class,"border")][1]').boundingBox();
  expect(panel.x).toBeGreaterThan(queue.x + queue.width);
  expect(panel.width).toBeGreaterThanOrEqual(200);
  await expect(page.getByText('132s', { exact: true })).toBeInViewport({ ratio: 1 });
});

for (const size of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`a finished session can be submitted on a ${size.width}x${size.height} phone`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await openSimulator(page, { status: 'completed' });
    const heading = page.getByRole('heading', { name: 'Great work! You finished the module.' });
    await expect(heading).toBeVisible();
    await page.screenshot({ path: info.outputPath('finished.png') });
    for (const target of [heading, page.getByRole('button', { name: 'Submit for evaluation' }), page.getByRole('button', { name: 'Retry Session' })]) {
      await target.scrollIntoViewIfNeeded();
      await expect(target).toBeInViewport({ ratio: 1 });
    }
    expect(await cutOff(page)).toEqual([]);
  });
}
