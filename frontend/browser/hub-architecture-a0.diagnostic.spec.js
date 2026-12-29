// Architecture diagnostics, not product acceptance. No production APIs used.
import { test, expect } from '@playwright/test';
import { installHistoryPrototype } from '../../outputs/ui-ux-a0-2026-11-11/history-prototype.mjs';

async function shell(page) {
  await page.route('**/a0-shell*', route => route.fulfill({contentType: 'text/html', body:
    '<!doctype html><title>A0 synthetic history experiment</title><textarea aria-label="Draft"></textarea><div style="height:3000px"></div>'}));
  await page.goto('/a0-shell#legacy');
}

test('A0 owned Back: Stay restores URL, draft, focus, scroll and history length', async ({page}) => {
  await shell(page);
  await page.evaluate(installHistoryPrototype);
  await page.evaluate(() => { window.a0.navigate('#directory'); window.a0.navigate('#coaching'); window.a0.state.dirty = true; });
  await page.getByLabel('Draft').fill('Synthetic private draft');
  await page.evaluate(() => scrollTo(0, 500));
  const length = await page.evaluate(() => history.length);
  page.on('dialog', dialog => dialog.dismiss());
  await page.evaluate(() => history.back());
  await expect.poll(() => page.url()).toContain('#coaching');
  await expect.poll(() => page.evaluate(() => window.a0.state.decisions)).toBe(1);
  await expect(page.getByLabel('Draft')).toHaveValue('Synthetic private draft');
  await expect(page.getByLabel('Draft')).toBeFocused();
  expect(await page.evaluate(() => ({length: history.length, y: scrollY, rendered: window.a0.state.rendered})))
    .toEqual({length, y: 500, rendered: page.url()});
});

test('A0 owned Forward: Stay then Discard reaches target once without new entries', async ({page}) => {
  await shell(page);
  await page.evaluate(installHistoryPrototype);
  await page.evaluate(() => { window.a0.navigate('#directory'); window.a0.navigate('#coaching'); history.back(); });
  await expect.poll(() => page.url()).toContain('#directory');
  await page.evaluate(() => { window.a0.state.dirty = true; });
  const length = await page.evaluate(() => history.length);
  page.once('dialog', dialog => dialog.dismiss());
  await page.evaluate(() => history.forward());
  await expect.poll(() => page.evaluate(() => window.a0.state.decisions)).toBe(1);
  await expect.poll(() => page.url()).toContain('#directory');
  page.once('dialog', dialog => dialog.accept());
  await page.evaluate(() => history.forward());
  await expect.poll(() => page.url()).toContain('#coaching');
  expect(await page.evaluate(() => ({length: history.length, dirty: window.a0.state.dirty, decisions: window.a0.state.decisions})))
    .toEqual({length, dirty: false, decisions: 2});
});

test('A0 rejection: pre-adapter same-document entry has no reversible delta', async ({page}, testInfo) => {
  await shell(page);
  // Existing application mixes pushState(null) and location.hash before a new
  // controller could take ownership. Repeated URLs cannot identify an entry.
  await page.evaluate(() => { history.pushState(null, '', '#directory'); history.pushState(null, '', '#coaching'); });
  await page.evaluate(installHistoryPrototype);
  await page.getByLabel('Draft').fill('Synthetic private draft');
  await page.evaluate(() => { window.a0.state.dirty = true; history.back(); });
  await expect.poll(() => page.evaluate(() => window.a0.state.unsupported)).toBe('unknown-history-delta');
  const observation = await page.evaluate(() => ({
    gate: 'REJECTED', reason: window.a0.state.unsupported,
    urlHash: location.hash, retainedViewHash: new URL(window.a0.state.rendered).hash,
    historyState: history.state, decisions: window.a0.state.decisions,
  }));
  expect(observation.urlHash).toBe('#directory');
  expect(observation.retainedViewHash).toBe('#coaching');
  expect(observation.historyState).toBeNull();
  await testInfo.attach('rejected-gate.json', {body: JSON.stringify(observation, null, 2), contentType: 'application/json'});
});
