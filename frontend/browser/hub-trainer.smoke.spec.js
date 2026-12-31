import {expect, test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {selectHubLanguage} from './hubProfileControls.js';
import {studioId, trainerHub} from './trainerFixture.js';

async function check(page) {
  const result = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map(({id, nodes}) => ({id, targets: nodes.map(node => node.target)}))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
const menu = page => page.getByRole('navigation', {name: 'Hub tools', exact: true});
const heading = (page, name) => page.getByRole('heading', {name, level: 1, exact: true});

test('Today lists what needs the trainer, most urgent first, and leads to each place', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub');
  await expect(heading(page, 'Today')).toBeVisible();
  await expect(menu(page).getByRole('link')).toHaveText(['Today', 'Learners', 'Courses', 'Evaluations', 'Simulator']);
  const needs = page.getByRole('region', {name: 'Needs you'});
  await expect(needs.getByRole('listitem').locator('strong')).toHaveText(['Jon Paz', 'Customer communication basics', 'Leo Cruz', '1 checkpoint is not published']);
  await expect(needs.getByText('No attempts left on Checkpoint 1 — Game Platforms. Best score 90%.')).toBeVisible();
  await expect(page.locator('.hub-primary-button:visible')).toHaveCount(1);
  await expect(page.getByRole('region', {name: 'Learning now'}).getByRole('row')).toHaveCount(4);
  await check(page);
  await needs.getByRole('link', {name: 'Assign course: Leo Cruz'}).click();
  await expect(heading(page, 'Assign training')).toBeFocused();
  await expect(page.getByRole('checkbox', {name: /Leo Cruz/})).toBeChecked();
  await page.goBack();
  await expect(heading(page, 'Today')).toBeVisible();
  await needs.getByRole('link', {name: 'Review checkpoints: 1 checkpoint is not published'}).click();
  await expect(page).toHaveURL(/#hub-evaluations$/);
  expect(state.writes).toEqual([]);
});

test('Today keeps the last information when an update fails and never claims all is well', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub');
  await expect(page.getByText('Leo Cruz')).toBeVisible();
  state.fail.add('/trainer/postulantes');
  await page.getByRole('button', {name: 'Update', exact: true}).click();
  await expect(page.getByRole('alert')).toContainText('Learners could not be loaded. You are seeing the last loaded information.');
  await expect(page.getByText('Leo Cruz')).toBeVisible();
  for (const name of ['/assessment/evaluations', '/studio/assignments']) state.fail.add(name);
  await page.reload();
  await expect(page.getByText('Nothing found in the information that loaded.')).toBeVisible();
  await expect(page.getByText('Nothing needs you right now.')).toHaveCount(0);
  state.fail.clear();
  state.people = state.people.filter(row => row.id === 'atorres');
  state.assignments = [];
  await page.route('**/api/hub/assessment/evaluations', route => route.fulfill({json: {evaluations: []}}));
  await page.reload();
  await expect(page.getByText('Nothing needs you right now.')).toBeVisible();
});

test('a trainer reviews a blocked checkpoint and gives three new attempts with a reason', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub');
  await page.getByRole('link', {name: 'Review attempts: Jon Paz'}).click();
  await expect(heading(page, 'Jon Paz')).toBeFocused();
  await expect(page.getByText('Trez Operator Foundation: 8 of 15 steps done. Now on Checkpoint 1 — Game Platforms.')).toBeVisible();
  await expect(page.getByRole('row', {name: /Attempt 3/})).toContainText('Approved before checking the game history');
  await check(page);
  await page.getByRole('button', {name: 'Give 3 new attempts'}).click();
  const reason = page.getByLabel('Reason', {exact: true});
  await expect(reason).toBeFocused();
  await expect(page.getByRole('button', {name: 'Give 3 new attempts'})).toBeDisabled();
  await reason.fill('Reviewed the missed steps together.');
  state.fail.add('/reopen');
  await page.getByRole('button', {name: 'Give 3 new attempts'}).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(reason).toHaveValue('Reviewed the missed steps together.');
  state.fail.clear();
  await page.getByRole('button', {name: 'Give 3 new attempts'}).click();
  await expect(page.getByText('Checkpoint 1 — Game Platforms is open again with 3 new attempts.')).toBeVisible();
  await expect(page.getByRole('heading', {name: /No attempts left/})).toHaveCount(0);
  expect(state.writes.at(-1)).toEqual({path: '/assessment/evaluations/cp1/postulantes/jpaz/reopen', body: {reason: 'Reviewed the missed steps together.'}});
  await page.getByRole('button', {name: 'Today', exact: true}).click();
  await expect(page.getByRole('region', {name: 'Needs you'}).getByText('Jon Paz')).toHaveCount(0);
});

