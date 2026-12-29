import { openHubProfile, selectHubLanguage } from './hubProfileControls.js';
import { expect, test } from '@playwright/test';

const identity = {
  subject: {
    id: 'external-subject-1',
    roles: ['POSTULANTE'],
  },
};

const learningPath = {
  enrolments: [
    {
      id: 'enrolment-1',
      status: 'assigned',
      course: {
        id: 'course-1',
        code: 'operator-foundations',
        title: 'Operator foundations',
        description: 'Assigned conceptual and workflow orientation.',
        provisional: true,
        scored: false,
      },
      modules: [
        {
          id: 'module-1',
          code: 'understanding-the-work',
          position: 1,
          title: 'Understanding the work',
          summary: 'Learn the operating context and responsibilities before detailed procedures.',
          provisional: true,
          scored: false,
          status: 'in_progress',
          available: true,
          prerequisiteModuleIds: [],
          activities: [
            {
              id: 'article-1',
              type: 'article',
              position: 1,
              title: 'The Trez operating ecosystem',
              provisional: true,
              scored: false,
              status: 'not_started',
              content: { paragraphs: ['Customers, licensed access, Trez Backend, and external game platforms form one traceable workflow.'] },
            },
            {
              id: 'checklist-1',
              type: 'checklist',
              position: 2,
              title: 'Verification-first review',
              provisional: true,
              scored: false,
              status: 'not_started',
              content: { items: ['Confirm the assigned licensed access', 'Verify before changing an account or balance'] },
            },
          ],
        },
        {
          id: 'module-2',
          code: 'complete-workflow-orientation',
          position: 2,
          title: 'Complete workflow orientation',
          summary: 'Preview the end-to-end operator workflow.',
          provisional: true,
          scored: false,
          status: 'not_started',
          available: false,
          prerequisiteModuleIds: ['module-1'],
          activities: [],
        },
      ],
    },
  ],
};

const singleActivityPath = (module, activity) => ({
  enrolments: [{
    id: 'enrolment-policy-neutral',
    status: 'in_progress',
    course: {
      id: 'course-1',
      code: 'operator-foundations',
      title: 'Operator foundations',
      description: 'Provisional Module 3-4 infrastructure.',
      provisional: true,
      scored: false,
    },
    modules: [{
      id: module.id,
      code: module.code,
      position: module.position,
      title: module.title,
      summary: module.summary,
      provisional: true,
      scored: false,
      status: 'in_progress',
      available: true,
      prerequisiteModuleIds: [],
      activities: [activity],
    }],
  }],
});

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket('**/socket.io/**', (webSocket) => webSocket.close());
  await page.route('**/api/hub/auth/csrf', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ csrfToken: 'browser-test-csrf' }),
  }));
  await page.route('**/api/hub/staff/postulantes*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ postulantes: [] }) }));
  await page.route('**/api/hub/staff/courses', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ courses: [] }) }));
  await page.route('**/api/hub/assessment/settings', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ settings: { duration_minutes: 30, minimum_operations: 2, maximum_operations: 6, operation_types: ['ADD CREDITS', 'WITHDRAW CREDITS', 'CREATE ACCOUNT', 'REFRESH BALANCE', 'RESET PASSWORD'], advanced_enabled: false, revision: 1 } }) }));
  await page.route('**/api/hub/assessment/report**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ attempts: [], statistics: { attempts: 0, progressOverTime: [] } }) }));
  await page.route('**/api/hub/assessment/evaluations', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ evaluations: [], gameFamilies: [], attemptSets: [], attempts: [], reopenEvents: [] }) }));
  await page.route('**/api/hub/scored-evaluations', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ evaluations: [] }) }));
});

test('fails closed when the server has no configured identity provider', async ({ page }) => {
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'Authentication provider is not configured.' }),
  }));

  await page.goto('/hub#/learn');

  await expect(page.getByRole('heading', { name: 'Training Hub is not configured' })).toBeVisible();
  await expect(page.getByText('Training is temporarily unavailable. Try again or contact your trainer.')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

test('submits username and password with CSRF when a session is required', async ({ page }) => {
  let request;
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ error: { message: 'Authentication is required.' } }),
  }));
  await page.route('**/api/hub/auth/login', async (route) => {
    request = {
      body: route.request().postDataJSON(),
      csrf: route.request().headers()['x-trez-csrf'],
    };
    await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { message: 'The username or password is incorrect.' } }) });
  });

  await page.goto('/hub#/learn');
  await page.getByLabel('Username').fill('Jperez');
  await page.getByLabel('Password').fill('Jperez');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('The username or password is incorrect.')).toBeVisible();
  await expect(page.getByText('Use the username supplied with your account.')).toBeVisible();
  expect(request.body).toEqual({ username: 'Jperez', password: 'Jperez' });
  expect(request.csrf).toBe('browser-test-csrf');
});

test('sign-in retries a rejected CSRF token once and stops on an invalid password', async ({ page }) => {
  let requests = 0;
  const tokens = [];
  await page.route('**/api/hub/context', route => route.fulfill({
    status: 401,
    json: { error: { message: 'Authentication is required.' } },
  }));
  await page.route('**/api/hub/auth/csrf', route => route.fulfill({
    json: { csrfToken: `fixture-csrf-${++requests}` },
  }));
  await page.route('**/api/hub/auth/login', route => {
    tokens.push(route.request().headers()['x-trez-csrf']);
    return tokens.length === 1
      ? route.fulfill({ status: 403, json: { error: { code: 'HUB_CSRF_REJECTED', message: 'The Hub CSRF token is missing or invalid.' } } })
      : route.fulfill({ status: 401, json: { error: { message: 'The username or password is incorrect.' } } });
  });
  await page.goto('/hub');
  await page.getByLabel('Username', { exact: true }).fill('Fixturelearner');
  await page.getByLabel('Password', { exact: true }).fill('WrongFixturePassword');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('The username or password is incorrect.', { exact: true })).toBeVisible();
  expect(tokens).toEqual(['fixture-csrf-1', 'fixture-csrf-2']);
});

test('renders assigned modules, prerequisites, and completes an article through the API', async ({ page }) => {
  let pathReadCount = 0;
  let completionRequest;

  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(identity),
  }));
  await page.route('**/api/hub/learning-path', (route) => {
    pathReadCount += 1;
    const response = structuredClone(learningPath);
    if (pathReadCount > 1) {
      response.enrolments[0].modules[0].activities[0].status = 'completed';
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) });
  });
  await page.route('**/api/hub/activities/article-1/complete', async (route) => {
    completionRequest = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/hub#/learn');

  await expect(page.getByRole('heading', { name: 'Understanding the work', exact: true, level: 1 })).toBeVisible();
  await openHubProfile(page);
  await expect(page.getByRole('button', { name: 'Español' })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Understanding the work' })).toBeVisible();
  await page.getByText('Course syllabus', { exact: true }).click();
  await page.getByRole('button', { name: /Complete workflow orientation/ }).click();
  await expect(page.getByText('Provisional learning content')).toBeVisible();
  await expect(page.getByText('Complete the listed prerequisites')).toBeVisible();

  await page.getByRole('button', { name: /Understanding the work/ }).click();
  await page.getByRole('button', { name: 'Mark article complete' }).click();

  await expect(page.getByText('The Trez operating ecosystem progress was saved.')).toBeVisible();
  expect(completionRequest.state).toEqual({});
  expect(completionRequest.idempotencyKey).toEqual(expect.any(String));
  await expect(page.getByRole('article').first().getByText('Completed')).toBeVisible();
});

test('activity progress follows checklist steps and reaches 100 only after saving', async ({ page }) => {
  let completed = false;
  let submissions = 0;
  await page.route('**/api/hub/context', route => route.fulfill({ json: identity }));
  await page.route('**/api/hub/learning-path', route => {
    const path = structuredClone(learningPath);
    if (completed) path.enrolments[0].modules[0].activities[1].status = 'completed';
    return route.fulfill({ json: path });
  });
  await page.route('**/api/hub/activities/checklist-1/complete', route => {
    submissions += 1;
    if (submissions === 1) return route.fulfill({ status: 503, json: {} });
    completed = true;
    return route.fulfill({ json: { activityStatus: 'completed' } });
  });

  const url = '/hub#/courses/course-1/modules/module-1?activity=checklist-1';
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto(url);
  const progress = page.getByRole('progressbar', { name: 'Activity progress' });
  const moduleProgress = page.getByRole('progressbar', { name: 'Module progress' });
  const first = page.getByRole('checkbox', { name: 'Confirm the assigned licensed access' });
  const second = page.getByRole('checkbox', { name: 'Verify before changing an account or balance' });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await first.check();
  await expect(progress).toHaveAttribute('aria-valuenow', '33');
  await second.check();
  await expect(progress).toHaveAttribute('aria-valuetext', '67%');
  await second.uncheck();
  await expect(progress).toHaveAttribute('aria-valuenow', '33');
  await page.getByText('Module activities', { exact: false }).filter({ hasText: '2 of 2' }).first().click();
  await expect(page.getByRole('link', { name: /Verification-first review.*33%/ })).toBeVisible();
  await page.getByRole('link', { name: /The Trez operating ecosystem/ }).click();
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await page.getByRole('link', { name: /Verification-first review.*33%/ }).click();
  await expect(progress).toHaveAttribute('aria-valuenow', '33');
  await expect(first).toBeChecked();
  await second.check();
  await expect(moduleProgress).toHaveAttribute('aria-valuenow', '0');
  const complete = page.getByRole('button', { name: 'Complete checklist' });
  await complete.click();
  await expect(page.getByRole('button', { name: 'Refresh progress' })).toBeVisible();
  await expect(progress).toHaveAttribute('aria-valuenow', '67');
  await complete.click();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  await expect(moduleProgress).toHaveAttribute('aria-valuenow', '50');
  await page.reload();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('POSTULANTE sees numerical scored results without detailed failure evidence and submits only the latest attempt', async ({ page }) => {
  let submittedAttemptId;
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(learningPath) }));
  await page.route('**/api/hub/scored-evaluations', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ evaluations: [{
      id: '10000000-0000-4000-8000-000000000401', stable_code: 'checkpoint-game-platforms', title: 'Checkpoint 1 — Game Platforms', position: 1,
      publication_status: 'published', is_provisional: false, theory_weight: 20, practical_weight: 80, pass_score: 100,
      attemptsRemaining: 2, canSubmit: true, requiresTrainerReopen: false, attemptSet: { status: 'open' },
      attempts: [{ id: '10000000-0000-4000-8000-000000000499', attempt_in_set: 1, status: 'scored', result_status: 'unsuccessful', score: 80, failure_points: ['SECRET_FAILURE_DETAIL'] }],
    }] }),
  }));
  await page.route('**/api/hub/scored-evaluations/attempts/*/submit', async (route) => {
    submittedAttemptId = route.request().url().split('/').at(-2);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: { submitted: true, score: 80 } }) });
  });

  await page.goto('/hub#/evaluations');
  await expect(page.getByRole('heading', { name: 'Checkpoint and readiness results' })).toBeVisible();
  await expect(page.getByText('Unsuccessful · 80%')).toBeVisible();
  await expect(page.getByText('Attempts remaining: 2 of 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start next attempt', exact: true })).toBeEnabled();
  await expect(page.getByText('SECRET_FAILURE_DETAIL')).toHaveCount(0);
  await page.getByRole('button', { name: 'Send latest result' }).click();
  const dialog = page.getByRole('dialog', { name: 'Send the 80% result?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(submittedAttemptId).toBeUndefined();
  await dialog.getByRole('button', { name: 'Send latest result' }).click();
  await expect(page.getByText('Checkpoint 1 — Game Platforms result submitted.')).toBeVisible();
  expect(submittedAttemptId).toBe('10000000-0000-4000-8000-000000000499');
});

