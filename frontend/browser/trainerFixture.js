/** Six learners in the states a trainer meets, with the shapes the server returns. */
const course = {id: 'operator', title: 'Trez Operator Foundation', provisional: true};
const studioId = '11111111-1111-4111-8111-111111111111';
const checkpoints = [
  ['cp1', 'Checkpoint 1 — Game Platforms', 'published'], ['cp2', 'Checkpoint 2 — Operations', 'draft'],
  ['cp3', 'Checkpoint 3 — Movements and Customer Experience', 'published'], ['cp4', 'Final Full-Shift Assessment', 'published'],
];
const person = (id, displayName, completed) => {
  const [firstName, surname] = displayName.split(' ');
  return {id, displayName, firstName, surname, username: id, status: 'active', roles: ['POSTULANTE'], canResetPassword: true,
    enrolments: completed === null ? [] : [{id: `enrolment-${id}`, status: completed === 15 ? 'completed' : 'in_progress', course, totalActivities: 15, completedActivities: completed}]};
};
const attempt = (number, score, failure, sent = false) => ({
  id: `attempt-${number}`, attempt_set_id: 'set-jon', evaluation_id: 'cp1', identity_id: 'jpaz', attempt_in_set: number, attempt_number: number,
  status: sent ? 'submitted' : 'scored', result_status: score === 100 ? 'successful' : 'unsuccessful', score, started_at: `2026-12-2${5 + number}T15:00:00Z`, failure,
});