test('one learner record holds results, progress, coaching, practice and account', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub#hub-management');
  await page.getByRole('link', {name: 'Jon Paz', exact: true}).click();
  const tabs = page.getByRole('navigation', {name: 'Learner record', exact: true});
  await expect(tabs.getByRole('link')).toHaveText(['Results', 'Progress', 'Coaching', 'Practice', 'Account']);
  await page.getByRole('link', {name: /See details of Checkpoint 1 — Game Platforms, attempt 3/}).click();
  await expect(page).toHaveURL(/evidence\?attempt=attempt-3$/);
  await page.getByRole('link', {name: 'Back to all results'}).click();
  await tabs.getByRole('link', {name: 'Progress'}).click();
  await expect(page.getByText('8 of 9 done')).toBeVisible();
  await page.getByText('Game Platforms', {exact: true}).click();
  await expect(page.getByRole('listitem').filter({hasText: 'Checkpoint 1 — Game Platforms'})).toContainText('Ready to start');
  await check(page);
  await tabs.getByRole('link', {name: 'Coaching'}).click();
  await page.getByLabel('Coaching note').fill('Practice the history check.');
  await tabs.getByRole('link', {name: 'Practice'}).click();
  await expect(page.getByRole('link', {name: /Review session/})).toBeVisible();
  await check(page);
  await tabs.getByRole('link', {name: 'Account'}).click();
  await expect(page.getByLabel('First name', {exact: true})).toHaveValue('Jon');
  await check(page);
  await tabs.getByRole('link', {name: 'Coaching'}).click();
  await expect(page.getByLabel('Coaching note')).toHaveValue('Practice the history check.');
  // Leaving the learner still protects the unsaved note.
  await menu(page).getByRole('link', {name: 'Courses'}).click();
  await page.getByRole('button', {name: 'Discard draft'}).click();
  await expect(heading(page, 'Courses')).toBeVisible();
  // Links saved from the earlier screens keep working.
  await page.goto('/hub#hub-detail/jpaz/overview');
  await expect(tabs.getByRole('link', {name: 'Results'})).toHaveAttribute('aria-current', 'page');
  await page.goto('/hub#hub-progress');
  await expect(heading(page, 'Learners')).toBeVisible();
  expect(state.writes).toEqual([]);
});

test('learner list searches, filters and adds a learner ready for a course', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub#hub-management');
  const names = page.locator('#hub-management tbody th');
  await expect(names).toHaveText(['Jon Paz', 'Leo Cruz', 'Ana Torres', 'Eva Ruiz', 'Luis Vega', 'Mia Soto']);
  await check(page);
  await page.getByRole('combobox', {name: 'Show'}).selectOption('help');
  await expect(names).toHaveText(['Jon Paz', 'Leo Cruz']);
  await page.getByRole('combobox', {name: 'Show'}).selectOption('deactivated');
  await expect(names).toHaveText(['Old Account']);
  await page.getByRole('combobox', {name: 'Show'}).selectOption('all');
  await page.getByRole('searchbox', {name: 'Search', exact: true}).fill('mia');
  await expect(names).toHaveText(['Mia Soto']);
  await page.getByRole('searchbox', {name: 'Search', exact: true}).fill('');
  await page.getByRole('button', {name: 'Add learner'}).click();
  await expect(page.getByLabel('First name', {exact: true})).toBeFocused();
  await page.getByLabel('First name', {exact: true}).fill('Nina');
  await page.getByLabel('First surname', {exact: true}).fill('Ramos');
  await check(page);
  await page.getByRole('button', {name: 'Create Participant'}).click();
  await expect(page.getByText(/Account created. Username: nnew/)).toBeVisible();
  await expect(names.filter({hasText: 'Nina Ramos'})).toBeVisible();
  await page.getByRole('link', {name: 'Assign course', exact: true}).click();
  await page.getByRole('radio', {name: /Trez Operator Foundation/}).check();
  await page.getByRole('button', {name: 'Assign to Nina Ramos'}).click();
  await expect(page.getByRole('heading', {name: 'Trez Operator Foundation was assigned to Nina Ramos.'})).toBeFocused();
  expect(state.writes.at(-1)).toEqual({path: '/trainer/postulantes/nnew/enrolments', body: {courseId: 'operator'}});
});