test('the assigned checkpoint explains draft availability and links to the server-unlocked next module after submission', async ({page}) => {
  const checkpoint = 'checkpoint-game-platforms';
  const path = singleActivityPath(
    {id:'module-9', code:'checkpoint', position:9, title:'Checkpoint module'},
    {id:'checkpoint-activity', type:'article', title:'Game platforms checkpoint', content:{executionKind:'official_evaluation', evaluationCode:checkpoint}},
  );
  const respond = (route, data, status = 200) => route.fulfill({status, json:data});
  let phase = 'draft';
  let launches = 0;
  await page.route('**/api/hub/context', route => respond(route, identity));
  await page.route('**/api/hub/learning-path', route => {
    const snapshot = structuredClone(path);
    const [module] = snapshot.enrolments[0].modules;
    const submitted = phase === 'submitted';
    if (submitted) {
      module.status = 'completed';
      module.activities[0].status = 'completed';
    }
    snapshot.enrolments[0].modules.push({
      id:'module-10', title:'Next practice', position:10, available:submitted, prerequisiteModuleIds:['module-9'],
      activities:[{id:'next-activity', type:'article', title:'Next lesson', content:{body:'Next lesson instructions.'}}],
    });
    return respond(route, snapshot);
  });
  await page.route('**/api/hub/scored-evaluations', route => {
    const attempted = ['running','scored','submitted'].includes(phase);
    const status = phase === 'running' ? 'in_progress' : phase;
    return respond(route, {evaluations:[
      {id:'checkpoint-id', stable_code:checkpoint, title:'Checkpoint 1 — Game Platforms', position:1,
        publication_status:phase === 'draft' ? 'draft' : 'published', is_provisional:false,
        attemptsRemaining:attempted ? 2 : 3, canSubmit:phase === 'scored', theory_weight:20, practical_weight:80,
        attempts:attempted ? [{id:'attempt-id', attempt_in_set:1, status, result_status:'successful', score:100}] : []},
      {id:'other-id', stable_code:'other-checkpoint', title:'Unrelated checkpoint', position:2, publication_status:'draft'},
    ]});
  });
  await page.route('**/scored-evaluations/checkpoint-id/attempts', route => {
    launches++;
    phase = 'running';
    return respond(route, {attempt:{attemptId:'attempt-id'}}, 201);
  });
  await page.route('**/scored-evaluations/attempts/attempt-id/runtime/start', route => respond(route, {
    status:'in_progress', expiresAt:new Date(Date.now() + 30 * 60 * 1000).toISOString(), theorySubmitted:false,
    questions:[], completedActions:0, totalActions:1,
  }));
  await page.route('**/scored-evaluations/attempts/attempt-id/submit', route => {
    phase = 'submitted';
    return respond(route, {result:{submitted:true, score:100}});
  });

  await page.goto('/hub#/courses/course-1/modules/module-9?activity=checkpoint-activity');
  await page.getByRole('link', {name:'View evaluation status'}).click();
  await expect(page).toHaveURL(new RegExp('checkpoint=' + checkpoint + '$'));
  await expect(page.getByText('Your trainer needs to publish this checkpoint before you can start an attempt.')).toBeVisible();
  await expect(page.getByRole('heading', {name:'Unrelated checkpoint'})).toHaveCount(0);
  await expect(page.getByRole('button', {name:'Start next attempt'})).toHaveCount(0);
  expect(launches).toBe(0);

  phase = 'published';
  await page.reload();
  await page.getByRole('button', {name:'Start next attempt'}).click();
  await expect(page.getByRole('heading', {name:'Formal assessment', exact:true})).toBeFocused();
  expect(launches).toBe(1);
  await page.getByRole('button', {name:'Return to checkpoint results'}).click();
  await expect(page.getByRole('button', {name:'Open assessment'})).toBeVisible();
  await page.getByRole('button', {name:'Open assessment'}).click();
  phase = 'scored';
  await page.getByRole('button', {name:'Return to checkpoint results'}).click();
  await page.getByRole('button', {name:'Send latest result'}).click();
  await page.getByRole('dialog').getByRole('button', {name:'Send latest result'}).click();
  await expect(page.getByText('Your official result is recorded.')).toBeVisible();
  await page.getByRole('link', {name:'Next module'}).click();
  await expect(page).toHaveURL(/modules\/module-10\?activity=next-activity$/);
});

