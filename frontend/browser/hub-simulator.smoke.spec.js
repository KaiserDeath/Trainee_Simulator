import AxeBuilder from '@axe-core/playwright';
import {test, expect} from '@playwright/test';
import {selectHubLanguage} from './hubProfileControls.js';

const learner = {id: 'learner-1', username: 'Alearner', displayName: 'Ada Learner', status: 'active', roles: ['POSTULANTE'], enrolments: []};
const account = {id: learner.id, displayName: learner.displayName};
const sessions = [
  {id: 'session-live', trainee_name: 'Ada Learner', status: 'active', started_at: '2026-12-20T15:00:00Z', learner: account},
  {id: 'session-done', trainee_name: 'Ada Learner', status: 'submitted', started_at: '2026-12-19T15:00:00Z', ended_at: '2026-12-19T15:30:00Z', learner: account},
  {id: 'session-old', trainee_name: 'Ada Learner', status: 'completed', started_at: '2026-08-19T15:00:00Z', ended_at: '2026-08-19T15:20:00Z', learner: null},
];
const stats = {overall: {count: 12, averageSeconds: 30, minSeconds: 5, maxSeconds: 60}, allOperations: [{type: 'ADD CREDITS', count: 12, averageSeconds: 30, minSeconds: 5, maxSeconds: 60}], perPerson: []};