test('assigning to several people reports exactly who still needs it', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub');
  await page.getByRole('link', {name: 'Assign training', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Assign', exact: true})).toBeDisabled();
  await expect(page.getByText('Choose a course.', {exact: true})).toBeVisible();
  await page.getByRole('radio', {name: /Trez Operator Foundation/}).check();
  await page.getByRole('checkbox', {name: /Leo Cruz/}).check();
  // A selection survives a search that hides it.
  await page.getByRole('searchbox', {name: 'Find people'}).fill('mia');
  await expect(page.getByRole('checkbox')).toHaveCount(2);
  await page.getByRole('checkbox', {name: /Mia Soto/}).check();
  await check(page);
  state.fail.add('/postulantes/msoto/enrolments');
  await page.getByRole('button', {name: 'Assign to 2 selected'}).click();
  await expect(page.getByRole('heading', {name: 'Trez Operator Foundation was assigned to Leo Cruz.'})).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Not assigned: Mia Soto. The course could not be assigned. Try again.');
  state.fail.clear();
  await page.getByRole('button', {name: 'Try those again'}).click();
  await page.getByRole('button', {name: 'Assign to Mia Soto'}).click();
  await expect(page.getByRole('heading', {name: 'Trez Operator Foundation was assigned to Mia Soto.'})).toBeVisible();
});

test('a refused assignment explains why and offers a retry only when it can help', async ({page}) => {
  await trainerHub(page);
  const refuse = (id, status, code, message) => page.route(`**/api/hub/trainer/postulantes/${id}/enrolments`, route => route.fulfill({status, json: {error: {code, message}}}));
  await refuse('msoto', 409, 'HUB_COURSE_ENROLMENT_WITHDRAWN', 'This enrolment was withdrawn. Contact your training administrator.');
  await refuse('atorres', 404, 'HUB_OBJECT_NOT_FOUND', 'The requested Hub object was not found.');
  await page.goto('/hub#hub-assign?learner=msoto&course=operator');
  await page.getByRole('button', {name: 'Assign to Mia Soto'}).click();
  await expect(page.getByRole('alert')).toHaveText('This enrolment was withdrawn. Contact your training administrator.');
  await expect(page.getByRole('alert')).toBeFocused();
  await page.getByRole('checkbox', {name: /Ana Torres/}).check();
  await page.getByRole('checkbox', {name: /Leo Cruz/}).check();
  await page.getByRole('button', {name: 'Assign to 3 selected'}).click();
  await expect(page.getByRole('heading', {name: 'Trez Operator Foundation was assigned to Leo Cruz.'})).toBeVisible();
  await expect(page.getByText('Not assigned: Mia Soto. This enrolment was withdrawn. Contact your training administrator.')).toBeVisible();
  await expect(page.getByText('Not assigned: Ana Torres. The learner or course is unavailable for this assignment. Ask a training administrator to check your access.')).toBeVisible();
  await expect(page.getByRole('button', {name: 'Try those again'})).toHaveCount(0);
  await selectHubLanguage(page, 'Español');
  await expect(page.getByText('Se retiró esta inscripción. Comunícate con tu administrador de capacitación.')).toBeVisible();
  await check(page);
});

test('a trainer outside the Course Studio pilot still assigns operator courses', async ({page}) => {
  await trainerHub(page);
  await page.route('**/api/hub/studio/courses', route => route.fulfill({json: {enabled: false, courses: [], notifications: []}}));
  await page.route('**/api/hub/studio/assignments*', route => route.fulfill({json: {assignments: [], excluded: []}}));
  await page.goto('/hub#hub-curriculum');
  await expect(page.getByRole('rowheader', {name: 'Trez Operator Foundation'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'New course'})).toHaveCount(0);
  await page.goto('/hub#hub-assign?learner=lcruz&course=operator');
  await expect(page.getByRole('radio')).toHaveCount(1);
  await page.getByRole('button', {name: 'Assign to Leo Cruz'}).click();
  await expect(page.getByRole('heading', {name: 'Trez Operator Foundation was assigned to Leo Cruz.'})).toBeVisible();
});

test('a course made in the Hub goes to people and groups with a due date', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub#hub-curriculum');
  await expect(page.locator('#hub-curriculum tbody th')).toHaveText(['Trez Operator Foundation', 'Customer communication basics', 'Handling angry customers']);
  await expect(page.getByRole('link', {name: 'Assign Handling angry customers'})).toHaveCount(0);
  await check(page);
  await page.getByRole('button', {name: 'View lessons in Trez Operator Foundation'}).click();
  await expect(heading(page, 'Trez Operator Foundation')).toBeVisible();
  await page.getByRole('button', {name: 'Courses', exact: true}).click();
  await page.getByRole('link', {name: 'Assign Customer communication basics'}).click();
  await expect(page.getByRole('radio', {name: /Customer communication basics/})).toBeChecked();
  await page.getByRole('checkbox', {name: /January intake/}).check();
  await page.getByLabel('Due date (optional)').fill('2027-01-15');
  await expect(page.getByText('2 learners can receive it.')).toBeVisible();
  await check(page);
  await page.getByRole('button', {name: 'Assign to January intake'}).click();
  await expect(page.getByRole('heading', {name: 'Customer communication basics was assigned to 2 learners.'})).toBeVisible();
  expect(state.writes.at(-1)).toEqual({path: `/studio/courses/${studioId}`, body: {command: 'assign', audience: {mode: 'selected', learnerIds: [], cohortIds: ['january'], futureMembers: false, allLearners: false, dueOn: '2027-01-15'}}});
});