test('POSTULANTE records theory and a game action without sending a client verdict',async({page})=>{
  const attemptId='10000000-0000-4000-8000-000000000499';let received;
  const respond=(route,data)=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  await page.route('**/api/hub/context',route=>respond(route,identity));
  await page.route('**/api/hub/learning-path',route=>respond(route,learningPath));
  await page.route('**/api/hub/scored-evaluations',route=>respond(route,{evaluations:[{id:'evaluation-fixture',title:'Orion checkpoint',position:1,publication_status:'published',is_provisional:false,attemptsRemaining:2,attempts:[{id:attemptId,status:'in_progress',attempt_in_set:1}]}]}));
  const view={status:'in_progress',expiresAt:new Date(Date.now()+30*60*1000).toISOString(),theorySubmitted:false,questions:[{code:'verify',question:'Which player?',choices:[{id:'exact',label:'Exact assigned player'}]}],completedActions:0,totalActions:7,task:{action:'SEARCH_USER',game:'Orion Stars',customerUsername:'AssessmentPlayer',identifier:'OS_Assess123',credit:0,availableBalance:20000}};
  await page.route(`**/api/hub/scored-evaluations/attempts/${attemptId}/runtime/*`,route=>{
    const command=route.request().url().split('/').at(-1);const body=route.request().postDataJSON();
    if(command==='start')return respond(route,view);
    if(command==='theory'){expect(body.answers).toEqual({verify:'exact'});return respond(route,{...view,theorySubmitted:true});}
    received=body;return respond(route,{status:'scored',score:100,result:'successful'});
  });
  await page.goto('/hub#/evaluations');await page.getByRole('button',{name:'Open assessment'}).click();
  await expect(page.getByRole('heading',{name:'Formal assessment',exact:true})).toBeVisible();
  await page.screenshot({path:test.info().outputPath('hub-formal-assessment-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:test.info().outputPath('hub-formal-assessment-mobile.png'),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.getByRole('radio',{name:'Exact assigned player'}).check();await page.getByRole('button',{name:'Record theory responses'}).click();
  await expect(page.getByText('Theory responses recorded.')).toBeVisible();
  await page.getByRole('textbox',{name:'Game ID',exact:true}).fill('OS_Assess123');await page.getByRole('button',{name:'Record action'}).click();
  await expect(page.getByText('Result: 100% · Successful · Awaiting result submission')).toBeVisible();
  expect(received.actionCode).toBe('SEARCH_USER');expect(received.identifier).toBe('OS_Assess123');expect(received).not.toHaveProperty('isCorrect');expect(received.idempotencyKey).toBeTruthy();
});

test('completed mixed practice can be repeated without resetting learning or consuming a formal attempt',async({page})=>{
  const activityId='10000000-0000-4000-8000-000000001401';const runId='10000000-0000-4000-8000-000000008001';const worldId='10000000-0000-4000-8000-000000008002';let stage=1;const commands=[];
  const respond=(route,data)=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  const path=singleActivityPath({id:'mixed-module',code:'mixed-operation-practice',position:14,title:'Mixed practice'}, {id:activityId,type:'quick_simulation',title:'Mixed practice run',status:'completed',content:{executionKind:'mixed_practice',policyStatus:'approved'}});
  path.enrolments[0].modules[0].status='completed';
  await page.route('**/api/hub/context',route=>respond(route,identity));await page.route('**/api/hub/learning-path',route=>respond(route,path));
  await page.route(`**/api/hub/activities/${activityId}/mixed-practice`,route=>respond(route,{status:'completed',result:true}));
  await page.route(`**/api/hub/activities/${activityId}/mixed-practice/*`,route=>{
    const command=route.request().url().split('/').at(-1);const body=route.request().postDataJSON();commands.push([command,body]);
    if(command==='action'){expect(body.runId).toBe(runId);expect(body.worldId).toBe(worldId);expect(body.stage).toBe(stage);stage++;}
    if(stage===3)return respond(route,{runId,status:'completed',result:true,learningCompletionRecorded:false});
    return respond(route,{runId,status:'in_progress',completedActions:stage-1,totalActions:2,lastStageCorrect:stage===1?null:true,task:{action:stage===1?'ADD_CREDITS':'BACKEND_ADD_CREDITS',worldId,stage,game:'Orion Stars',identifier:'OS_Assess123',customerUsername:'AssessmentPlayer',credit:stage===1?100:150,availableBalance:20000,amount:50,operation:{id:'operation-fixture',type:'ADD CREDITS',amount:50,status:'PENDING'}}});
  });
  await page.goto('/hub#/learn');
  const startRun = page.getByRole('button', {name:'Start another practice run'});
  await expect(startRun).toHaveClass('hub-primary-button');
  const primaryBackground = await startRun.evaluate(button => getComputedStyle(button).backgroundColor);
  await startRun.click();
  await expect(page.getByRole('button', {name:'End this practice run'})).toHaveClass('hub-secondary-button');
  await expect(page.getByRole('button', {name:'Record action'})).toHaveCSS('background-color', primaryBackground);
  await page.getByRole('textbox',{name:'Game ID',exact:true}).fill('OS_Assess123');await page.getByRole('spinbutton',{name:'Credits',exact:true}).fill('50');await page.getByRole('button',{name:'Record action'}).click();
  await page.getByRole('combobox',{name:'Backend decision',exact:true}).selectOption('APPROVED');await page.getByRole('textbox',{name:'Decision reason',exact:true}).fill('Verified the recorded movement');await page.getByRole('button',{name:'Record action'}).click();
  await expect(page.getByText('Practice completed successfully.')).toBeVisible();expect(commands.map(([command])=>command)).toEqual(['start','action','action']);
});

test('POSTULANTE reuses a scored-attempt start key after an uncertain response', async ({ page }) => {
  const evaluationId = '10000000-0000-4000-8000-000000000401';
  const receivedKeys = [];
  let startCalls = 0;
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(learningPath) }));
  await page.route('**/api/hub/scored-evaluations', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ evaluations: [{
      id: evaluationId, stable_code: 'checkpoint-game-platforms', title: 'Checkpoint 1 — Game Platforms', position: 1,
      publication_status: 'published', is_provisional: false, theory_weight: 20, practical_weight: 80,
      attemptsRemaining: startCalls > 1 ? 2 : 3, canSubmit: false, requiresTrainerReopen: false,
      attemptSet: startCalls > 1 ? { status: 'open' } : null,
      attempts: startCalls > 1 ? [{ id: '10000000-0000-4000-8000-000000000498', attempt_in_set: 1, status: 'in_progress' }] : [],
    }] }),
  }));
  await page.route(`**/api/hub/scored-evaluations/${evaluationId}/attempts`, async (route) => {
    startCalls += 1;
    receivedKeys.push((await route.request().postDataJSON()).idempotencyKey);
    if (startCalls === 1) return route.abort('connectionreset');
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ attempt: { attemptInSet: 1 } }) });
  });

  await page.goto('/hub#/evaluations');
  await page.getByRole('button', { name: 'Start next attempt' }).click();
  await expect(page.getByText('The scored attempt could not be started.')).toBeVisible();
  await page.getByRole('button', { name: 'Start next attempt' }).click();
  await expect(page.getByText('Checkpoint 1 — Game Platforms attempt started.')).toBeVisible();
  expect(receivedKeys).toHaveLength(2);
  expect(receivedKeys[0]).toBe(receivedKeys[1]);
});

test('reuses an activity idempotency key after an uncertain completion response', async ({ page }) => {
  const receivedKeys = [];
  let completionCalls = 0;

  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(identity),
  }));
  await page.route('**/api/hub/learning-path', (route) => {
    const response = structuredClone(learningPath);
    if (completionCalls > 1) {
      response.enrolments[0].modules[0].activities[0].status = 'completed';
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) });
  });
  await page.route('**/api/hub/activities/article-1/complete', async (route) => {
    completionCalls += 1;
    receivedKeys.push(route.request().postDataJSON().idempotencyKey);
    if (completionCalls === 1) {
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: { message: 'Completion result is temporarily unavailable.' } }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/hub#/learn');
  const completeButton = page.getByRole('button', { name: 'Mark article complete' });
  await completeButton.click();
  await expect(page.getByText('Completion result is temporarily unavailable.')).toBeVisible();
  await completeButton.click();

  await expect(page.getByText('The Trez operating ecosystem progress was saved.')).toBeVisible();
  expect(receivedKeys).toHaveLength(2);
  expect(receivedKeys[1]).toBe(receivedKeys[0]);
});

test('refreshes the completion receipt without repeating a committed write', async ({ page }) => {
  let writes = 0;
  let reads = 0;
  await page.route('**/api/hub/context', route => route.fulfill({json:identity}));
  await page.route('**/api/hub/activities/article-1/complete', route => {
    writes++;
    return route.fulfill({json:{saved:true}});
  });
  await page.route('**/api/hub/learning-path', route => {
    reads++;
    if (reads === 2) return route.fulfill({status:503, json:{message:'Progress could not be loaded.'}});
    const response = structuredClone(learningPath);
    if (writes) response.enrolments[0].modules[0].activities[0].status = 'completed';
    return route.fulfill({json:response});
  });
  await page.goto('/hub#/learn');
  await page.getByRole('button', {name:'Mark article complete'}).click();
  await expect(page.getByRole('alert').filter({hasText:'Progress could not be confirmed.'})).toBeVisible();
  await page.getByRole('button', {name:'Refresh progress',exact:true}).click();
  await expect(page.locator('[data-active-activity] .hub-activity-header').getByRole('status')).toHaveText('Completed');
  expect(writes).toBe(1);
});

test('Module 3 rule lab fails closed without an approved game policy', async ({ page }) => {
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(identity),
  }));
  await page.route('**/api/hub/learning-path', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(singleActivityPath({
      id: 'module-3', code: 'account-creation', position: 3, title: 'Account Creation', summary: 'Policy-gated account creation.',
    }, {
      id: 'rule-lab-blocked', type: 'interactive_rule_lab', position: 2, title: 'Account ID Lab',
      provisional: true, scored: false, status: 'not_started',
      content: { policyStatus: 'required', blockedReason: 'Trez approval is required.' },
    })),
  }));

  await page.goto('/hub#/learn');
  await expect(page.getByText('Approved game policy required')).toBeVisible();
  await expect(page.getByText('Trez approval is required.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Complete rule practice' })).toHaveCount(0);
});

test('Module 3 native rule lab submits only the server-assigned policy version and validation', async ({ page }) => {
  let completionState;
  const path = singleActivityPath({
    id: 'module-3', code: 'account-creation', position: 3, title: 'Account Creation', summary: 'Native rule practice.',
  }, {
    id: 'rule-lab-approved', type: 'interactive_rule_lab', position: 2, title: 'Account ID Lab',
    provisional: true, scored: false, status: 'not_started',
    content: {
      policyStatus: 'approved',
      policyVersionId: 'neutral-policy-version-1',
      customerUsername: 'player1',
      policy: {
        key: 'neutral-fixture', label: 'Neutral fixture',
        segments: [
          { kind: 'literal', key: 'prefix', label: 'Approved prefix', value: 'T' },
          { kind: 'customer', key: 'customer', label: 'Customer username' },
        ],
      },
    },
  });
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(path) }));
  await page.route('**/api/hub/activities/rule-lab-approved/complete', (route) => {
    completionState = route.request().postDataJSON().state;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ activityStatus: 'completed' }) });
  });

  await page.goto('/hub#/learn');
  const input = page.getByLabel('Constructed identifier');
  const check = page.getByRole('button', { name: 'Check identifier' });
  const complete = page.getByRole('button', { name: 'Complete rule practice' });
  await expect(check).toBeDisabled();
  await input.fill('wrong');
  await expect(check).toHaveClass('hub-primary-button');
  await expect(check).toHaveCSS('border-top-width', '1px');
  expect((await check.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await check.click();
  await expect(page.getByText('Identifier does not match the assigned policy.')).toBeVisible();
  await expect(complete).toBeDisabled();
  await input.fill('Tplayer1');
  await check.click();
  await expect(page.getByText('Identifier matches the assigned policy.')).toBeVisible();
  await expect(check).toHaveClass('hub-secondary-button');
  await expect(complete).toHaveClass('hub-primary-button');
  await complete.click();
  await expect(page.getByText('Account ID Lab progress was saved.')).toBeVisible();

  expect(completionState).toEqual({
    policyVersionId: 'neutral-policy-version-1',
    policyKey: 'neutral-fixture',
    customerUsername: 'player1',
    answer: 'Tplayer1',
    validation: { correct: true, policyCorrect: true, valueCorrect: true },
  });
});

