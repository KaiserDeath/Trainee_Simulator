import { expect, test } from '@playwright/test';

const session = {
  id: 'reconciliation-browser-session',
  trainee_name: 'Reconciliation Postulante',
  status: 'active',
  started_at: new Date().toISOString(),
  duration_minutes: 30
};

const customer = {
  username: 'DAREALSEEM',
  first_name: 'Quin',
  last_name: 'Cooper',
  email: 'quin.cooper7@mail.com',
  balance: 100
};

const reconciliation = {
  id: '0dyyft2n-0000-0000-0000-000000000001',
  session_id: session.id,
  type: 'ADD CREDITS',
  status: 'PENDING',
  amount: 50,
  created_at: new Date().toISOString(),
  customer,
  game_account: { game: 'Golden Dragon', game_username: 'M-959-957-628', balance: 3.5 },
  needs_reconciliation: true,
  reconciliation_note:
    'The bot could not verify the balance. Check the game transaction history for this movement before answering. ' +
    'Balance before: 3.50. Expected after: at least 53.50. Movement amount: 50.00.'
};

const plainMovement = {
  ...reconciliation,
  id: 'rsqm2c18-0000-0000-0000-000000000002',
  type: 'WITHDRAW CREDITS',
  amount: 15,
  needs_reconciliation: undefined,
  reconciliation_note: undefined
};

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket('**/socket.io/**', (webSocket) => webSocket.close());
  await page.addInitScript((savedSession) => {
    window.localStorage.setItem('casino_trainer_session', JSON.stringify(savedSession));
  }, session);
  await page.route(`**/api/sessions/${session.id}`, (route) => route.fulfill({
    json: session
  }));
  await page.route(`**/api/sessions/${session.id}/performance`, (route) => route.fulfill({
    json: { performance: { accuracy: 0, totalOperations: 2, completedOperations: 0, pendingOperations: 2, incorrectOperations: 0, averageProcessingTimeSeconds: 0 } }
  }));
});

test('approval keeps the dashboard visible, recovers an expired token, and refreshes accuracy', async ({ page }) => {
  let settled = false;
  let attempts = 0;
  await page.route(`**/api/operations/${session.id}`, route => route.fulfill({
    json: settled ? [] : [plainMovement]
  }));
  await page.route(`**/api/sessions/${session.id}/performance`, route => route.fulfill({ json: {
    performance: { accuracy: settled ? 100 : 0, totalOperations: 1, completedOperations: settled ? 1 : 0, pendingOperations: settled ? 0 : 1, incorrectOperations: 0, averageProcessingTimeSeconds: 0 }
  } }));
  await page.route('**/api/hub/auth/csrf', route => route.fulfill({ json: { csrfToken: 'fresh-csrf' } }));
  await page.route(`**/api/operations/${plainMovement.id}/process`, route => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 403, json: { error: { code: 'HUB_CSRF_REJECTED', message: 'Expired CSRF token.' } } });
    if (attempts === 2) {
      expect(route.request().headers()['x-trez-csrf']).toBe('fresh-csrf');
      return route.fulfill({ status: 403, json: { error: { code: 'HUB_ROLE_FORBIDDEN', message: 'The operation could not be accepted. Try again.' } } });
    }
    expect(route.request().postDataJSON().action).toBe('APPROVED');
    settled = true;
    return route.fulfill({ json: { isCorrect: true } });
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: '0%', exact: true })).toBeVisible();
  const card = page.getByTestId(`operation-${plainMovement.id}`);
  await card.getByRole('button', { name: 'Approve' }).click();
  const dialog = page.getByRole('dialog', { name: 'Accept Transaction' });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(element => getComputedStyle(element, '::backdrop').backgroundColor)).toMatch(/0\.45|45%/);
  await dialog.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('The operation could not be accepted. Try again.');
  await dialog.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '100%', exact: true })).toBeVisible();
  expect(attempts).toBe(3);
});

for (const answer of [
  { label: 'It did apply', action: 'APPROVED', reason: 'Found the matching load in the game history' },
  { label: 'It did not apply', action: 'CANCELLED', reason: 'No bot load in the game history' },
]) test(`pending reconciliation accepts ${answer.label} with a reason`, async ({ page }) => {
  let pending = [plainMovement, reconciliation];
  const processed = [];

  await page.route(`**/api/operations/${session.id}`, (route) => route.fulfill({
    json: pending
  }));
  await page.route('**/api/operations/*/process', async (route) => {
    const id = route.request().url().split('/operations/')[1].split('/')[0];
    processed.push({ id, body: route.request().postDataJSON() });
    pending = pending.filter(operation => operation.id !== id);
    await route.fulfill({ json: { message: 'Operation processed', isCorrect: true } });
  });

  await page.goto('/');

  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('button', { name: /New Movements\s*2/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pending\s*2$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Needs reconciliation\s*1$/ })).toBeVisible();

  const reconCard = page.getByTestId(`operation-${reconciliation.id}`);
  await expect(reconCard).toContainText('Pending reconciliation');
  await expect(reconCard).toContainText('Expected after: at least 53.50');
  await expect(reconCard.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  await expect(reconCard.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  await expect(
    page.getByTestId(`operation-${plainMovement.id}`).getByRole('button', { name: 'Approve' })
  ).toBeVisible();

  await reconCard.getByRole('button', { name: /Needs reconciliation/ }).click();

  const panel = page.getByTestId(`reconciliation-${reconciliation.id}`);
  await expect(panel).toContainText('GOLDEN_DRAGON - ADD_CREDITS');
  await expect(panel).toContainText('50.00');
  const applied = panel.getByRole('button', { name: /It did apply/ });
  const notApplied = panel.getByRole('button', { name: /It did not apply/ });
  await expect(applied).toBeDisabled();
  await expect(notApplied).toBeDisabled();

  await panel.getByPlaceholder(/Reason \(required\)/).fill(answer.reason);
  await panel.getByRole('button', { name: answer.label }).click();

  await expect(panel).toHaveCount(0);
  expect(processed).toEqual([{
    id: reconciliation.id,
    body: {
      action: answer.action,
      traineeName: session.trainee_name,
      requestData: {
        reconciliation: true,
        cancellationReason: answer.reason
      }
    }
  }]);
  await expect(page.getByRole('button', { name: /^Needs reconciliation\s*0$/ })).toBeVisible();
});