export async function trainerHub(page, {roles = ['TRAINER']} = {}) {
  const state = {
    writes: [], reads: [], fail: new Set(), set: 'closed',
    people: [person('jpaz', 'Jon Paz', 8), person('lcruz', 'Leo Cruz', null), person('msoto', 'Mia Soto', 3), person('atorres', 'Ana Torres', 5), person('lvega', 'Luis Vega', 6), person('eruiz', 'Eva Ruiz', 15)],
    groups: [{id: 'january', title: 'January intake', courseId: 'operator', courseTitle: course.title, dueOn: '2026-01-30', revision: 1, members: [{id: 'atorres', displayName: 'Ana Torres'}]}],
    studio: [{id: studioId, title: 'Customer communication basics', liveNumber: 1, draftStatus: null, moduleCount: 3, minutes: 15, enrolled: 3},
      {id: '22222222-2222-4222-8222-222222222222', title: 'Handling angry customers', liveNumber: null, draftStatus: 'draft', moduleCount: 2, minutes: null, enrolled: 0}],
    assignments: [{id: 'row-1', courseId: studioId, courseTitle: 'Customer communication basics', learnerName: 'Mia Soto', version: 1, status: 'overdue', dueOn: '2026-12-20'}],
  };
  const attempts = [attempt(1, 72, 'Wrong player selected'), attempt(2, 85, 'Wrong amount in Withdraw Credits'), attempt(3, 90, 'Approved before checking the game history')];
  const policies = () => ({
    evaluations: checkpoints.map(([id, title, publication_status], index) => ({id, title, publication_status, position: index + 1, is_provisional: false, revision: 1, duration_minutes: 30, theory_weight: 50, practical_weight: 50, history_review_days: 7, history_record_limit: null, game_family_selection_mode: 'all_verified', selected_game_family_keys: []})),
    gameFamilies: [{stable_key: 'orion', display_name: 'Orion Stars', adapter_status: 'verified'}],
    attemptSets: [{id: 'set-jon', evaluation_id: 'cp1', identity_id: 'jpaz', set_number: 1, status: state.set, max_attempts: 3, postulante: {display_name: 'Jon Paz', username: 'jpaz'}},
      ...(state.set === 'closed' ? [] : [{id: 'set-new', evaluation_id: 'cp1', identity_id: 'jpaz', set_number: 2, status: 'open', max_attempts: 3, postulante: {display_name: 'Jon Paz'}}])],
    attempts, reopenEvents: [],
    itemResults: attempts.map(row => ({id: `item-${row.id}`, attempt_id: row.id, item_code: 'history', section: 'practical', is_correct: false, failure_points: [row.failure]})),
  });
  const modules = person => Array.from({length: 15}, (_, index) => {
    const position = index + 1, checkpoint = {9: 0, 11: 1, 13: 2, 15: 3}[position], done = position <= (person.enrolments[0]?.completedActivities || 0);
    const title = checkpoint === undefined ? `Lesson ${position}` : checkpoints[checkpoint][1];
    return {id: `m${position}`, title, position, available: done || position === person.enrolments[0].completedActivities + 1, status: done ? 'completed' : 'not_started', prerequisiteModuleIds: index ? [`m${index}`] : [],
      activities: [{id: `a${position}`, title, status: done ? 'completed' : 'not_started', type: checkpoint === undefined ? 'article' : 'assessment', content: checkpoint === undefined ? {} : {executionKind: 'official_evaluation', evaluationCode: `code-${checkpoint}`}}]};
  });
  await page.routeWebSocket('**/socket.io/**', socket => socket.close());
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace('/api/hub', ''), method = request.method();
    const body = method === 'GET' ? null : request.postDataJSON();
    if (method === 'GET') state.reads.push(path + url.search); else state.writes.push({path, body});
    if ([...state.fail].some(name => path.endsWith(name))) return route.fulfill({status: 503, json: {error: {}}});
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const found = state.people.filter(row => row.displayName.toLowerCase().includes(search) || row.username.includes(search));
    const learner = path.match(/^\/trainer\/postulantes\/([^/]+)$/)?.[1];
    let json = {};
    if (path === '/context') json = {subject: {id: 'trainer', displayName: 'Sam Trainer', roles}, studioAvailable: true, recoveryAvailable: true};
    else if (path.endsWith('/csrf')) json = {csrfToken: 'fixture'};
    else if (path === '/trainer/postulantes') json = {postulantes: found, page: {total: found.length, nextCursor: null}};
    else if (learner) {
      const row = state.people.find(item => item.id === learner);
      if (!row) return route.fulfill({status: 404, json: {error: {}}});
      json = {postulante: {...row, enrolments: row.enrolments.map(item => ({...item, modules: modules(row)}))}};
    } else if (path === '/staff/postulantes' && method === 'POST') {
      const row = person('nnew', `${body.firstName} ${body.surname}`, null);
      state.people.push(row);
      json = {identity: row, initialPassword: 'fixture-only'};
    } else if (path === '/staff/postulantes') {
      const rows = url.searchParams.get('status') === 'deactivated' ? [{id: 'old', displayName: 'Old Account', username: 'old', status: 'deactivated'}] : found;
      json = {postulantes: rows, page: {total: rows.length, nextCursor: null}};
    } else if (path === '/staff/courses') json = {courses: [course]};
    else if (path.endsWith('/enrolments')) json = {enrolment: {id: 'new', existing: false}};
    else if (path.endsWith('/reopen')) {state.set = 'reopened'; json = {attemptSet: {id: 'set-new'}};}
    else if (path === '/assessment/evaluations') json = policies();
    else if (path === '/assessment/settings') json = {settings: {duration_minutes: 30, minimum_operations: 2, maximum_operations: 6, operation_types: [], advanced_enabled: false, revision: 1}};
    else if (path === '/assessment/report') json = {attempts: url.searchParams.get('postulanteId') === 'jpaz' || !url.searchParams.get('postulanteId') ? attempts.map(row => ({...row, source: 'governed_evaluation', evaluationTitle: checkpoints[0][1], status: 'unsuccessful', officialSubmitted: false, operationResults: []})) : [], statistics: {}, truncated: false};
    else if (path === '/studio/courses') json = {enabled: true, courses: state.studio, notifications: []};
    else if (path.startsWith('/studio/courses/')) json = {assigned: 2};
    else if (path === '/studio/assignments') json = {assignments: state.assignments, excluded: [], nextCursor: null};
    else if (path === '/studio/audience') json = {people: found.map(row => ({id: row.id, label: row.displayName})), cohorts: [{id: 'january', label: 'January intake'}], reviewers: []};
    else if (path === '/studio/audience/preview') json = {count: 2};
    else if (path === '/workspace/catalog') json = {courses: [course], modules: [{id: 'm1', course_id: 'operator', title: 'Lesson 1', position: 1}], activities: []};
    else if (path === '/cohorts') {
      if (method === 'POST') state.groups.push({id: 'new', title: body.title, courseId: body.courseId, courseTitle: course.title, dueOn: body.dueOn, revision: 1, members: []});
      json = {cohorts: state.groups, nextCursor: null};
    } else if (path.endsWith('/notes')) json = {notes: [], nextCursor: null};
    else if (path.endsWith('/evidence')) json = {attempts: []};
    else if (path === '/api/trainer/settings') json = {sessionTimeoutMinutes: 30, minOpm: 2, maxOpm: 4};
    else if (path === '/api/trainer/sessions') json = [{id: 'session', trainee_name: 'Jon Paz', status: 'submitted', started_at: '2026-12-27T15:10:00Z', ended_at: '2026-12-27T15:40:00Z', learner: {id: 'jpaz', displayName: 'Jon Paz'}}];
    return route.fulfill({json});
  });
  return state;
}
export {studioId};