test('Module 3 linked account forms expose labeled fields and reflow through confirmation', async ({ page }) => {
  const path = singleActivityPath(
    { id: 'module-3', code: 'account-creation', position: 3, title: 'Account Creation' },
    { id: 'linked-account', type: 'quick_simulation', position: 3, title: 'Create the linked training account',
      status: 'not_started', content: { executionKind: 'account_creation' } },
  );
  let linkedAccount;
  let confirmation;
  let completed = false;
  const practice = { customerUsername: 'PracticeAccount', game: 'Orion Stars', labVerified: true,
    operation: { type: 'CREATE ACCOUNT', status: 'PENDING' } };
  await page.route('**/api/hub/context', route => route.fulfill({ json: identity }));
  await page.route('**/api/hub/learning-path', route => {
    const response = structuredClone(path);
    if (completed) response.enrolments[0].modules[0].activities[0].status = 'completed';
    return route.fulfill({ json: response });
  });
  await page.route('**/api/hub/activities/linked-account/account-practice/start', route => route.fulfill({ json: linkedAccount
    ? { ...practice, account: { identifier: linkedAccount.identifier } }
    : practice }));
  await page.route('**/api/hub/activities/linked-account/account-practice/create', route => {
    linkedAccount = route.request().postDataJSON();
    return route.fulfill({ json: { ...practice, account: { identifier: linkedAccount.identifier } } });
  });
  await page.route('**/api/hub/activities/linked-account/account-practice/confirm', route => {
    confirmation = route.request().postDataJSON();
    if (confirmation.password !== 'FixturePassword1') {
      return route.fulfill({ status: 409, json: {
        error: { code: 'HUB_ACCOUNT_CONFIRMATION_MISMATCH', message: 'Game ID, password and kiosk must match the created account.' },
      } });
    }
    completed = true;
    return route.fulfill({ json: { ...practice, account: { identifier: linkedAccount.identifier }, artifactId: 'confirmed-fixture' } });
  });

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/hub#/courses/course-1/modules/module-3?activity=linked-account');
  const progress = page.getByRole('progressbar', { name: 'Activity progress' });
  await page.getByRole('button', { name: 'Open linked Orion account practice' }).click();
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  const surface = page.getByRole('region', { name: 'Practice workspace' });
  await expect(surface.getByRole('heading', { name: 'Orion Stars — Create player' })).toBeFocused();
  const gameId = surface.getByLabel('Game ID', { exact: true });
  const password = surface.getByLabel('Game password', { exact: true });
  await expect(gameId).toHaveCSS('border-top-width', '1px');
  await expect(password).toHaveCSS('border-top-width', '1px');
  const desktopIdBox = await gameId.boundingBox();
  const desktopPasswordBox = await password.boundingBox();
  expect(desktopPasswordBox.x).toBeGreaterThan(desktopIdBox.x);
  expect(desktopIdBox.height).toBeGreaterThanOrEqual(44);
  await surface.screenshot({ path: test.info().outputPath('linked-account-desktop.png') });

  await page.setViewportSize({ width: 320, height: 850 });
  const phoneIdBox = await gameId.boundingBox();
  const phonePasswordBox = await password.boundingBox();
  expect(phonePasswordBox.x).toBe(phoneIdBox.x);
  expect(phonePasswordBox.y).toBeGreaterThan(phoneIdBox.y + phoneIdBox.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await gameId.fill('OS_Practi123');
  await password.fill('FixturePassword1');
  await surface.getByRole('button', { name: 'Create player', exact: true }).click();
  await expect(progress).toHaveAttribute('aria-valuenow', '50');

  const source = surface.getByRole('region', { name: 'Orion Stars account details' });
  const confirmationForm = surface.getByRole('group', { name: 'Confirm in Trez Backend' });
  await expect(source.getByRole('heading')).toBeFocused();
  expect((await source.boundingBox()).y).toBeLessThan((await confirmationForm.boundingBox()).y);
  const createdId = surface.getByLabel('Created Game ID', { exact: true });
  const createdPassword = surface.getByLabel('Created password', { exact: true });
  const kiosk = surface.getByLabel('Kiosk', { exact: true });
  await expect(kiosk).toHaveAccessibleDescription('OrionStars');
  await expect(createdPassword).toHaveValue('FixturePassword1');
  await expect(kiosk).toHaveCSS('border-top-width', '1px');
  expect((await kiosk.boundingBox()).y).toBeGreaterThan((await createdPassword.boundingBox()).y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await surface.screenshot({ path: test.info().outputPath('linked-account-confirm-mobile.png') });
  await page.setViewportSize({ width: 1440, height: 960 });
  expect((await source.boundingBox()).x).toBeLessThan((await confirmationForm.boundingBox()).x);
  await surface.screenshot({ path: test.info().outputPath('linked-account-confirm-desktop.png') });

  await source.getByRole('button', { name: 'Copy created Game ID' }).click();
  await expect(surface.getByText('Created Game ID copied.', { exact: true })).toBeVisible();
  await createdId.press('Control+V');
  await expect(createdId).toHaveValue('OS_Practi123');
  await source.getByRole('button', { name: 'Copy kiosk' }).click();
  await expect(surface.getByText('Kiosk copied.', { exact: true })).toBeVisible();
  await kiosk.press('Control+V');
  await expect(kiosk).toHaveValue('OrionStars');
  await createdPassword.fill('WrongFixturePassword');
  const confirm = surface.getByRole('button', { name: 'Confirm Backend request' });
  await confirm.click();
  await expect(surface.getByText('The Game ID and kiosk match. Re-enter the game password you chose when you created the player.')).toBeVisible();
  await expect(progress).toHaveAttribute('aria-valuenow', '50');
  await page.reload();
  await page.getByRole('button', { name: 'Open linked Orion account practice' }).click();
  await expect(progress).toHaveAttribute('aria-valuenow', '50');
  await createdId.fill('OS_Practi123');
  await kiosk.fill('OrionStars');
  await createdPassword.fill('FixturePassword1');
  await confirm.click();
  await expect(page.getByText('Create the linked training account progress was saved.')).toBeVisible();
  await expect(progress).toHaveAttribute('aria-valuenow', '100');
  expect(linkedAccount).toMatchObject({ identifier: 'OS_Practi123', password: 'FixturePassword1' });
  expect(confirmation).toMatchObject({ identifier: 'OS_Practi123', password: 'FixturePassword1', kiosk: 'OrionStars' });
});

test('Module 8 password reset actions look like buttons and fields stay usable at 320px', async ({ page }) => {
  const path = singleActivityPath(
    { id: 'module-8', code: 'reset-password', position: 8, title: 'Reset Password' },
    { id: 'reset-fixture', position: 3, type: 'quick_simulation', title: 'Reset the assigned password',
      status: 'not_started', content: { executionKind: 'reset_current_account', mediaAssetIds: ['fixture-reset-guide'] } }
  );
  const practice = { game: 'Orion Stars', identifier: 'OS_Fixture321', operation: { type: 'RESET PASSWORD', status: 'PENDING' } };
  const commands = [];
  await page.route('**/api/hub/context', route => route.fulfill({ json: identity }));
  await page.route('**/api/hub/learning-path', route => {
    const response = structuredClone(path);
    if (commands.includes('confirm')) response.enrolments[0].modules[0].activities[0].status = 'completed';
    return route.fulfill({ json: response });
  });
  await page.route('**/api/hub/activities/reset-fixture/credential-practice/*', route => {
    const command = new URL(route.request().url()).pathname.split('/').at(-1);
    commands.push(command);
    return route.fulfill({ json: { ...practice, resetPerformed: command !== 'start', confirmed: command === 'confirm' } });
  });

  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto('/hub#/courses/course-1/modules/module-8?activity=reset-fixture');
  await expect(page.getByRole('link', { name: 'Back to catalog', exact: true })).toHaveCSS('text-decoration-line', 'underline');
  const reference = page.getByRole('button', { name: 'Open training asset 1', exact: true });
  await expect(reference).toHaveCSS('border-top-style', 'solid');
  expect((await reference.boundingBox()).height).toBeGreaterThanOrEqual(44);
  const open = page.getByRole('button', { name: 'Open assigned password reset practice' });
  await expect(open).toHaveClass('hub-primary-button');
  await expect(open).toHaveCSS('border-top-width', '1px');
  expect((await open.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await open.press('Enter');

  const surface = page.getByRole('region', { name: 'Practice workspace' });
  const gameId = surface.getByLabel('Exact Game ID');
  const password = surface.getByLabel('New game password');
  await expect(gameId).not.toBeFocused();
  await expect(gameId).toHaveCSS('border-top-width', '1px');
  await expect(password).toHaveCSS('border-top-width', '1px');
  expect((await gameId.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect((await password.boundingBox()).y).toBeGreaterThan((await gameId.boundingBox()).y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await gameId.fill('OS_Fixture321');
  await password.fill('FixtureReset321');
  const reset = surface.getByRole('button', { name: 'Reset game password', exact: true });
  await expect(reset).toHaveClass('hub-primary-button');
  await reset.click();

  await expect(surface.getByRole('heading', { name: 'Backend — password reset confirmation' })).toBeVisible();
  await surface.getByLabel('Password entered in the game').fill('FixtureReset321');
  const kiosk = surface.getByLabel('Kiosk', {exact:true});
  await expect(kiosk).toHaveAccessibleDescription('OrionStars');
  await surface.getByRole('button', {name:'Copy kiosk',exact:true}).click();
  await expect(surface.getByText('Kiosk copied.', {exact:true})).toBeVisible();
  await kiosk.press('Control+V');
  await expect(kiosk).toHaveValue('OrionStars');
  const confirm = surface.getByRole('button', { name: 'Confirm Backend reset request' });
  await expect(confirm).toHaveClass('hub-primary-button');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await confirm.click();
  await expect(surface.getByText('Completed with server-verified game and Backend evidence.')).toBeVisible();
  expect(commands).toEqual(['start', 'reset', 'confirm']);
});

test('Module 10 exception practice makes both evidence decisions visible without favoring either', async ({ page }) => {
  const path = singleActivityPath(
    { id: 'module-10', code: 'exceptional-advanced-operations', position: 10, title: 'Exceptional operations' },
    { id: 'exception-fixture', type: 'quick_simulation', title: 'Review an exception', status: 'not_started',
      content: { executionKind: 'exception_decision' } }
  );
  await page.route('**/api/hub/context', route => route.fulfill({ json: identity }));
  await page.route('**/api/hub/learning-path', route => route.fulfill({ json: path }));
  await page.route('**/api/hub/activities/exception-fixture/exception-practice/start', route => route.fulfill({ json: {
    scenario: 'PENDING_RECONCILIATION', identifier: 'OS_Fixture321', amount: 5,
    creditAtRequest: 25, credit: 25, status: 'PENDING', history: [],
  } }));
  await page.goto('/hub#/courses/course-1/modules/module-10?activity=exception-fixture');
  const start = page.getByRole('button', { name: 'Start exception practice' });
  await expect(start).toHaveClass('hub-primary-button');
  await start.click();
  const applied = page.getByRole('button', { name: 'It applied', exact: true });
  const didNotApply = page.getByRole('button', { name: 'It did not apply', exact: true });
  await expect(applied).toBeDisabled();
  const reason = page.getByLabel('Evidence-based reason');
  await expect(reason).toHaveCSS('border-top-style', 'solid');
  await reason.fill('Compared the assigned account and its history.');
  for (const decision of [applied, didNotApply]) {
    await expect(decision).toBeEnabled();
    await expect(decision).toHaveClass('hub-secondary-button');
    await expect(decision).toHaveCSS('border-top-width', '1px');
  }
});

test('Module 4 records application-controlled Ctrl+F and real paste evidence for the exact artifact target', async ({ page, context }) => {
  let completionState;
  const path = singleActivityPath({
    id: 'module-4', code: 'search-for-customer', position: 4, title: 'Search for Customer', summary: 'Exact-player search.',
  }, {
    id: 'search-practice', type: 'focused_practice', position: 2, title: 'Search for the Module 3 player',
    provisional: true, scored: false, status: 'not_started',
    content: {
      artifactStatus: 'available',
      target: { identifier: 'player-42', sourceArtifactId: 'artifact-42', game: 'Neutral test game', license: 'Test license' },
    },
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4173' });
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(path) }));
  await page.route('**/api/hub/activities/search-practice/complete', (route) => {
    completionState = route.request().postDataJSON().state;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ activityStatus: 'completed' }) });
  });

  await page.goto('/hub#/learn');
  await page.locator('.hub-search-practice').press('Control+F');
  await expect(page.getByLabel('Player search')).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText('player-42'));
  await page.getByLabel('Player search').press('Control+V');
  await expect(page.getByText('Exact player identifier found.')).toBeVisible();
  await page.getByLabel('I positively confirmed the exact player without changing account or balance data.').check();
  await page.getByRole('button', { name: 'Complete exact-player search' }).click();
  await expect(page.getByText('Search for the Module 3 player progress was saved.')).toBeVisible();

  expect(completionState).toEqual({
    sourceArtifactId: 'artifact-42', targetGame: 'Neutral test game', targetLicense: 'Test license',
    searchProcedure: {
      ctrlFObserved: true, ctrlVObserved: true, exactQuery: 'player-42',
      matchedIdentifier: 'player-42', exactMatch: true, confirmed: true,
    },
  });
});

test('Module 5 uses an embedded untimed Orion balance surface and submits the observed values to the Hub', async ({ page }) => {
  let refreshRequest;
  let saved = false;
  const path = singleActivityPath(
    { id: 'module-5', code: 'refresh-balance', position: 5, title: 'Refresh Balance', summary: 'Focused balance practice.' },
    {
      id: 'orion-refresh', type: 'focused_practice', position: 1,
      title: 'Check the Orion Stars balance and update Trez Backend',
      provisional: true, scored: false, status: 'not_started',
      content: {
        surface: 'balance', game: 'Orion Stars', operation: 'REFRESH BALANCE',
        gameOptions: [
          { id: 'orion-stars', label: 'Orion Stars', status: 'available' },
          { id: 'vblink', label: 'Vblink', status: 'not_ready' },
          { id: 'golden-dragon', label: 'Golden Dragon', status: 'not_ready' },
        ],
        instructions: ['Open the focused Orion Stars practice surface.', 'Read the game-side Credit and Available Balance values.'],
        learningObjectives: ['Read both balances for the assigned player.'],
        keyPoints: ['Check that the selected account matches the assignment.'],
      },
    }
  );
  path.enrolments[0].modules.push({
    id: 'module-6', title: 'Add Credits', position: 6, status: 'not_started', available: false,
    prerequisiteModuleIds: ['module-5'],
    activities: [{ id: 'add-credits-brief', title: 'Prepare to add credits', type: 'article', status: 'not_started', content: { paragraphs: ['Review the assigned workflow.'] } }],
  });
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => {
    const response = structuredClone(path);
    if (saved) {
      const [completedModule, nextModule] = response.enrolments[0].modules;
      completedModule.status = 'completed';
      completedModule.activities[0].status = 'completed';
      nextModule.available = true;
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) });
  });
  let startRequests = 0;
  await page.route('**/api/hub/activities/orion-refresh/focused-practice/start', (route) => {
    startRequests += 1;
    return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
      game: 'Orion Stars', surface: 'balance', timedSimulator: false,
      context: { activityAttemptId: 'activity-attempt-5', attemptId: 'attempt-5' },
      accounts: [{ id: 'orion-account-5', gameUsername: 'johndoe_os', credit: 100, customer: { id: 'customer-5', username: 'johndoe' } }],
      availableBalance: 20000,
    }) });
  });
  await page.route('**/api/hub/activities/orion-refresh/focused-practice/refresh-balance', async (route) => {
    refreshRequest = route.request().postDataJSON();
    if (refreshRequest.observedAvailableBalance !== 20000) {
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: {
        code: 'HUB_BALANCE_OBSERVATION_MISMATCH',
        message: 'The submitted values do not match the current game-side balance.',
      } }) });
    }
    saved = true;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ verified: true }) });
  });

  await page.goto('/hub#/learn');
  await page.getByText('Course syllabus', { exact: true }).click();
  await page.getByRole('button', { name: /Refresh Balance/ }).click();
  const brief = page.getByRole('complementary', { name: 'Lab instructions' });
  const surface = page.getByRole('region', { name: 'Practice workspace' });
  const check = brief.getByRole('checkbox', { name: 'Check that the selected account matches the assignment.' });
  const opener = surface.getByRole('button', { name: 'Open focused Orion Stars view' });
  await expect(brief.getByText('Read both balances for the assigned player.')).toBeVisible();
  await expect(brief.getByText('Completion is recorded after the Hub verifies both values.')).toBeVisible();
  await check.focus();
  await page.keyboard.press('Space');
  await expect(check).toBeChecked();
  expect(startRequests).toBe(0);
  await check.uncheck();
  await expect(opener).toBeEnabled();
  await expect(brief.getByText('Read the game-side Credit and Available Balance values.')).toBeVisible();
  await page.setViewportSize({width:1440,height:1000});
  expect((await brief.boundingBox()).x).toBeLessThan((await surface.boundingBox()).x);
  await brief.getByText('Lab briefing', { exact: true }).click();
  expect((await brief.boundingBox()).x).toBe((await surface.boundingBox()).x);
  await brief.getByText('Lab briefing', { exact: true }).click();
  await page.setViewportSize({width:320,height:850});
  await brief.getByText('Lab briefing', { exact: true }).click();
  await expect(brief.getByText('Read the game-side Credit and Available Balance values.')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({width:1440,height:1000});
  await brief.getByText('Lab briefing', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Orion Stars', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Vblink.*Coming soon/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Golden Dragon.*Coming soon/ })).toBeDisabled();
  await page.evaluate(() => document.getElementById('hub-game-tab-vblink')?.click());
  await expect(page.getByRole('button', { name: 'Orion Stars', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await opener.click();
  await expect(page.getByRole('region', { name: 'Orion Stars balance page' })).toBeVisible();
  await page.locator('[data-active-activity]').screenshot({path:test.info().outputPath('lab-desktop.png')});
  expect(startRequests).toBe(1);
  await expect(page.getByText('This is a focused game surface. It does not start the timed simulator.')).toBeVisible();
  await page.getByLabel('Observed Credit').fill('100');
  await page.getByLabel('Observed Available Balance').fill('19999');
  await page.getByRole('button', { name: 'Update Trez Backend' }).click();
  await expect(page.getByText('The submitted values do not match the current game-side balance.')).toBeVisible();
  await expect(surface.getByRole('button', { name: 'Refresh progress' })).toHaveCount(0);
  await expect(surface.getByRole('heading', { name: 'Practice completed' })).toHaveCount(0);
  await expect(page.getByLabel('Observed Credit')).toHaveValue('100');
  await page.getByLabel('Observed Available Balance').fill('20000');
  await page.getByRole('button', { name: 'Update Trez Backend' }).click();

  await expect(page.getByText('Check the Orion Stars balance and update Trez Backend progress was saved.')).toBeVisible();
  await expect(page.locator('[data-active-activity]').getByRole('status', { name: '' }).filter({ hasText: /^Completed$/ })).toBeVisible();
  await expect(surface.getByRole('heading', { name: 'Practice completed' })).toBeFocused();
  await expect(surface.getByText('The Hub verified the Credit and Available Balance you submitted.')).toBeVisible();
  await expect(opener).toHaveCount(0);
  expect(refreshRequest).toMatchObject({
    accountId: 'orion-account-5', observedCredit: 100, observedAvailableBalance: 20000,
  });
  expect(refreshRequest.idempotencyKey).toEqual(expect.any(String));
  const nextModule = page.getByRole('navigation', { name: 'Activity navigation' }).getByRole('link', { name: 'Next module' });
  await expect(nextModule).toHaveAttribute('href', '#/courses/course-1/modules/module-6?activity=add-credits-brief');
  await page.reload();
  await expect(surface.getByText('The Hub recorded your practice completion.')).toBeVisible();
  await nextModule.click();
  await expect(page.getByRole('heading', { name: 'Prepare to add credits' })).toBeVisible();
  expect(startRequests).toBe(1);
});

test('Module 6 reserves Add Credits, performs one game action, and approves the existing Backend movement', async ({ page }) => {
  let pathReads = 0;
  let approvalRequest;
  const activity = {
    id: 'orion-add-credits', type: 'focused_practice', position: 3,
    title: 'Perform the Orion Stars Add Credits movement', provisional: true, scored: false, status: 'not_started',
    content: {
      surface: 'add_credits', game: 'Orion Stars', operation: 'ADD CREDITS', amount: 25,
      gameOptions: [
        { id: 'orion-stars', label: 'Orion Stars', status: 'available' },
        { id: 'vblink', label: 'Vblink', status: 'not_ready' },
        { id: 'golden-dragon', label: 'Golden Dragon', status: 'not_ready' },
      ],
      instructions: ['Verify before acting.', 'Perform one game-side credit.', 'Approve once after evidence exists.'],
    },
  };
  const path = singleActivityPath(
    { id: 'module-6', code: 'add-credits', position: 6, title: 'Add Credits', summary: 'Verification-first financial movement.' },
    activity,
  );
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => {
    pathReads += 1;
    const response = structuredClone(path);
    if (pathReads > 1) response.enrolments[0].modules[0].activities[0].status = 'completed';
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) });
  });
  await page.route('**/api/hub/activities/orion-add-credits/focused-practice/add-credits/start', (route) => route.fulfill({
    status: 201, contentType: 'application/json', body: JSON.stringify({
      game: 'Orion Stars', surface: 'add_credits', timedSimulator: false,
      context: { activityAttemptId: 'activity-attempt-add', attemptId: 'attempt-add', operationId: 'operation-add' },
      account: { id: 'orion-account-add', gameUsername: 'johndoe_os', customer: { id: 'customer-add', username: 'johndoe' } },
      operation: {
        id: 'operation-add', type: 'ADD CREDITS', amount: 25, status: 'PENDING',
        customerReservationStatus: 'HELD', customerBalanceAtRequest: 500, customerBalance: 475,
        gameCreditAtRequest: 100, gameCredit: 100, gameWalletBalance: 20000, gameActionExecuted: false,
      },
    }),
  }));
  await page.route('**/api/hub/activities/orion-add-credits/focused-practice/add-credits/recharge', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({
      game: 'Orion Stars', surface: 'add_credits', timedSimulator: false,
      context: { activityAttemptId: 'activity-attempt-add', attemptId: 'attempt-add', operationId: 'operation-add' },
      account: { id: 'orion-account-add', gameUsername: 'johndoe_os', customer: { id: 'customer-add', username: 'johndoe' } },
      operation: {
        id: 'operation-add', type: 'ADD CREDITS', amount: 25, status: 'PENDING',
        customerReservationStatus: 'HELD', customerBalanceAtRequest: 500, customerBalance: 475,
        gameCreditAtRequest: 100, gameCredit: 125, gameWalletBalance: 19975, gameActionExecuted: true,
      },
    }),
  }));
  await page.route('**/api/hub/activities/orion-add-credits/focused-practice/add-credits/approve', async (route) => {
    approvalRequest = route.request().postDataJSON();
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ operation: { status: 'APPROVED' }, completion: { activityStatus: 'completed' } }) });
  });

  await page.goto('/hub#/learn');
  await page.getByText('Course syllabus', { exact: true }).click();
  await page.getByRole('button', { name: 'Add Credits Available' }).click();
  await expect(page.getByRole('button', { name: /Vblink.*Coming soon/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Open focused Orion Stars Add Credits view' }).click();
  await expect(page.getByText('Customer balance after reservation')).toBeVisible();
  await expect(page.getByText('475')).toBeVisible();
  await page.getByRole('button', { name: 'Add 25 credits in Orion Stars' }).click();
  await expect(page.getByRole('button', { name: 'Game credit recorded' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve movement' }).click();
  const confirmation = page.getByRole('dialog');
  await expect(confirmation.getByRole('heading', { name: 'Accept Transaction' })).toBeVisible();
  await expect(confirmation.getByText('Are you sure about carrying out this transaction?')).toBeVisible();
  await confirmation.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('Perform the Orion Stars Add Credits movement progress was saved.')).toBeVisible();
  expect(approvalRequest).toMatchObject({ action: 'APPROVED', accountId: 'orion-account-add', amount: 25, gameActionExecuted: true });
  expect(approvalRequest.idempotencyKey).toEqual(expect.any(String));
});

test('Module 7 performs one Orion Stars withdrawal and approves the existing Backend movement', async ({ page }) => {
  let pathReads = 0;
  let approvalRequest;
  const activity = { id: 'orion-withdraw-credits', type: 'focused_practice', position: 3, title: 'Perform the Orion Stars Withdraw Credits movement', provisional: true, scored: false, status: 'not_started', content: { surface: 'withdraw_credits', game: 'Orion Stars', operation: 'WITHDRAW CREDITS', amount: 25, gameOptions: [{ id: 'orion-stars', label: 'Orion Stars', status: 'available' }, { id: 'vblink', label: 'Vblink', status: 'not_ready' }, { id: 'golden-dragon', label: 'Golden Dragon', status: 'not_ready' }], instructions: ['Verify before acting.'] } };
  const path = singleActivityPath({ id: 'module-7', code: 'withdraw-credits', position: 7, title: 'Withdraw Credits', summary: 'Verification-first withdrawal.' }, activity);
  await page.route('**/api/hub/context', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(identity) }));
  await page.route('**/api/hub/learning-path', (route) => { pathReads += 1; const response = structuredClone(path); if (pathReads > 1) response.enrolments[0].modules[0].activities[0].status = 'completed'; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) }); });
  const state = (executed, approved = false) => ({ game: 'Orion Stars', surface: 'withdraw_credits', timedSimulator: false, context: { activityAttemptId: 'activity-attempt-withdraw', attemptId: 'attempt-withdraw', operationId: 'operation-withdraw' }, account: { id: 'orion-account-withdraw', gameUsername: 'johndoe_os', customer: { id: 'customer-withdraw', username: 'johndoe' } }, operation: { id: 'operation-withdraw', type: 'WITHDRAW CREDITS', amount: 25, status: approved ? 'APPROVED' : 'PENDING', customerBalanceAtRequest: 500, customerBalance: approved ? 525 : 500, gameCreditAtRequest: 100, gameCredit: executed ? 75 : 100, gameWalletBalance: executed ? 20025 : 20000, gameActionExecuted: executed } });
  await page.route('**/api/hub/activities/orion-withdraw-credits/focused-practice/withdraw-credits/start', (route) => route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(state(false)) }));
  await page.route('**/api/hub/activities/orion-withdraw-credits/focused-practice/withdraw-credits/redeem', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state(true)) }));
  await page.route('**/api/hub/activities/orion-withdraw-credits/focused-practice/withdraw-credits/approve', async (route) => { approvalRequest = route.request().postDataJSON(); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...state(true, true), completion: { activityStatus: 'completed' } }) }); });
  await page.goto('/hub#/learn');
  await page.getByText('Course syllabus', { exact: true }).click();
  await page.getByRole('button', { name: 'Withdraw Credits Available' }).click();
  await expect(page.getByRole('button', { name: /Vblink.*Coming soon/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Open focused Orion Stars Withdraw Credits view' }).click();
  await expect(page.getByText('Customer balance at request')).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw 25 credits in Orion Stars' }).click();
  await expect(page.getByRole('button', { name: 'Game withdrawal recorded' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve movement' }).click();
  const confirmation = page.getByRole('dialog');
  await expect(confirmation.getByRole('heading', { name: 'Accept Transaction' })).toBeVisible();
  await expect(confirmation.getByText('Are you sure about carrying out this transaction?')).toBeVisible();
  await confirmation.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('Perform the Orion Stars Withdraw Credits movement progress was saved.')).toBeVisible();
  expect(approvalRequest).toMatchObject({ action: 'APPROVED', accountId: 'orion-account-withdraw', amount: 25, gameActionExecuted: true });
});

test('ADMIN can access account administration without a trainer workspace', async ({ page }) => {
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      subject: {
        id: 'administrator-subject-1',
        displayName: 'Admin Example',
        roles: ['ADMIN'],
      },
    }),
  }));
  await page.route('**/api/hub/admin/accounts*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ accounts: [] }) }));

  await page.goto('/hub#hub-people');
  await expect(page.getByRole('heading', { name: 'User accounts' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Learner progress' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Participant management' })).toHaveCount(0);
  await selectHubLanguage(page, 'Español');
  await expect(page.getByText('Nombre provisional del producto — sujeto a validación de Trez')).toBeVisible();
  await expect(page.locator('.hub-app-shell')).toHaveAttribute('lang', 'es');
});