async function fixture(page, {roles = ['TRAINER']} = {}) {
  const state = {settings: {sessionTimeoutMinutes: 30, minOpm: 2, maxOpm: 4}, saves: [], failSave: false, failSettings: false};
  await page.routeWebSocket('**/socket.io/**', socket => socket.close());
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const url = new URL(route.request().url()), path = url.pathname, method = route.request().method();
    const json = (body, status = 200) => route.fulfill({status, json: body});
    if (path.endsWith('/hub/context')) return json({subject: {id: 'actor', displayName: 'Staff Member', username: 'Smember', roles}});
    if (path.endsWith('/csrf')) return json({csrfToken: 'fixture'});
    if (path.endsWith('/learning-path')) return json({enrolments: []});
    if (path.endsWith('/postulantes/learner-1')) return json({postulante: learner});
    if (path.endsWith('/postulantes')) return json({postulantes: [learner], page: {total: 1, nextCursor: null}});
    if (path.endsWith('/notes')) return json({notes: [], nextCursor: null});
    if (path.endsWith('/evidence')) return json({attempts: []});
    if (path === '/api/trainer/settings') {
      if (method === 'GET') return state.failSettings ? json({}, 503) : json(state.settings);
      state.saves.push(route.request().postDataJSON());
      return state.failSave ? json({}, 500) : json({});
    }
    if (path === '/api/trainer/sessions') {
      const id = url.searchParams.get('learnerId');
      return json(id ? sessions.filter(row => row.learner?.id === id) : sessions);
    }
    if (path.endsWith('/operation-time-stats')) return json(stats);
    if (path.endsWith('/report')) return json({performance: {accuracy: 95, totalOperations: 1, completedOperations: 1}, operationBreakdown: {}, operations: [{id: 'op', type: 'ADD CREDITS', customerName: 'Fixture', game: 'Orion Stars', status: 'APPROVED', expected_result: 'APPROVED', sent_result: 'APPROVED'}]});
    if (path.endsWith('/audit-log')) return json([]);
    if (path === '/api/sessions/session-live') return json(sessions[0]);
    return json({});
  });
  return state;
}
async function check(page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map(({id, nodes}) => ({id, targets: nodes.map(node => node.target)}))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
const tools = page => page.getByRole('navigation', {name: 'Hub tools', exact: true});
const tabs = page => page.getByRole('navigation', {name: 'Simulator', exact: true});

test('trainer reviews sessions from Hub navigation and moves between session, learner and coaching', async ({page}, info) => {
  await fixture(page);
  await page.goto('/hub');
  await tools(page).getByRole('link', {name: 'Simulator', exact: true}).click();
  await expect(page).toHaveURL(/#hub-simulator$/);
  await expect(page.getByRole('heading', {name: 'Training Sessions'})).toBeVisible();
  await expect(page.getByRole('main')).toHaveCount(1);
  // The same entered name stays separate from the verified account.
  await expect(page.getByRole('button', {name: /Ada Learner/})).toHaveCount(2);
  await page.getByRole('button', {name: /Ada Learner.*Hub account/}).click();
  await check(page);
  await page.screenshot({path: info.outputPath('sessions.png'), fullPage: true});
  await page.getByRole('button', {name: 'Open', exact: true}).nth(1).click();
  await expect(page).toHaveURL(/#hub-simulator\/session\/session-done$/);
  await expect(page.getByRole('heading', {name: "Ada Learner's Session"})).toBeVisible();
  await expect(page.getByLabel('Session history for this learner').getByRole('option')).toHaveCount(2);
  await expect(page.getByRole('link', {name: 'Open private coaching in Training Hub'})).toHaveAttribute('href', '#hub-detail/learner-1/coaching');
  await check(page);
  await page.screenshot({path: info.outputPath('session.png'), fullPage: true});
  await page.reload();
  await expect(page.getByRole('heading', {name: "Ada Learner's Session"})).toBeVisible();
  await page.getByRole('link', {name: 'Open learner record', exact: true}).click();
  await page.getByRole('navigation', {name: 'Learner record'}).getByRole('link', {name: 'Practice', exact: true}).click();
  await expect(page.getByRole('link', {name: /Review session from/})).toHaveCount(2);
  await check(page);
  await page.screenshot({path: info.outputPath('learner.png'), fullPage: true});
  await page.goBack(); await page.goBack();
  await expect(page.getByRole('heading', {name: "Ada Learner's Session"})).toBeVisible();
  await page.setViewportSize({width: 320, height: 800});
  await check(page);
});

test('settings save only a valid, explicit change and keep it after a failure', async ({page}, info) => {
  const state = await fixture(page);
  await page.goto('/hub#hub-simulator-settings');
  const limit = page.getByLabel('Session limit'), min = page.getByLabel('Min operations/min'), save = page.getByRole('button', {name: 'Save settings'});
  await expect(limit).toHaveValue('30'); await expect(save).toBeDisabled();
  await expect(page.getByText('A 30-minute session targets about 60–120 operations.')).toBeVisible();
  await min.fill('6');
  await expect(page.getByText('The maximum must be equal to or higher than the minimum.')).toBeVisible();
  await expect(save).toBeDisabled(); await check(page);
  await min.fill('3'); await limit.fill('45');
  expect(state.saves).toEqual([]);
  await tabs(page).getByRole('link', {name: 'Statistics', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Operation performance'})).toBeVisible();
  await check(page);
  await page.screenshot({path: info.outputPath('statistics.png'), fullPage: true});
  await tabs(page).getByRole('link', {name: 'Settings', exact: true}).click();
  await expect(limit).toHaveValue('45');
  state.failSave = true; await save.click();
  await expect(page.getByText('Settings could not be saved. Your changes are still here; try again.')).toBeVisible();
  await expect(limit).toHaveValue('45');
  await page.screenshot({path: info.outputPath('settings.png'), fullPage: true});
  state.failSave = false; await save.click();
  await expect(page.getByText('Settings saved.')).toBeVisible(); await expect(save).toBeDisabled();
  expect(state.saves.at(-1)).toEqual({sessionTimeoutMinutes: 45, minOpm: 3, maxOpm: 4});
  await selectHubLanguage(page, 'Español');
  await expect(page.getByRole('heading', {name: 'Configuración del simulador'})).toBeVisible();
  await page.setViewportSize({width: 320, height: 800}); await check(page);
});

test('unavailable settings are never shown as editable defaults', async ({page}) => {
  const state = await fixture(page); state.failSettings = true;
  await page.goto('/hub#hub-simulator-settings');
  await expect(page.getByText('Simulator settings could not be loaded. Nothing has been changed.')).toBeVisible();
  await expect(page.getByLabel('Session limit')).toHaveCount(0);
  state.failSettings = false; await page.getByRole('button', {name: 'Retry', exact: true}).click();
  await expect(page.getByLabel('Session limit')).toHaveValue('30');
});

test('a simulator link opens the trainer workspace for multi-role staff and stays closed to other roles', async ({page}) => {
  await fixture(page, {roles: ['POSTULANTE', 'TRAINER']});
  await page.goto('/hub#hub-simulator');
  await expect(page.getByRole('heading', {name: 'Training Sessions'})).toBeVisible();
  await page.unrouteAll();
  await fixture(page, {roles: ['ADMIN']});
  await page.goto('/outside'); await page.goto('/hub#hub-simulator');
  await expect(page.getByRole('heading', {name: 'Courses', exact: true})).toBeVisible();
  await expect(tools(page).getByRole('link', {name: 'Simulator'})).toHaveCount(0);
});

test('learner practice explains the simulator, resumes a running session and returns to the Hub', async ({page}, info) => {
  await fixture(page, {roles: ['POSTULANTE']});
  await page.goto('/hub#/practice');
  await expect(page.getByText('Handle live requests for 30 minutes.')).toBeVisible();
  await expect(page.getByRole('link', {name: 'Open simulator', exact: true})).toBeVisible();
  await check(page);
  await page.screenshot({path: info.outputPath('practice.png'), fullPage: true});
  await page.getByRole('link', {name: 'Open simulator', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Simulador DOS'})).toBeVisible();
  await check(page);
  await page.screenshot({path: info.outputPath('start.png'), fullPage: true});
  await page.getByRole('link', {name: 'Back to Training Hub'}).click();
  await expect(page.getByRole('heading', {name: 'Practice', exact: true})).toBeVisible();
  await page.evaluate(session => localStorage.setItem('casino_trainer_session', JSON.stringify(session)), sessions[0]);
  await page.reload();
  await expect(page.getByRole('link', {name: 'Resume session', exact: true})).toBeVisible();
});
