import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import http from 'node:http';

import { assertLocalE2EBackendEnvironment } from '../../src/config/localE2EGuard.js';
import { createApp } from '../../src/app.js';
import { supabase } from '../../src/config/supabase.js';
import GameMaster from '../../src/engine/GameMaster.js';

assertLocalE2EBackendEnvironment();

const legacySessionPrefix = '__TREZ_HUB_AUDITOR_E2E__';
const runId = randomUUID().slice(0, 8);
const usernamePrefix = `E${runId}`;
const accountInputs = {
  adminA: { firstName: 'E2e', surname: `${runId}Admina`, roles: ['admin'], preferredLocale: 'es' },
  adminB: { firstName: 'E2e', surname: `${runId}Adminb`, roles: ['admin'], preferredLocale: 'es' },
  trainer: { firstName: 'E2e', surname: `${runId}Trainer`, roles: ['trainer'], preferredLocale: 'en' },
  postulante: { firstName: 'E2e', surname: `${runId}Postulante`, roles: ['postulante'], preferredLocale: 'en' },
  rrhh: { firstName: 'E2e', surname: `${runId}Rrhh`, roles: ['rrhh'], preferredLocale: 'es' },
};
const baseUrl = 'http://localhost:8080/api/hub';
const clientOrigin = 'http://localhost:5173';
const databaseContainer = process.env.TREZ_E2E_DATABASE_CONTAINER || 'supabase_db_simulador-dos-local';
assert.match(databaseContainer, /^supabase_db_[a-z0-9_-]+$/);

function expectData(result, label) {
  if (result.error) throw new Error(`${label}: ${result.error.message}`);
  return result.data;
}