test('ADMIN creates a TRAINER and displays a one-time random temporary password', async ({ page }) => {
  let createdAccount;
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ subject: { id: 'admin-accounts-1', username: 'Ladmin', roles: ['ADMIN'] } }),
  }));
  await page.route('**/api/hub/trainer/postulantes', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ postulantes: [] }),
  }));
  await page.route('**/api/hub/admin/accounts*', async (route) => {
    if (route.request().method() === 'POST') {
      createdAccount = route.request().postDataJSON();
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          initialPassword:'Fixture-random-password', identity: { id: 'trainer-1', username: 'Jperez', displayName: 'Juan Pérez', status: 'active' },
          roles: ['trainer'],
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accounts: createdAccount ? [{
          id: 'trainer-1', username: 'Jperez', displayName: 'Juan Pérez', roles: ['TRAINER'], status: 'active',
        }] : [],
      }),
    });
  });

  await page.goto('/hub#hub-people');
  await page.getByRole('button',{name:'Create staff account',exact:true}).click();
  const creation = page.getByRole('dialog', { name: 'Create staff account' });
  await creation.getByLabel('First name').fill('Juan');
  await creation.getByLabel('First surname').fill('Pérez');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.locator('.hub-account-created').getByRole('status')).toHaveText('Account created. Username: Jperez. Temporary password: Fixture-random-password. Share it securely; it is shown only now.');
  expect(createdAccount).toEqual({ firstName: 'Juan', surname: 'Pérez', roles: ['trainer'], preferredLocale: 'en' });
  await expect(page.getByText('Jperez', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset password for Jperez' })).toBeVisible();
});

