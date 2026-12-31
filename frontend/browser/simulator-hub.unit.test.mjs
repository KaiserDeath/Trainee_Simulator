import test from 'node:test';
import assert from 'node:assert/strict';
import {learnerHref, simulatorHref, simulatorRoute} from '../src/components/hub/simulatorRoute.js';
import {sameSettings, settingsDraft, validateSettings} from '../src/domain/simulatorSettings.js';
import {sessionGroupKey, sessionPersonName} from '../src/domain/trainerSessions.js';

test('simulator links round-trip and leave other Hub sections alone', () => {
  for (const [section, id] of [['trainees'], ['statistics'], ['settings'], ['trainees', 'a/b ?c']]) {
    assert.deepEqual(simulatorRoute(simulatorHref(section, id).replace('#hub-', '')), {section, sessionId: id || null});
  }
  for (const section of ['', 'reports', 'simulatorx', 'simulator/other', 'detail/a/simulator']) assert.equal(simulatorRoute(section), null);
  assert.deepEqual(simulatorRoute('simulator/session/%zz'), {section: 'trainees', sessionId: null});
  assert.equal(learnerHref('a/b', 'coaching'), '#hub-detail/a%2Fb/coaching');
});

test('settings reject what the server rejects, including cleared fields', () => {
  const saved = {sessionTimeoutMinutes: 30, minOpm: 2, maxOpm: 4};
  assert.equal(sameSettings(settingsDraft(saved), saved), true);
  assert.equal(validateSettings({...settingsDraft(saved), minOpm: '0', maxOpm: '0'}).valid, true);
  assert.deepEqual(Object.keys(validateSettings({sessionTimeoutMinutes: '', minOpm: '', maxOpm: '-1'}).errors), ['sessionTimeoutMinutes', 'minOpm', 'maxOpm']);
  assert.deepEqual(Object.keys(validateSettings({...settingsDraft(saved), sessionTimeoutMinutes: '0'}).errors), ['sessionTimeoutMinutes']);
  assert.deepEqual(Object.keys(validateSettings({...settingsDraft(saved), minOpm: '5'}).errors), ['maxOpm']);
});

test('an account and an entered name never share a history', () => {
  const linked = {trainee_name: 'Ada', learner: {id: '1', displayName: 'Ada Learner'}};
  assert.notEqual(sessionGroupKey(linked), sessionGroupKey({trainee_name: 'Ada', learner: null}));
  assert.notEqual(sessionGroupKey(linked), sessionGroupKey({...linked, learner: {id: '2'}}));
  assert.equal(sessionPersonName(linked), 'Ada Learner');
  assert.equal(sessionPersonName({}), 'Unknown Trainee');
});