class CookieJar {
  constructor() { this.cookies = new Map(); this.lastSetCookies = []; }
  absorb(response) {
    const values = response.headers.getSetCookie?.() || [];
    this.lastSetCookies = values;
    for (const value of values) {
      const pair = value.split(';', 1)[0];
      const separator = pair.indexOf('=');
      const name = pair.slice(0, separator);
      const cookieValue = pair.slice(separator + 1);
      if (cookieValue) this.cookies.set(name, cookieValue);
      else this.cookies.delete(name);
    }
  }
  header() { return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '); }
}

async function request(path, { jar, csrf, method = 'GET', body, headers = {}, redirect = 'follow' } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    redirect,
    headers: {
      ...(jar?.header() ? { cookie: jar.header() } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(csrf ? { origin: clientOrigin, 'x-trez-csrf': csrf } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  jar?.absorb(response);
  const text = await response.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: response.status, body: parsed, headers: response.headers };
}

async function issueCsrf(jar) {
  const result = await request('/auth/csrf', { jar });
  assert.equal(result.status, 200);
  return result.body.csrfToken;
}

async function cleanupDatabase() {
  const fixtureIdentity = `i.username LIKE '${usernamePrefix}%'`;
  const fixtureIdentities = `SELECT i.id FROM public.hub_identities i WHERE ${fixtureIdentity}`;
  const fixtureEnrolments = `SELECT e.id FROM public.hub_enrolments e WHERE e.identity_id IN (${fixtureIdentities})`;
  const fixtureProgress = `SELECT p.id FROM public.hub_module_progress p WHERE p.enrolment_id IN (${fixtureEnrolments})`;
  const fixtureAttempts = `SELECT a.id FROM public.hub_attempts a WHERE a.module_progress_id IN (${fixtureProgress})`;
  const studioCourses = `SELECT course_id FROM public.hub_studio_courses WHERE created_by IN (${fixtureIdentities})`;
  const studioReleases = `SELECT id FROM public.hub_studio_releases WHERE course_id IN (${studioCourses})`;
  const fixtureVersions = `SELECT v.id FROM public.hub_content_versions v WHERE v.author_identity_id IN (${fixtureIdentities}) OR v.reviewed_by_identity_id IN (${fixtureIdentities})`;
  const sql = `BEGIN;
SET LOCAL session_replication_role = replica;
DELETE FROM public.hub_studio_notifications WHERE release_id IN (${studioReleases}) OR recipient_id IN (${fixtureIdentities});
DELETE FROM public.hub_studio_audience_rules WHERE course_id IN (${studioCourses});
DELETE FROM public.hub_studio_delivery WHERE release_id IN (${studioReleases}) OR learner_id IN (${fixtureIdentities});
DELETE FROM public.hub_studio_enrolments WHERE release_id IN (${studioReleases}) OR learner_id IN (${fixtureIdentities});
DELETE FROM public.hub_studio_contributors WHERE release_id IN (${studioReleases}) OR identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_studio_releases WHERE id IN (${studioReleases});
DELETE FROM public.hub_learning_resume WHERE identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_courses WHERE id IN (${studioCourses});
DELETE FROM public.hub_studio_courses WHERE created_by IN (${fixtureIdentities});
DELETE FROM public.hub_recovery_audit WHERE target_id IN (${fixtureIdentities}) OR actor_id IN (${fixtureIdentities});
DELETE FROM public.hub_recovery_codes WHERE target_id IN (${fixtureIdentities});
DELETE FROM public.hub_verified_sessions WHERE identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_cohort_support_grants WHERE trainer_id IN (${fixtureIdentities}) OR enrolment_id IN (${fixtureEnrolments});
DELETE FROM public.hub_coaching_retention_events WHERE learner_id IN (${fixtureIdentities});
DELETE FROM public.hub_coaching_disposal_keys WHERE author_id IN (${fixtureIdentities}) OR request_id IN(SELECT id FROM public.hub_coaching_disposal_requests WHERE learner_id IN (${fixtureIdentities}));
DELETE FROM public.hub_coaching_disposal_requests WHERE learner_id IN (${fixtureIdentities});
DELETE FROM public.hub_coaching_retention_holds WHERE learner_id IN (${fixtureIdentities});
DELETE FROM public.hub_coaching_note_revisions WHERE note_id IN(SELECT id FROM public.hub_coaching_notes WHERE learner_identity_id IN (${fixtureIdentities}));
DELETE FROM public.hub_coaching_notes WHERE learner_identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_cohort_events WHERE cohort_id IN(SELECT id FROM public.hub_cohorts WHERE created_by IN (${fixtureIdentities}));
DELETE FROM public.hub_cohort_members WHERE cohort_id IN(SELECT id FROM public.hub_cohorts WHERE created_by IN (${fixtureIdentities}));
DELETE FROM public.hub_cohorts WHERE created_by IN (${fixtureIdentities});
DELETE FROM public.hub_simulator_sessions WHERE identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_content_review_events WHERE content_version_id IN (${fixtureVersions}) OR actor_identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_content_versions WHERE id IN (${fixtureVersions});
DELETE FROM public.hub_evidence_events WHERE attempt_id IN (${fixtureAttempts});
DELETE FROM public.hub_attempt_artifacts WHERE attempt_id IN (${fixtureAttempts});
DELETE FROM public.hub_activity_attempts WHERE attempt_id IN (${fixtureAttempts});
DELETE FROM public.hub_attempts WHERE id IN (${fixtureAttempts});
DELETE FROM public.hub_module_progress WHERE id IN (${fixtureProgress});
DELETE FROM public.hub_enrolments WHERE id IN (${fixtureEnrolments});
DELETE FROM public.hub_trainer_learner_assignments WHERE trainer_identity_id IN (${fixtureIdentities}) OR learner_identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_idempotency_keys WHERE identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_role_assignments WHERE identity_id IN (${fixtureIdentities});
DELETE FROM public.hub_identities i WHERE ${fixtureIdentity};
DELETE FROM public.hub_operation_evidence WHERE session_id IN (
  SELECT id FROM public.trainee_sessions
  WHERE trainee_name LIKE '${legacySessionPrefix}%'
     OR trainee_name = '${accountInputs.postulante.firstName} ${accountInputs.postulante.surname}'
);
SET LOCAL session_replication_role = origin;
DELETE FROM public.trainee_sessions
  WHERE trainee_name LIKE '${legacySessionPrefix}%'
     OR trainee_name = '${accountInputs.postulante.firstName} ${accountInputs.postulante.surname}';
COMMIT;`;
  const result = spawnSync('docker', [
    'exec', '-i', databaseContainer,
    'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql,
  ], { encoding: 'utf8', shell: false, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
}

async function cleanupAuthUsers() {
  const listed = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listed.error) throw listed.error;
  for (const user of listed.data.users.filter((candidate) => candidate.email?.startsWith(usernamePrefix.toLowerCase()))) {
    const deleted = await supabase.auth.admin.deleteUser(user.id);
    if (deleted.error) throw deleted.error;
  }
}

async function createBootstrapAdmin() {
  const username = `${usernamePrefix}${accountInputs.adminA.surname.slice(runId.length).toLowerCase()}`;
  const internalEmail = `${username.toLowerCase()}@auth.trez.invalid`;
  const created = await supabase.auth.admin.createUser({
    email: internalEmail,
    password: username,
    email_confirm: true,
    user_metadata: { username, display_name: 'E2e Admin A' },
  });
  if (created.error) throw created.error;
  const role = expectData(await supabase.from('hub_roles').select('id').eq('code', 'admin').single(), 'read admin role');
  const identity = expectData(await supabase.from('hub_identities').insert({
    auth_user_id: created.data.user.id,
    external_subject_reference: created.data.user.id,
    email: internalEmail,
    first_name: accountInputs.adminA.firstName,
    surname: accountInputs.adminA.surname,
    username,
    display_name: 'E2e Admin A',
    preferred_locale: 'es',
  }).select('id').single(), 'create bootstrap administrator');
  expectData(await supabase.from('hub_role_assignments').insert({ identity_id: identity.id, role_id: role.id }), 'assign bootstrap administrator role');
  return { username, identityId: identity.id };
}

async function createDirectLocalStaff(input, suffix) {
  const username = `${usernamePrefix}${suffix}`;
  const internalEmail = `${username.toLowerCase()}@auth.trez.invalid`;
  const created = await supabase.auth.admin.createUser({
    email: internalEmail,
    password: username,
    email_confirm: true,
    user_metadata: { username, display_name: `${input.firstName} ${input.surname}` },
  });
  if (created.error) throw created.error;
  const roleCode = input.roles[0];
  const role = expectData(await supabase.from('hub_roles').select('id').eq('code', roleCode).single(), `read ${roleCode} role`);
  const identity = expectData(await supabase.from('hub_identities').insert({
    auth_user_id: created.data.user.id,
    external_subject_reference: created.data.user.id,
    email: internalEmail,
    first_name: input.firstName,
    surname: input.surname,
    username,
    display_name: `${input.firstName} ${input.surname}`,
    preferred_locale: input.preferredLocale,
  }).select('id, username, display_name').single(), `create local ${roleCode} fixture`);
  expectData(await supabase.from('hub_role_assignments').insert({ identity_id: identity.id, role_id: role.id }), `assign local ${roleCode} fixture`);
  return { identity: { ...identity, displayName: identity.display_name }, session: await passwordLogin(username) };
}

async function verifyGovernanceConcurrency() {
  const roleRows = expectData(
    await supabase.from('hub_roles').select('id, code').in('code', ['admin', 'rrhh', 'postulante']),
    'read governance concurrency roles'
  );
  const roleId = new Map(roleRows.map((role) => [role.code, role.id]));
  const created = [];

  try {
    for (const suffix of ['role-race', 'locale-race', 'postulante-role-race']) {
      created.push(expectData(
        await supabase.from('hub_identities').insert({
          external_subject_reference: `governance-race-${runId}-${suffix}`,
          email: `race-${runId}-${suffix}@auth.trez.invalid`,
          display_name: `Governance ${suffix}`,
          preferred_locale: 'en',
        }).select('id').single(),
        `create ${suffix} identity`
      ));
    }

    const roleRace = await Promise.all([
      supabase.from('hub_role_assignments').insert({
        identity_id: created[0].id,
        role_id: roleId.get('rrhh'),
      }),
      supabase.from('hub_role_assignments').insert({
        identity_id: created[0].id,
        role_id: roleId.get('admin'),
      }),
    ]);
    assert.equal(roleRace.filter((result) => !result.error).length, 1);
    assert.equal(roleRace.filter((result) => result.error).length, 1);

    const postulanteRoleRace = await Promise.all([
      supabase.from('hub_role_assignments').insert({
        identity_id: created[2].id,
        role_id: roleId.get('postulante'),
      }),
      supabase.from('hub_role_assignments').insert({
        identity_id: created[2].id,
        role_id: roleId.get('admin'),
      }),
    ]);
    assert.equal(postulanteRoleRace.filter((result) => !result.error).length, 1);
    assert.equal(postulanteRoleRace.filter((result) => result.error).length, 1);

    const localeRace = await Promise.all([
      supabase.from('hub_identities')
        .update({ preferred_locale: 'es' })
        .eq('id', created[1].id),
      supabase.from('hub_role_assignments').insert({
        identity_id: created[1].id,
        role_id: roleId.get('postulante'),
      }),
    ]);
    assert.equal(localeRace.filter((result) => !result.error).length, 1);
    assert.equal(localeRace.filter((result) => result.error).length, 1);

    const localeIdentity = expectData(
      await supabase.from('hub_identities').select('preferred_locale').eq('id', created[1].id).single(),
      'read locale race identity'
    );
    const traineeAssignment = expectData(
      await supabase.from('hub_role_assignments')
        .select('identity_id, hub_roles!inner(code)')
        .eq('identity_id', created[1].id)
        .eq('hub_roles.code', 'postulante'),
      'read locale race role'
    );
    assert.equal(localeIdentity.preferred_locale === 'es' && traineeAssignment.length > 0, false);
  } finally {
    const ids = created.map((identity) => identity.id);
    if (ids.length) {
      expectData(await supabase.from('hub_role_assignments').delete().in('identity_id', ids), 'clean governance concurrency roles');
      expectData(await supabase.from('hub_identities').delete().in('id', ids), 'clean governance concurrency identities');
    }
  }
}

async function createLegacyAuditorFixtures({ attemptId, sharedName }) {
  const now = new Date().toISOString();
  const linkedSession = expectData(
    await supabase.from('trainee_sessions').insert({
      trainee_name: `${legacySessionPrefix} Linked ${runId}`,
      status: 'completed',
      started_at: now,
      ended_at: now,
    }).select('id').single(),
    'create linked legacy session'
  );
  const unlinkedSession = expectData(
    await supabase.from('trainee_sessions').insert({
      trainee_name: sharedName,
      status: 'completed',
      started_at: now,
      ended_at: now,
    }).select('id').single(),
    'create same-name unlinked legacy session'
  );
  const customer = expectData(
    await supabase.from('sandbox_customers').insert({
      session_id: linkedSession.id,
      username: 'audit-fixture-customer',
      first_name: 'Audit',
      last_name: 'Fixture',
      email: 'audit-fixture@example.test',
      balance: 500,
    }).select('id').single(),
    'create auditor customer fixture'
  );
  const account = expectData(
    await supabase.from('sandbox_game_accounts').insert({
      session_id: linkedSession.id,
      customer_id: customer.id,
      game: 'Orion Stars',
      game_username: 'audit-fixture-player',
      password: 'stored-report-secret',
      balance: 100,
    }).select('id').single(),
    'create auditor account fixture'
  );
  const operation = expectData(
    await supabase.from('sandbox_operations').insert({
      session_id: linkedSession.id,
      customer_id: customer.id,
      game_account_id: account.id,
      game: 'Orion Stars',
      type: 'RESET PASSWORD',
      status: 'APPROVED',
      processed_at: now,
      processed_by: 'Audit Fixture',
      is_correct: false,
      request_data: {
        gameId: 'wrong-player',
        kiosk: 'orionstars',
        newPassword: 'submitted-report-secret',
      },
    }).select('id').single(),
    'create auditor operation fixture'
  );
  expectData(
    await supabase.from('trainee_action_logs').insert({
      session_id: linkedSession.id,
      trainee_name: `${legacySessionPrefix} Linked ${runId}`,
      operation_id: operation.id,
      action_type: 'VALIDATION_FAILED',
      details: {
        safe: 'retained-action-detail',
        credentials: 'audit-log-secret',
        nested: { refresh_token: 'audit-log-token' },
      },
    }),
    'create auditor action fixture'
  );
  expectData(
    await supabase.from('hub_attempts')
      .update({ legacy_trainee_session_id: linkedSession.id })
      .eq('id', attemptId),
    'link Hub attempt to legacy session'
  );
  expectData(
    await supabase.from('hub_attempt_artifacts').insert({
      attempt_id: attemptId,
      artifact_type: 'AUDITOR_SECURITY_FIXTURE',
      payload: {
        safe: 'retained-artifact-detail',
        token: 'artifact-token-secret',
      },
    }),
    'create auditor artifact fixture'
  );
  return {
    linkedSessionId: linkedSession.id,
    unlinkedSessionId: unlinkedSession.id,
  };
}

async function passwordLogin(username, password = username) {
  const preAuthJar = new CookieJar();
  const csrf = await issueCsrf(preAuthJar);
  const requested = await request('/auth/login', {
    jar: preAuthJar,
    csrf,
    method: 'POST',
    body: { username, password },
  });
  assert.equal(requested.status, 200, JSON.stringify(requested.body));
  assert.ok(preAuthJar.lastSetCookies.some((cookie) => cookie.startsWith('trez_hub_access=') && /HttpOnly/i.test(cookie)));
  assert.ok(preAuthJar.lastSetCookies.some((cookie) => cookie.startsWith('trez_hub_refresh=') && /HttpOnly/i.test(cookie)));
  assert.ok(!preAuthJar.lastSetCookies.some((cookie) => /Service.Role|service_role/i.test(cookie)));
  const session={jar:preAuthJar,csrf:requested.body.csrfToken,password};
  const context=await request('/context',{jar:session.jar});
  if(context.body.subject.mustChangePassword){
    const denied=await request('/learning-path',{jar:session.jar});assert.equal(denied.status,403);
    const next='Changed-local-'+randomUUID();
    const changed=await request('/auth/password',{jar:session.jar,csrf:session.csrf,method:'POST',body:{currentPassword:password,newPassword:next}});assert.equal(changed.status,200,JSON.stringify(changed.body));return passwordLogin(username,next);
  }
  return session;
}

async function createAccount(adminSession, payload) {
  const created = await request('/admin/accounts', {
    jar: adminSession.jar,
    csrf: adminSession.csrf,
    method: 'POST',
    body: payload,
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return {
    identity: created.body.identity,
    session: await passwordLogin(created.body.identity.username,created.body.initialPassword),
  };
}

async function createPostulante(staffSession, payload) {
  const created = await request('/staff/postulantes', {
    jar: staffSession.jar,
    csrf: staffSession.csrf,
    method: 'POST',
    body: { firstName: payload.firstName, surname: payload.surname },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  return { identity: created.body.identity, session: await passwordLogin(created.body.identity.username,created.body.initialPassword) };
}

let server;
let simulatorSessionId;
try {
  await cleanupDatabase();
  await cleanupAuthUsers();
  await verifyGovernanceConcurrency();
  const studioChecks = readFileSync(new URL('./hubStudioAndRecovery.sql', import.meta.url), 'utf8');
  const studioResult = spawnSync('docker', ['exec','-i',databaseContainer,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'], {
    input: `BEGIN;\n${studioChecks}\nROLLBACK;`, encoding: 'utf8', windowsHide: true,
  });
  if (studioResult.status !== 0) throw studioResult.error || new Error(studioResult.stderr);
  console.log('Studio and recovery database assertions passed.');
  const bootstrap = await createBootstrapAdmin();
  process.env.TREZ_HUB_STUDIO_ENABLED = 'true';
  server = http.createServer(createApp({simulatorAuthRequired:true}));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(8080, '127.0.0.1', resolve);
  });

  const adminA = await passwordLogin(bootstrap.username);
  const adminContext = await request('/context', { jar: adminA.jar });
  assert.equal(adminContext.status, 200);
  assert.deepEqual(adminContext.body.subject.roles, ['ADMIN']);
  assert.equal(adminContext.body.subject.preferredLocale, 'es');

  const unknownJar = new CookieJar();
  const unknownCsrf = await issueCsrf(unknownJar);
  const unknown = await request('/auth/login', {
    jar: unknownJar,
    csrf: unknownCsrf,
    method: 'POST',
    body: { username: 'Unknownperson', password: 'Unknownperson' },
  });
  assert.equal(unknown.status, 401);

  const trainer = await createAccount(adminA, accountInputs.trainer);
  const trainee = await createPostulante(trainer.session, accountInputs.postulante);
  const selectedLearner=await request(`/trainer/postulantes/${trainee.identity.id}`,{jar:trainer.session.jar});
  assert.equal(selectedLearner.status,200);
  assert.equal(selectedLearner.body.postulante.canResetPassword, true);
  assert.equal(selectedLearner.body.postulante.username,trainee.identity.username);
  assert.equal(selectedLearner.body.postulante.status,'active');
  assert.equal((await request(`/trainer/postulantes/${trainee.identity.id}`,{jar:trainee.session.jar})).status,403);
  const adminB = await createDirectLocalStaff(accountInputs.adminB, 'adminb');
  const auditor = await createDirectLocalStaff(accountInputs.rrhh, 'rrhh');
  const simulatorRequest=async(path,session,method='GET',body,csrf=true)=>{
    const response=await fetch(`http://localhost:8080/api${path}`,{method,headers:{
      ...(session?{cookie:session.jar.header()}:{}),
      ...(method!=='GET'&&csrf?{origin:clientOrigin,'x-trez-csrf':session?.csrf||'missing'}:{}),
      ...(body?{'content-type':'application/json'}:{}),
    },...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json();return {status:response.status,body:result};
  };
  assert.equal((await simulatorRequest('/trainer/sessions')).status,401);
  assert.equal((await simulatorRequest('/trainer/sessions',trainee.session)).status,403);
  assert.equal((await simulatorRequest('/trainer/sessions',auditor.session)).status,403);
  assert.equal((await simulatorRequest('/sessions/start',trainee.session,'POST',{traineeName:'Forged name'},false)).status,403);
  const simulator=await simulatorRequest('/sessions/start',trainee.session,'POST',{traineeName:'Forged name',durationMinutes:5});
  assert.equal(simulator.status,200,JSON.stringify(simulator.body));simulatorSessionId=simulator.body.session.id;
  assert.equal(simulator.body.session.trainee_name,trainee.identity.displayName);
  assert.equal((await simulatorRequest(`/sessions/${simulatorSessionId}`,trainee.session)).status,200);
  assert.equal((await simulatorRequest(`/sessions/${randomUUID()}`,trainee.session)).status,404);
  assert.equal((await simulatorRequest(`/games/accounts/${randomUUID()}/recharge`,trainer.session,'POST',{amount:1})).status,403);
  assert.equal((await simulatorRequest(`/sessions/${simulatorSessionId}/submit`,trainee.session,'POST',{})).status,200);

  for (const invalidInvitation of [
    {
      firstName: 'Mixed', surname: `${runId}Rrhh`,
      roles: ['rrhh', 'admin'],
      preferredLocale: 'en',
    },
    {
      firstName: 'Spanish', surname: `${runId}Postulante`,
      roles: ['postulante'],
      preferredLocale: 'es',
    },
    {
      firstName: 'Mixed', surname: `${runId}PostulanteAdmin`,
      roles: ['postulante', 'admin'],
      preferredLocale: 'en',
    },
  ]) {
    const rejected = await request('/admin/accounts', {
      jar: adminA.jar,
      csrf: adminA.csrf,
      method: 'POST',
      body: invalidInvitation,
    });
    assert.equal(rejected.status, 403);
    assert.equal(rejected.body.error.code, 'HUB_ROLE_FORBIDDEN');
  }

  const bypass = await request('/admin/accounts', {
    jar: trainee.session.jar,
    csrf: trainee.session.csrf,
    method: 'POST',
    headers: { 'x-browser-role': 'ADMIN' },
    body: { firstName: 'Blocked', surname: 'Person', roles: ['admin'] },
  });
  assert.equal(bypass.status, 403);

  const trainerLearners = await request('/trainer/postulantes', { jar: trainer.session.jar });
  assert.equal(trainerLearners.status, 200);
  assert.deepEqual(trainerLearners.body.postulantes.map((postulante) => postulante.id), [trainee.identity.id]);

  const assessmentSettings = await request('/assessment/settings', { jar: trainer.session.jar });
  assert.equal(assessmentSettings.status, 200, JSON.stringify(assessmentSettings.body));
  assert.equal(assessmentSettings.body.settings.duration_minutes, 30);
  assert.equal(assessmentSettings.body.settings.minimum_operations, 2);
  assert.equal(assessmentSettings.body.settings.maximum_operations, 6);
  assert.equal(assessmentSettings.body.settings.revision, 1);
  const assessmentReport = await request('/assessment/report?settingsRevision=1', { jar: auditor.session.jar });
  assert.equal(assessmentReport.status, 200, JSON.stringify(assessmentReport.body));

  const course = expectData(await supabase.from('hub_courses').select('id').eq('stable_code', 'trez-operator-foundations').single(), 'read course');
  const assignCourse = () => request(`/trainer/postulantes/${trainee.identity.id}/enrolments`, {
    jar: trainer.session.jar,
    csrf: trainer.session.csrf,
    method: 'POST',
    body: { courseId: course.id },
  });
  const enrolment = await assignCourse();
  assert.equal(enrolment.status, 201, JSON.stringify(enrolment.body));
  assert.equal(enrolment.body.enrolment.assigned_by_identity_id, trainer.identity.id);
  const duplicate = await assignCourse();
  assert.equal(duplicate.status, 201, JSON.stringify(duplicate.body));
  assert.equal(duplicate.body.enrolment.existing, true);

  const cohortBody={title:`Auth cohort ${runId}`,courseId:course.id,dueOn:'2026-12-15',learnerIds:[trainee.identity.id],expectedRevision:0,idempotencyKey:`cohort-${runId}`};
  assert.equal((await request('/cohorts')).status,401);
  assert.equal((await request('/cohorts',{jar:trainer.session.jar,method:'POST',body:cohortBody})).status,403);
  assert.equal((await request('/cohorts',{jar:trainee.session.jar,csrf:trainee.session.csrf,method:'POST',body:cohortBody,headers:{'x-browser-role':'TRAINER'}})).status,403);
  const createdCohort=await request('/cohorts',{jar:trainer.session.jar,csrf:trainer.session.csrf,method:'POST',body:cohortBody});
  assert.equal(createdCohort.status,200,JSON.stringify(createdCohort.body));
  const replayCohort=await request('/cohorts',{jar:trainer.session.jar,csrf:trainer.session.csrf,method:'POST',body:cohortBody});
  assert.equal(replayCohort.body.cohort.id,createdCohort.body.cohort.id);
  const ownCohorts=await request('/cohorts',{jar:trainee.session.jar});
  assert.equal(ownCohorts.status,200,JSON.stringify(ownCohorts.body));
  assert.equal(ownCohorts.body.cohorts.find(item=>item.id===createdCohort.body.cohort.id)?.dueOn,'2026-12-15');
  assert.equal(ownCohorts.body.cohorts.find(item=>item.id===createdCohort.body.cohort.id)?.members,null);
  const revisedCohort=await request(`/cohorts/${createdCohort.body.cohort.id}`,{jar:auditor.session.jar,csrf:auditor.session.csrf,method:'POST',body:{...cohortBody,dueOn:null,learnerIds:[],expectedRevision:1,idempotencyKey:`cohort-revise-${runId}`}});
  assert.equal(revisedCohort.status,200,JSON.stringify(revisedCohort.body));
  assert.equal(revisedCohort.body.cohort.revision,2);

  const path = await request('/learning-path', { jar: trainee.session.jar });
  assert.equal(path.status, 200);
  assert.equal(path.body.enrolments.length, 1);
  assert.equal(path.body.enrolments[0].id, enrolment.body.enrolment.id);
  const firstModule = path.body.enrolments[0].modules[0];
  const legacyPointer = {kind:'module', courseId:course.id, moduleId:firstModule.id, activityId:firstModule.activities[0].id};
  const resume = () => request('/learning-resume', {jar:trainee.session.jar});
  const recordResume = body => request('/learning-resume', {method:'PUT', jar:trainee.session.jar, csrf:trainee.session.csrf, body});
  assert.deepEqual((await resume()).body, {target:null});
  assert.equal((await request('/learning-resume', {jar:trainer.session.jar})).status, 403);
  assert.equal((await request('/learning-resume', {method:'PUT', jar:trainee.session.jar, body:legacyPointer})).status, 403);
  assert.equal((await recordResume({...legacyPointer, activityId:randomUUID()})).status, 404);
  assert.equal((await recordResume({...legacyPointer, courseId:randomUUID()})).status, 404);
  assert.equal((await recordResume({...legacyPointer, moduleId:'invalid'})).status, 400);
  assert.equal((await recordResume(legacyPointer)).status, 204);
  assert.deepEqual((await resume()).body.target, legacyPointer);
  for (const [index, activity] of path.body.enrolments[0].modules[0].activities.entries()) {
    const completed = await request(`/activities/${activity.id}/complete`, {
      jar: trainee.session.jar,
      csrf: trainee.session.csrf,
      method: 'POST',
      body: { state: { reviewed: true }, idempotencyKey: `auth-e2e-${runId}-${index}` },
    });
    assert.equal(completed.status, 200, JSON.stringify(completed.body));
  }
  const progressRows = expectData(await supabase.from('hub_module_progress').select('id').eq('enrolment_id', path.body.enrolments[0].id), 'read progress');
  const attempts = expectData(await supabase.from('hub_attempts').select('id, completed_at, retention_until').in('module_progress_id', progressRows.map((row) => row.id)), 'read retention');
  const retained = attempts.find((attempt) => attempt.completed_at);
  assert.ok(retained?.retention_until);
  const retentionYears = (new Date(retained.retention_until) - new Date(retained.completed_at)) / (365.25 * 24 * 60 * 60 * 1000);
  assert.ok(retentionYears > 1.99 && retentionYears < 2.01);

  const legacyFixtures = await createLegacyAuditorFixtures({
    attemptId: retained.id,
    sharedName: trainee.identity.displayName,
  });
  const auditorOverview = await request('/rrhh/overview?limit=100', {
    jar: auditor.session.jar,
  });
  assert.equal(auditorOverview.status, 200, JSON.stringify(auditorOverview.body));
  assert.ok(auditorOverview.body.postulantes.some((row) => row.identity.id === trainee.identity.id));
  const linkedLegacy = auditorOverview.body.legacySimulatorSessions.find(
    (session) => session.id === legacyFixtures.linkedSessionId
  );
  const unlinkedLegacy = auditorOverview.body.legacySimulatorSessions.find(
    (session) => session.id === legacyFixtures.unlinkedSessionId
  );
  assert.equal(linkedLegacy.lineage.status, 'linked');
  assert.equal(unlinkedLegacy.lineage.status, 'unlinked');
  assert.equal(unlinkedLegacy.lineage.reason, 'LEGACY_NAME_ONLY_SESSION');

  const learningRecords = await request(
    `/rrhh/postulantes/${trainee.identity.id}/learning-records?limit=100`,
    { jar: auditor.session.jar }
  );
  assert.equal(learningRecords.status, 200, JSON.stringify(learningRecords.body));
  assert.ok(learningRecords.body.moduleRecords.some(
    (record) => record.module.status === 'completed'
  ));
  assert.ok(learningRecords.body.attempts.some((attempt) => attempt.id === retained.id));

  const attemptEvidence = await request(
    `/rrhh/hub-attempts/${retained.id}?limit=100`,
    { jar: auditor.session.jar }
  );
  assert.equal(attemptEvidence.status, 200, JSON.stringify(attemptEvidence.body));
  const securityArtifact = attemptEvidence.body.artifacts.find(
    (artifact) => artifact.artifactType === 'AUDITOR_SECURITY_FIXTURE'
  );
  assert.equal(securityArtifact.payload.safe, 'retained-artifact-detail');
  assert.equal(JSON.stringify(attemptEvidence.body).includes('artifact-token-secret'), false);

  const simulatorReport = await request(
    `/rrhh/simulator-sessions/${legacyFixtures.linkedSessionId}?limit=100`,
    { jar: auditor.session.jar }
  );
  assert.equal(simulatorReport.status, 200, JSON.stringify(simulatorReport.body));
  assert.equal(simulatorReport.body.operations.length, 1);
  assert.ok(simulatorReport.body.operations[0].failurePoints.length > 0);
  assert.equal(simulatorReport.body.auditLog[0].details.safe, 'retained-action-detail');
  const serializedAuditorReport = JSON.stringify(simulatorReport.body);
  for (const secret of [
    'stored-report-secret',
    'submitted-report-secret',
    'audit-log-secret',
    'audit-log-token',
  ]) {
    assert.equal(serializedAuditorReport.includes(secret), false);
  }

  const nonAuditorRead = await request('/rrhh/overview', { jar: adminA.jar });
  assert.equal(nonAuditorRead.status, 403);
  const auditorMutation = await request('/admin/accounts', {
    jar: auditor.session.jar,
    csrf: auditor.session.csrf,
    method: 'POST',
    body: {
      firstName: 'Rrhh', surname: `${runId}Bypass`,
      roles: ['postulante'],
      preferredLocale: 'en',
    },
  });
  assert.equal(auditorMutation.status, 403);
  const oversizedAuditPage = await request('/rrhh/overview?limit=101', {
    jar: auditor.session.jar,
  });
  assert.equal(oversizedAuditPage.status, 400);

  const sensitiveState = await request(
    `/activities/${path.body.enrolments[0].modules[1].activities[0].id}/complete`,
    {
      jar: trainee.session.jar,
      csrf: trainee.session.csrf,
      method: 'POST',
      body: {
        state: { nested: { newPassword: 'must-not-persist' } },
        idempotencyKey: `sensitive-evidence-${runId}`,
      },
    }
  );
  assert.equal(sensitiveState.status, 400);
  assert.equal(sensitiveState.body.error.code, 'HUB_SENSITIVE_EVIDENCE_REJECTED');

  const activityId = path.body.enrolments[0].modules[0].activities[0].id;
  const draft = await request('/admin/content-versions', {
    jar: adminA.jar,
    csrf: adminA.csrf,
    method: 'POST',
    body: {
      definitionKind: 'activity',
      definitionId: activityId,
      locale: 'es',
      content: { title: 'Contenido administrativo de prueba' },
      changeRationale: 'Verify bilingual administrator workflow',
    },
  });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  const contentVersionId = draft.body.contentVersion.id;
  const submitted = await request(`/admin/content-versions/${contentVersionId}/submit`, {
    jar: adminA.jar,
    csrf: adminA.csrf,
    method: 'POST',
    body: {},
  });
  assert.equal(submitted.status, 200);
  const selfReview = await request(`/admin/content-versions/${contentVersionId}/review`, {
    jar: adminA.jar,
    csrf: adminA.csrf,
    method: 'POST',
    body: { decision: 'approve', rationale: 'Must be rejected' },
  });
  assert.equal(selfReview.status, 409);
  assert.equal(selfReview.body.error.code, 'HUB_SEPARATE_APPROVER_REQUIRED');
  const approved = await request(`/admin/content-versions/${contentVersionId}/review`, {
    jar: adminB.session.jar,
    csrf: adminB.session.csrf,
    method: 'POST',
    body: { decision: 'approve', rationale: 'Independent local verification approval' },
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal(approved.body.contentVersion.status, 'published');

  const postulantePasswordChange = await request('/auth/password', {
    jar: trainee.session.jar,
    csrf: trainee.session.csrf,
    method: 'POST',
    body: { currentPassword: trainee.session.password, newPassword: 'NewLearnerPassword123' },
  });
  assert.equal(postulantePasswordChange.status, 200);

  const reviewer=await createDirectLocalStaff(accountInputs.trainer,'retentionreviewer');
  const notesPath=`/workspace/postulantes/${trainee.identity.id}/notes`;
  const retentionPath=`/workspace/postulantes/${trainee.identity.id}/retention`;
  const staffPost=(session,path,body)=>request(path,{jar:session.jar,csrf:session.csrf,method:'POST',body});
  const studioCourse = randomUUID();
  const studioLesson = randomUUID();
  const studioPath = `/studio/courses/${studioCourse}`;
  const studioDocument = {
    title: 'Day 1 orientation', titleEs: 'Orientación del primer día', bilingual: true,
    modules: [{ id:randomUUID(), title:'Welcome',titleEs:'Bienvenida',lessons:[{
      id:studioLesson,title:'Checklist',titleEs:'Lista',body:'Start here.',bodyEs:'Empieza aquí.',
      question:'Ready?',questionEs:'¿Listo?',options:['Yes','No'],optionsEs:['Sí','No'],answer:0,
    }] }],
  };
  const createdStudio = await staffPost(trainer.session,studioPath,{command:'create',document:studioDocument});
  assert.equal(createdStudio.status,200,JSON.stringify(createdStudio.body));
  const studioRelease=createdStudio.body.releaseId;
  const studioSaved=await staffPost(trainer.session,studioPath,{command:'save',releaseId:studioRelease,revision:1,document:studioDocument,
    audience:{mode:'selected',learnerIds:[trainee.identity.id],cohortIds:[]}});
  assert.equal(studioSaved.status,200,JSON.stringify(studioSaved.body));
  const studioSubmitted=await staffPost(trainer.session,studioPath,{command:'submit',releaseId:studioRelease,revision:studioSaved.body.revision,document:studioDocument});
  assert.equal(studioSubmitted.status,200,JSON.stringify(studioSubmitted.body));
  const studioPublished=await staffPost(adminB.session,studioPath,{command:'approve',releaseId:studioRelease});
  assert.equal(studioPublished.status,200,JSON.stringify(studioPublished.body));
  assert.equal(studioPublished.body.assigned,1);
  const studioLearning=await request(`/studio/learning/${studioRelease}?locale=es`,{jar:trainee.session.jar});
  assert.equal(studioLearning.status,200,JSON.stringify(studioLearning.body));
  assert.equal(studioLearning.body.courses[0].document.title,'Orientación del primer día');
  assert.equal(Object.hasOwn(studioLearning.body.courses[0].document.modules[0].lessons[0],'answer'),false);
  assert.equal((await recordResume({kind:'studio',releaseId:studioRelease,lessonId:randomUUID()})).status,404);
  assert.equal((await recordResume({kind:'studio',releaseId:studioRelease,lessonId:studioLesson})).status,204);
  assert.deepEqual((await request('/learning-resume?locale=es',{jar:trainee.session.jar})).body.target,
    {kind:'studio',releaseId:studioRelease,lessonId:studioLesson,title:'Lista'});
  const studioCompleted=await staffPost(trainee.session,`/studio/learning/${studioRelease}`,{command:'complete',lessonId:studioLesson,choice:0});
  assert.deepEqual(studioCompleted.body,{passed:true,courseComplete:true});
  const afterStudio = (await resume()).body.target;
  assert.equal(afterStudio?.kind, 'module');
  assert.notEqual(afterStudio.activityId, legacyPointer.activityId);
  console.log('Cross-device resume API passed: scope validation, CSRF, locale and advancement after completion.');

  const noteBody={noteId:null,attemptId:null,expectedRevision:0,body:'Private real-Auth disposal fixture',status:'closed',verificationAttemptId:null,idempotencyKey:`${runId}:retention-note`};
  const noteCreated=await staffPost(trainer.session,notesPath,noteBody);assert.equal(noteCreated.status,200,JSON.stringify(noteCreated.body));
  const disposedNoteId=noteCreated.body.note.id;
  const ageNote=id=>{assert.match(id,/^[0-9a-f-]{36}$/);const result=spawnSync('docker',['exec','-i',databaseContainer,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{input:`BEGIN;SET LOCAL session_replication_role=replica;UPDATE hub_coaching_notes SET created_at=now()-interval '3 years',retention_until=now()-interval '1 year' WHERE id='${id}';UPDATE hub_coaching_note_revisions SET created_at=now()-interval '3 years' WHERE note_id='${id}';COMMIT;`,encoding:'utf8',windowsHide:true});assert.equal(result.status,0,result.stderr);};
  ageNote(disposedNoteId);
  assert.equal((await request(retentionPath)).status,401);
  for(const session of [adminA,trainee.session])assert.equal((await request(retentionPath,{jar:session.jar})).status,403);
  assert.equal((await request(retentionPath,{jar:auditor.session.jar})).status,200);
  const disposalBody={command:'request',targetId:disposedNoteId,reason:'Closed and beyond the retention window',idempotencyKey:`${runId}:retention-request`};
  assert.equal((await request(retentionPath,{jar:trainer.session.jar,method:'POST',body:disposalBody})).status,403);
  assert.equal((await staffPost(auditor.session,retentionPath,disposalBody)).status,403);
  const requested=await staffPost(trainer.session,retentionPath,disposalBody);assert.equal(requested.status,200,JSON.stringify(requested.body));
  const approvalBody={command:'approve',targetId:requested.body.id,reason:'Independent review confirms eligibility',idempotencyKey:`${runId}:retention-approve`};
  assert.equal((await staffPost(trainer.session,retentionPath,approvalBody)).status,409);
  const approval=await staffPost(reviewer.session,retentionPath,approvalBody);assert.equal(approval.status,200,JSON.stringify(approval.body));assert.equal(approval.body.status,'disposed');
  assert.deepEqual((await staffPost(reviewer.session,retentionPath,approvalBody)).body,approval.body);
  assert.equal((await staffPost(trainer.session,notesPath,noteBody)).status,410);
  assert.equal((await request(notesPath,{jar:trainer.session.jar})).body.notes.some(row=>row.id===disposedNoteId),false);
  // A real concurrent revision and approval serialize on the learner. Either
  // the revision protects the note, or disposal prevents that stale edit.
  const racingBody={...noteBody,idempotencyKey:`${runId}:retention-race-root`};
  const racing=await staffPost(trainer.session,notesPath,racingBody);assert.equal(racing.status,200);ageNote(racing.body.note.id);
  const raceRequest=await staffPost(trainer.session,retentionPath,{...disposalBody,targetId:racing.body.note.id,idempotencyKey:`${runId}:retention-race-request`});assert.equal(raceRequest.status,200);
  const [editRace,disposeRace]=await Promise.all([
    staffPost(trainer.session,notesPath,{...racingBody,noteId:racing.body.note.id,expectedRevision:1,body:'A new revision must remain protected',idempotencyKey:`${runId}:retention-race-edit`}),
    staffPost(reviewer.session,retentionPath,{...approvalBody,targetId:raceRequest.body.id,idempotencyKey:`${runId}:retention-race-approve`}),
  ]);
  if(disposeRace.status===200)assert.equal(editRace.status,404);else{assert.equal(disposeRace.status,409);assert.equal(editRace.status,200);}
  console.log('Real local Auth coaching retention passed: role/CSRF denial, independent approval, exact retry, disposed-text replay denial and concurrent edit/disposal safety.');

  const changedTrainerPassword = `${trainer.identity.username}Changed`;
  const trainerPasswordChange = await request('/auth/password', {
    jar: trainer.session.jar,
    csrf: trainer.session.csrf,
    method: 'POST',
    body: { currentPassword: trainer.session.password, newPassword: changedTrainerPassword },
  });
  assert.equal(trainerPasswordChange.status, 200, JSON.stringify(trainerPasswordChange.body));
  const resetTrainerPassword = await request(`/admin/identities/${trainer.identity.id}/password-reset`, {
    jar: adminA.jar,
    csrf: adminA.csrf,
    method: 'POST',
    body: {},
  });
  assert.equal(resetTrainerPassword.status, 200, JSON.stringify(resetTrainerPassword.body));
  assert.equal(resetTrainerPassword.headers.get('cache-control'), 'no-store');
  assert.match(resetTrainerPassword.body.recoveryCode,/^[A-Za-z0-9_-]{24}$/);
  assert.equal((await request('/context',{jar:trainer.session.jar})).status,401);
  async function redeemRecovery(username,code) {
    const jar=new CookieJar();
    const csrf=await issueCsrf(jar);
    const newPassword='Recovery-fixture-'+randomUUID();
    const body={username,code,newPassword};
    const result=await request('/auth/recover',{jar,csrf,method:'POST',body});
    assert.equal(result.status,200,JSON.stringify(result.body));
    assert.equal((await request('/auth/recover',{jar,csrf,method:'POST',body})).status,400);
    return passwordLogin(username,newPassword);
  }
  const trainerAfterReset=await redeemRecovery(trainer.identity.username,resetTrainerPassword.body.recoveryCode);
  assert.equal((await request('/context',{jar:trainerAfterReset.jar})).status,200);

  const learnerResetPath = `/admin/identities/${trainee.identity.id}/password-reset`;
  assert.equal((await staffPost(trainerAfterReset,learnerResetPath,{})).status,403);
  const trainerLearnerResetPath = `/staff/postulantes/${trainee.identity.id}/password-reset`;
  assert.equal((await staffPost(trainee.session,trainerLearnerResetPath,{})).status,403);
  const revokedGrant = await request(`/admin/trainers/${trainer.identity.id}/postulantes/${trainee.identity.id}`, {
    jar: adminA.jar, csrf: adminA.csrf, method: 'DELETE',
  });
  assert.equal(revokedGrant.status, 200);
  for (const id of [bootstrap.identityId,trainer.identity.id]) {
    assert.equal((await staffPost(trainerAfterReset,`/staff/postulantes/${id}/password-reset`,{})).status,404);
    assert.equal((await staffPost(auditor.session,`/staff/postulantes/${id}/password-reset`,{})).status,404);
  }
  const resetByTrainer=await staffPost(trainerAfterReset,trainerLearnerResetPath,{});
  assert.equal(resetByTrainer.status,200,JSON.stringify(resetByTrainer.body));
  const resetByHr=await staffPost(auditor.session,trainerLearnerResetPath,{});
  assert.equal(resetByHr.status,200,JSON.stringify(resetByHr.body));
  assert.notEqual(resetByTrainer.body.recoveryCode,resetByHr.body.recoveryCode);
  const oldRefresh=new CookieJar();
  oldRefresh.cookies.set('trez_hub_refresh',trainee.session.jar.cookies.get('trez_hub_refresh'));
  assert.equal((await request('/context',{jar:trainee.session.jar})).status,401);
  assert.equal((await request('/context',{jar:oldRefresh})).status,401);
  const preRecovery=new CookieJar();
  const recoveryCsrf=await issueCsrf(preRecovery);
  assert.equal((await request('/auth/login',{jar:preRecovery,csrf:recoveryCsrf,method:'POST',
    body:{username:trainee.identity.username,password:'NewLearnerPassword123'}})).status,401);
  assert.equal((await request('/auth/recover',{jar:preRecovery,csrf:recoveryCsrf,method:'POST',
    body:{username:trainee.identity.username,code:resetByTrainer.body.recoveryCode,newPassword:'New-fixture-'+randomUUID()}})).status,400);
  const learnerAfterReset=await redeemRecovery(trainee.identity.username,resetByHr.body.recoveryCode);

  const deactivated = await request(`/admin/identities/${trainer.identity.id}/deactivate`, {
    jar: adminA.jar,
    csrf: adminA.csrf,
    method: 'POST',
    body: {},
  });
  assert.equal(deactivated.status, 200);
  const blockedTrainer = await request('/context', { jar: trainerAfterReset.jar });
  assert.equal(blockedTrainer.status, 403);
  const resetInactiveTrainer = await request(`/admin/identities/${trainer.identity.id}/password-reset`, {
    jar: adminA.jar, csrf: adminA.csrf, method: 'POST', body: {},
  });
  assert.equal(resetInactiveTrainer.status, 404);
  const inactiveJar = new CookieJar();
  const inactiveLogin = await request('/auth/login', {
    jar: inactiveJar, csrf: await issueCsrf(inactiveJar), method: 'POST',
    body: { username: trainer.identity.username, password: trainerAfterReset.password },
  });
  assert.equal(inactiveLogin.status, 401);

  const logout = await request('/auth/logout', {
    jar: learnerAfterReset.jar,
    csrf: learnerAfterReset.csrf,
    method: 'POST',
    body: {},
  });
  assert.equal(logout.status, 204);
  const afterLogout = await request('/context', { jar: learnerAfterReset.jar });
  assert.equal(afterLogout.status, 401);

  const adminSelfReset = await request(`/admin/identities/${bootstrap.identityId}/password-reset`, {
    jar: adminA.jar, csrf: adminA.csrf, method: 'POST', body: {},
  });
  assert.equal(adminSelfReset.status, 409);

  console.log('Local Supabase Auth verification passed: username/password login, HTTP-only JWT cookies, CSRF, generated usernames, exclusive roles, locale policy, global TRAINER/RRHH Postulante visibility, assessment defaults/reporting, staff password controls, course assignment, retention, two-person publishing, read-only RRHH evidence reporting with redaction and explicit lineage, deactivation, and logout.');
} finally {
  if(simulatorSessionId)GameMaster.stopSession(simulatorSessionId);
  if (server) await new Promise((resolve) => server.close(() => resolve()));
  await cleanupDatabase();
  await cleanupAuthUsers();
  const identities = expectData(await supabase.from('hub_identities').select('id').like('username', `${usernamePrefix}%`), 'verify identity cleanup');
  assert.equal(identities.length, 0);
  const users = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (users.error) throw users.error;
  assert.equal(users.data.users.filter((user) => user.email?.startsWith(usernamePrefix.toLowerCase())).length, 0);
  const legacySessions = expectData(
    await supabase.from('trainee_sessions').select('id').or(
      `trainee_name.like.${legacySessionPrefix}%,trainee_name.eq.${accountInputs.postulante.firstName} ${accountInputs.postulante.surname}`
    ),
    'verify auditor legacy-session cleanup'
  );
  assert.equal(legacySessions.length, 0);
}