test('trainer can switch the progress view to Spanish', async ({ page }) => {
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      subject: {
        id: 'trainer-subject-1',
        roles: ['TRAINER'],
      },
    }),
  }));
  await page.route('**/api/hub/trainer/postulantes', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ postulantes: [] }),
  }));

  await page.goto('/hub#/learn');

  await page.getByRole('link',{name:'Learner progress',exact:true}).click();
  await expect(page.getByRole('heading', { name: 'Learner progress' })).toBeVisible();
  await expect(page.getByText('Trainer view')).toBeVisible();
  await selectHubLanguage(page, 'Español');
  await expect(page.getByRole('heading', { name: 'Progreso de participantes' })).toBeVisible();
  await expect(page.getByText('Vista de capacitador')).toBeVisible();
  await expect(page.locator('.hub-app-shell')).toHaveAttribute('lang', 'es');
});

test('trainer searches learner progress without changing course totals', async ({ page }) => {
  await page.route('**/api/hub/context', (route) => route.fulfill({ json: { subject: { id: 'trainer-progress', roles: ['TRAINER'] } } }));
  await page.route('**/api/hub/trainer/postulantes', (route) => route.fulfill({ json: { postulantes: [
    { id: 'juan', displayName: 'Juan Pérez', username: 'Jperez', enrolments: [{ id: 'course-juan', status: 'in_progress', course: { title: 'Operator Foundations' }, modules: [{ activities: [{ status: 'completed' }, { status: 'assigned' }] }] }] },
    { id: 'ana', displayName: 'Ana Torres', username: 'Atorres', enrolments: [] },
  ] } }));
  await page.goto('/hub#/learn');
  await page.getByRole('link',{name:'Learner progress',exact:true}).click();
  const progress = page.getByRole('region', { name: 'Learner progress' });
  await expect(progress.getByText('1 / 2', { exact: true })).toBeVisible();
  await page.getByLabel('Search learner progress').fill('atorres');
  await expect(progress.getByRole('rowheader', { name: 'Ana Torres' })).toBeVisible();
  await expect(progress.getByRole('rowheader', { name: 'Juan Pérez' })).toBeVisible();
  await page.getByLabel('Search learner progress').fill('missing');
  await expect(progress.getByText('Search changes are not applied yet.')).toBeVisible();
  await page.getByLabel('Search learner progress').fill('');
  await expect(progress.getByRole('progressbar')).toHaveAttribute('value', '1');
  await page.screenshot({ path: test.info().outputPath('trainer-progress-desktop.png'), fullPage: true });
});

