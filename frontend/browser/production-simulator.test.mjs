import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

// The signed-in simulator entry exists only in builds that require identities,
// so it is exercised against the built app with a mocked API.
async function open(roles, run) {
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const asset = path.startsWith('/assets/');
    try {
      const body = await readFile(new URL(asset ? `../dist${path}` : '../dist/index.html', import.meta.url));
      res.setHeader('Content-Type', !asset ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'text/javascript');
      res.end(body);
    } catch {res.statusCode = 404; res.end();}
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const posts = [];
    const session = {id: 'session-live', trainee_name: 'Ada Learner', status: 'active', started_at: new Date().toISOString(), duration_minutes: 30};
    await page.routeWebSocket('**/socket.io/**', socket => socket.close());
    await page.route(url => url.pathname.startsWith('/api/'), route => {
      const path = new URL(route.request().url()).pathname, json = body => route.fulfill({json: body});
      if (route.request().method() === 'POST') posts.push({path, body: route.request().postDataJSON()});
      if (path.endsWith('/hub/context')) return json({subject: {id: 'actor', displayName: 'Ada Learner', username: 'Alearner', roles}});
      if (path.endsWith('/csrf')) return json({csrfToken: 'fixture'});
      if (path.endsWith('/settings')) return json({sessionTimeoutMinutes: 30, minOpm: 2, maxOpm: 4});
      if (path.endsWith('/sessions/start')) return json({session});
      if (path.endsWith('/submit')) return json({session});
      if (path.endsWith('/performance')) return json({performance: {accuracy: 90, completedOperations: 3, pendingOperations: 0}});
      if (path === '/api/sessions/session-live') return json({...session, status: posts.some(row => row.path.endsWith('/stop')) ? 'completed' : 'active'});
      if (path.endsWith('/trainer/sessions') || path.startsWith('/api/operations')) return json([]);
      if (path.endsWith('/postulantes')) return json({postulantes: [], page: {total: 0}});
      if (path.endsWith('/learning-path')) return json({enrolments: []});
      return json({});
    });
    await run(page, `http://127.0.0.1:${server.address().port}`, posts);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

test('an old /trainer bookmark opens the simulator tools inside the Hub', () => open(['TRAINER'], async (page, origin) => {
  await page.goto(`${origin}/trainer`);
  await page.getByRole('heading', {name: 'Training Sessions', exact: true}).waitFor();
  await page.getByRole('navigation', {name: 'Hub tools', exact: true}).waitFor();
  assert.equal(page.url(), `${origin}/hub#hub-simulator`);
  await page.goto(`${origin}/simulator`);
  await page.getByRole('link', {name: 'Open Training Hub', exact: true}).click();
  await page.getByRole('heading', {name: 'Training Sessions', exact: true}).waitFor();
}));

test('a signed-in learner starts without retyping a name, submits and returns to practice', () => open(['POSTULANTE'], async (page, origin, posts) => {
  await page.goto(`${origin}/simulator`);
  await page.getByText('Ada Learner', {exact: true}).waitFor();
  assert.equal(await page.getByLabel('First Name').count(), 0);
  if (process.env.SIMULATOR_SCREENSHOT) await page.screenshot({path: process.env.SIMULATOR_SCREENSHOT});
  await page.getByRole('button', {name: '▶ Start Simulation'}).click();
  await page.getByText('Your session timer keeps running if you leave.').waitFor();
  assert.equal(posts.find(row => row.path.endsWith('/start')).body.traineeName, 'Ada Learner');
  await page.getByRole('button', {name: /End Simulation/}).click();
  await page.getByRole('button', {name: 'Yes, End Session'}).click();
  await page.getByRole('button', {name: 'Submit for evaluation'}).click();
  await page.getByText('Session submitted. Your trainer can now review it.').waitFor();
  await page.getByRole('link', {name: 'Back to Training Hub'}).click();
  await page.getByRole('heading', {name: 'Practice', exact: true}).waitFor();
  assert.equal(page.url(), `${origin}/hub#/practice`);
}));