test('evaluations keep published rules locked and load reports only when asked', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub#hub-evaluations');
  await page.getByRole('button', {name: 'Settings for Checkpoint 1 — Game Platforms'}).click();
  await expect(page.getByText('30 minutes. Theory 50%, practical 50%.')).toBeVisible();
  await expect(page.getByLabel('Minutes', {exact: true})).toHaveCount(0);
  await page.getByRole('button', {name: 'Settings for Checkpoint 2 — Operations'}).click();
  await page.getByLabel('Minutes', {exact: true}).fill('45');
  await check(page);
  await page.getByRole('button', {name: 'Save draft settings'}).click();
  await expect.poll(() => state.writes.at(-1)?.body.durationMinutes).toBe(45);
  await page.getByRole('navigation', {name: 'Evaluations', exact: true}).getByRole('link', {name: 'Results'}).click();
  await expect(page.getByRole('row', {name: /Jon Paz/})).toContainText('No attempts left');
  expect(state.reads.some(path => path.startsWith('/assessment/report'))).toBe(false);
  await check(page);
  await page.getByText('Full report and export', {exact: true}).click();
  await expect.poll(() => state.reads.some(path => path.startsWith('/assessment/report'))).toBe(true);
  await expect(page.getByRole('button', {name: /CSV/})).toBeVisible();
  await check(page);
});

test('groups are created beside the people they contain', async ({page}) => {
  const state = await trainerHub(page);
  await page.goto('/hub#hub-management');
  await page.getByRole('navigation', {name: 'Learners', exact: true}).getByRole('link', {name: 'Groups'}).click();
  await expect(page.getByRole('row', {name: /January intake/})).toContainText('Date passed');
  await page.getByRole('button', {name: 'New group'}).click();
  await page.getByLabel('Group name').fill('Night shift');
  await page.getByRole('combobox', {name: 'Course'}).selectOption('operator');
  await expect(page.getByRole('button', {name: 'Save group'})).toBeDisabled();
  await page.getByRole('checkbox', {name: 'Leo Cruz'}).check();
  await check(page);
  await page.getByRole('button', {name: 'Save group'}).click();
  await expect(page.getByRole('row', {name: /Night shift/})).toBeVisible();
  const {idempotencyKey, ...body} = state.writes.at(-1).body;
  expect(idempotencyKey).toBeTruthy();
  expect(body).toEqual({title: 'Night shift', courseId: 'operator', dueOn: null, expectedRevision: 0, learnerIds: ['lcruz']});
});

for (const width of [320, 390]) test(`trainer pages fit a ${width}px phone in Spanish`, async ({page}) => {
  test.setTimeout(60_000);
  await trainerHub(page);
  await page.setViewportSize({width, height: 844});
  await page.goto('/hub');
  await selectHubLanguage(page, 'Español');
  const pages = [['hub-home', 'Hoy'], ['hub-management', 'Participantes'], ['hub-groups', 'Participantes'], ['hub-detail/jpaz/evaluations', 'Jon Paz'], ['hub-detail/jpaz/account', 'Jon Paz'],
    ['hub-curriculum', 'Cursos'], ['hub-assignments', 'Cursos'], ['hub-assign', 'Asignar capacitación'], ['hub-evaluations', 'Evaluaciones'], ['hub-reports', 'Evaluaciones'], ['hub-simulator', 'Simulador']];
  for (const [hash, name] of pages) {
    await page.evaluate(value => {window.location.hash = value;}, hash);
    await expect(heading(page, name)).toBeVisible();
    await expect(page.getByText('Cargando…', {exact: true})).toHaveCount(0);
    await check(page);
  }
  await expect(page.getByRole('navigation', {name: 'Herramientas del Hub', exact: true}).getByRole('link')).toHaveText(['Hoy', 'Participantes', 'Cursos', 'Evaluaciones', 'Simulador']);
});