test('TRAINER manages all Participants, assigns a course, and saves advanced assessment settings', async ({ page }) => {
  const postulantes = [{ id: 'postulante-1', username: 'Jperez', firstName: 'Juan', surname: 'Pérez', displayName: 'Juan Pérez', roles: ['POSTULANTE'], status: 'active' }];
  let settingsUpdate;
  let assignedCourse;
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ subject: { id: 'trainer-manager-1', roles: ['TRAINER'] } }),
  }));
  await page.route('**/api/hub/trainer/postulantes', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ postulantes: [] }) }));
  await page.route('**/api/hub/staff/postulantes*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ postulantes }) }));
  await page.route('**/api/hub/staff/courses', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ courses: [{ id: 'course-1', title: 'Operator Foundations', is_provisional: true }] }) }));
  await page.route('**/api/hub/trainer/postulantes/postulante-1/enrolments', async (route) => {
    assignedCourse = route.request().postDataJSON();
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ enrolment: { id: 'enrolment-1' } }) });
  });
  await page.route('**/api/hub/assessment/settings', async (route) => {
    if (route.request().method() === 'PUT') {
      settingsUpdate = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ settings: { duration_minutes: settingsUpdate.durationMinutes, minimum_operations: settingsUpdate.minimumOperations, maximum_operations: settingsUpdate.maximumOperations, operation_types: settingsUpdate.operationTypes, advanced_enabled: settingsUpdate.advancedEnabled, revision: 2 } }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ settings: { duration_minutes: 30, minimum_operations: 2, maximum_operations: 6, operation_types: ['ADD CREDITS', 'WITHDRAW CREDITS', 'CREATE ACCOUNT', 'REFRESH BALANCE', 'RESET PASSWORD'], advanced_enabled: false, revision: 1 } }) });
  });
  await page.route('**/api/hub/assessment/report**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ attempts: [], statistics: { attempts: 3, passRate: 67, latestScore: 100, progressOverTime: [{ date: '2026-08-27', attempts: 3, passed: 2 }] } }) }));

  await page.goto('/hub#hub-management');
  await expect(page.getByRole('heading', { name: 'Participant management' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Jperez', exact: true })).toBeVisible();
  await page.getByText('Manage learner', {exact:true}).click();
  await page.getByRole('button', { name: 'Assign course', exact: true }).click();
  const assignment = page.getByRole('dialog');
  await assignment.getByRole('button', { name: 'Assign course', exact: true }).click();
  await expect(assignment.getByRole('status')).toHaveText('Operator Foundations was assigned to Juan Pérez.');
  expect(assignedCourse).toEqual({ courseId: 'course-1' });
  await assignment.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByLabel('Search Participants', { exact: true }).fill('nobody');
  await expect(page.getByText('Search changes are not applied yet.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Jperez', exact: true })).toBeVisible();
  await page.getByLabel('Search Participants', { exact: true }).fill('jperez');
  await expect(page.getByRole('cell', { name: 'Jperez', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Evaluations', exact:true }).click();
  await expect(page.getByRole('heading', { name: 'Participant management' })).not.toBeVisible();
  await page.getByLabel('Duration (minutes)').fill('45');
  await page.getByLabel('Advanced Settings').check();
  await page.getByRole('checkbox', { name: 'RESET PASSWORD' }).uncheck();
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('status')).toHaveText('Assessment settings saved. New attempts will use this configuration.');
  expect(settingsUpdate).toMatchObject({ durationMinutes: 45, minimumOperations: 2, maximumOperations: 6, advancedEnabled: true });
  expect(settingsUpdate.operationTypes).not.toContain('RESET PASSWORD');
  await expect(page.getByText(/Configuration revision 2/)).toBeVisible();
  await page.getByRole('link', { name: 'Reports', exact:true }).click();
  await expect(page.getByRole('heading', { name: 'Assessment attempts and statistics' })).toBeVisible();
  await expect(page.getByLabel('Minimum score', { exact: true })).not.toBeVisible();
  await page.getByText('More filters', { exact: true }).click();
  await page.getByLabel('Minimum score', { exact: true }).fill('90');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  const clearRequest = page.waitForRequest((request) => request.url().includes('/api/hub/assessment/report') && !request.url().includes('scoreMin=90'));
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await clearRequest;
  await expect(page.getByLabel('Minimum score', { exact: true })).toHaveValue('');
  await page.getByRole('link', { name: 'Team & Roles', exact:true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: test.info().outputPath('trainer-ux-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button',{name:'Workspace menu',exact:true}).click();
  await expect(page.getByRole('link', { name: 'Team & Roles', exact:true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('trainer-ux-mobile.png'), fullPage: true });
});

test('trainer reports keep account histories separate and expose chronological attempt evidence', async ({ page }) => {
  await page.route('**/api/hub/context', (route) => route.fulfill({ json: { subject: { id: 'trainer-report', roles: ['TRAINER'] } } }));
  await page.route('**/api/hub/trainer/postulantes', (route) => route.fulfill({ json: { postulantes: [] } }));
  const attempt = (id, identity, username, number, started, value) => ({ id, identity_id: identity, postulante: { id: identity, display_name: 'Juan Pérez', username }, attempt_number: number, status: 'unsuccessful', score: value, started_at: started, completed_at: new Date(Date.parse(started) + 120000).toISOString(), settings_snapshot: { revision: 3 }, operationResults: [] });
  await page.route('**/api/hub/assessment/report**', (route) => route.fulfill({ json: { attempts: [
    attempt('attempt-old', 'account-a', 'Jperez', 1, '2026-10-29T12:00:00Z', 0),
    { ...attempt('attempt-new', 'account-a', 'Jperez', 2, '2026-10-30T12:00:00Z', 75), legacy_trainee_session_id: 'linked-session', operationResults: [{ id: 'result-1', operation_type: 'ADD CREDITS', game: 'Orion Stars', is_correct: false, status: 'APPROVED', failure_points: ['Incorrect amount'] }] },
    { ...attempt('attempt-other', 'account-b', 'Jperez2', 1, '2026-10-30T13:00:00Z', null), status: 'in_progress', completed_at: null },
  ], statistics: { attempts: 3, accuracyByGame: { 'Orion Stars': { correct: 0, total: 1, accuracy: 0 } } } } }));
  await page.goto('/hub#/learn');
  await page.getByRole('link', { name: 'Reports', exact:true }).click();
  const histories = page.locator('.hub-person-history');
  await expect(histories).toHaveCount(2);
  const person = histories.filter({ has: page.locator('small', { hasText: /^Jperez · View attempts$/ }) });
  await person.locator(':scope > summary').click();
  await expect(person.locator('tbody > tr').first().getByRole('rowheader')).toHaveText('#2');
  await expect(person.getByText('0%', { exact: true })).toBeVisible();
  await person.getByText('Review attempt 2', { exact: true }).click();
  await expect(person.getByText('Incorrect amount', { exact: true })).toBeVisible();
  await expect(person.getByText('linked-session', { exact: true })).toBeVisible();
  await expect(histories.filter({ hasText: 'Jperez2' }).getByText('Latest: Not scored', { exact: true })).toBeVisible();
  await page.getByLabel('Find a report').fill('Jperez2');
  await expect(histories).toHaveCount(1);
  await page.getByLabel('Find a report').fill('');
  await person.locator(':scope > summary').click();
  await person.getByText('Review attempt 2', { exact: true }).click();
  await page.getByText('By game', { exact: true }).click();
  await expect(page.locator('.hub-report-breakdowns').getByRole('cell', { name: '0%', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: test.info().outputPath('trainer-reports-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('trainer-reports-mobile.png'), fullPage: true });
});

test('ADMIN does not request TRAINER Participant visibility', async ({ page }) => {
  let trainerVisibilityRequests = 0;
  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      subject: {
        id: 'administrator-subject-2',
        roles: ['ADMIN'],
      },
    }),
  }));
  await page.route('**/api/hub/trainer/postulantes', (route) => route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ error: { message: 'This endpoint must not be called by ADMIN.' } }),
  }));
  page.on('request', (request) => { if (request.url().includes('/api/hub/trainer/postulantes')) trainerVisibilityRequests += 1; });
  await page.route('**/api/hub/admin/accounts*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ accounts: [] }) }));

  await page.goto('/hub#hub-people');
  await expect(page.getByRole('heading', { name: 'User accounts' })).toBeVisible();
  expect(trainerVisibilityRequests).toBe(0);
});

test('RRHH reads Hub completion and sanitized legacy failure reports without mutation requests', async ({ page }) => {
  const mutationRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/hub/') && request.method() !== 'GET') {
      mutationRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await page.route('**/api/hub/context', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      subject: {
        id: 'auditor-subject-1',
        displayName: 'RRHH Example',
        roles: ['RRHH'],
      },
    }),
  }));
  await page.route('**/api/hub/rrhh/overview**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      generatedAt: '2026-08-21T12:00:00.000Z',
      postulantes: [{
        identity: { id: 'learner-1', displayName: 'Learner One', status: 'active' },
      }],
      legacySimulatorSessions: [{
        id: 'legacy-unlinked-1',
        traineeName: 'Historical Label Only',
        status: 'submitted',
        lineage: {
          status: 'unlinked',
          hubAttemptIds: [],
          hubIdentityIds: [],
          reason: 'LEGACY_NAME_ONLY_SESSION',
        },
      }],
      pageInfo: {
        postulantes: { limit: 50, nextCursor: null },
        legacySimulatorSessions: { limit: 50, nextCursor: null },
      },
    }),
  }));
  await page.route('**/api/hub/rrhh/postulantes/learner-1/learning-records**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      postulante: { id: 'learner-1', displayName: 'Learner One', status: 'active' },
      moduleRecords: [{
        enrolment: { id: 'enrolment-1', status: 'in_progress' },
        course: { id: 'course-1', code: 'foundation', title: 'Server-authored Foundation Course' },
        module: {
          id: 'module-1',
          code: 'module-one',
          title: 'Server-authored Module One',
          position: 1,
          status: 'completed',
        },
      }],
      attempts: [{
        id: 'attempt-1',
        attemptNumber: 1,
        status: 'completed',
        lineage: {
          status: 'linked',
          legacyTraineeSessionId: 'legacy-linked-1',
          reason: 'EXPLICIT_HUB_ATTEMPT_LINK',
        },
      }],
      pageInfo: {
        moduleRecords: { limit: 50, nextCursor: null },
        attempts: { limit: 50, nextCursor: null },
      },
    }),
  }));
  await page.route('**/api/hub/rrhh/hub-attempts/attempt-1**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      attempt: {
        id: 'attempt-1',
        attemptNumber: 1,
        status: 'completed',
        lineage: { status: 'linked', reason: 'EXPLICIT_HUB_ATTEMPT_LINK' },
      },
      activityAttempts: [{
        id: 'activity-attempt-1',
        activityId: 'activity-1',
        status: 'completed',
        state: { acknowledged: true },
      }],
      evidenceEvents: [{
        id: 'evidence-1',
        sequenceNumber: 1,
        eventType: 'ACTIVITY_COMPLETED',
        payload: { activityId: 'activity-1' },
      }],
      artifacts: [{
        id: 'artifact-1',
        artifactType: 'COMPLETION_SUMMARY',
        createdAt: '2026-08-21T12:00:00.000Z',
        payload: { complete: true },
      }],
      pageInfo: {
        activityAttempts: { limit: 50, nextCursor: null },
        evidenceEvents: { limit: 50, nextCursor: null },
        artifacts: { limit: 50, nextCursor: null },
      },
    }),
  }));
  await page.route('**/api/hub/rrhh/simulator-sessions/legacy-unlinked-1**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      session: {
        id: 'legacy-unlinked-1',
        traineeName: 'Historical Label Only',
        status: 'submitted',
        lineage: { status: 'unlinked', reason: 'LEGACY_NAME_ONLY_SESSION' },
      },
      performance: { totalOperations: 1, correctOperations: 0 },
      operationBreakdown: { addCredits: 1 },
      operations: [{
        id: 'operation-1',
        type: 'ADD CREDITS',
        status: 'COMPLETED',
        sentResult: 'Rejected validation',
        failurePoints: [{
          label: 'Customer balance did not reconcile',
          expected: 'Balanced',
          sent: 'Mismatch',
          ok: false,
        }],
      }],
      auditLog: [{
        id: 'audit-1',
        actionType: 'OPERATION_VALIDATION_FAILED',
        timestamp: '2026-08-21T12:01:00.000Z',
        details: { operationId: 'operation-1' },
      }],
      pageInfo: {
        operations: { limit: 50, nextCursor: null },
        auditLog: { limit: 50, nextCursor: null },
      },
    }),
  }));

  await page.goto('/hub#hub-auditor-title');

  await expect(page.getByRole('heading', { name: 'RRHH reporting' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hub module completion' })).toBeVisible();
  await page.getByRole('button', { name: 'View learning record' }).click();
  await expect(page.getByRole('heading', { name: 'Participant module record' })).toBeVisible();
  await expect(page.getByText('Server-authored Module One')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Completed', exact: true })).toBeVisible();
  await expect(page.getByText('Unlinked legacy simulator session').first()).toBeVisible();
  await expect(page.getByText(/no Hub identity is inferred/i).first()).toBeVisible();
  await openHubProfile(page);
  await expect(page.getByRole('button', { name: 'Español' })).toBeVisible();
  await expect(page.getByText('Assigned course')).toHaveCount(0);

  await page.getByRole('button', { name: 'View evidence' }).click();
  await expect(page.getByRole('heading', { name: 'Attempt evidence' })).toBeVisible();
  await expect(page.getByText('ACTIVITY_COMPLETED')).toBeVisible();
  await expect(page.getByText('COMPLETION_SUMMARY')).toBeVisible();

  await page.getByRole('button', { name: 'View operation report' }).click();
  await expect(page.getByRole('heading', { name: 'Operation and failure report' })).toBeVisible();
  await expect(page.getByText('Customer balance did not reconcile')).toBeVisible();
  await expect(page.getByText('OPERATION_VALIDATION_FAILED')).toBeVisible();
  expect(mutationRequests).toEqual([]);
});
