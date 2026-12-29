import assert from 'node:assert/strict';
import test from 'node:test';
import { listTrainerSessions } from '../../src/services/trainerSessionDirectory.js';

function fixture(respond) {
  const queries = [];
  return {
    queries,
    from(table) {
      const query = { table, filters: [] };
      queries.push(query);
      return {
        select(columns) { query.columns = columns; return this; },
        eq(field, value) { query.filters.push([field, value]); return this; },
        order(field, options) { query.order = [field, options]; return this; },
        then(resolve, reject) { return Promise.resolve(respond(query)).then(resolve, reject); },
      };
    },
  };
}

test('sessions expose only explicit account links and never infer one from the entered name', async () => {
  const client = fixture(() => ({ data: [
    { id: 'one', trainee_name: 'Ada', hub_simulator_sessions: { hub_identities: { id: 'learner', display_name: 'Ada Learner' } } },
    { id: 'two', trainee_name: 'Ada', hub_simulator_sessions: [{ hub_identities: [{ id: 'learner', display_name: null }] }] },
    { id: 'three', trainee_name: 'Ada Learner', hub_simulator_sessions: null },
  ] }));
  assert.deepEqual(await listTrainerSessions(client), [
    { id: 'one', trainee_name: 'Ada', learner: { id: 'learner', displayName: 'Ada Learner' } },
    { id: 'two', trainee_name: 'Ada', learner: { id: 'learner', displayName: null } },
    { id: 'three', trainee_name: 'Ada Learner', learner: null },
  ]);
});

test('a learner filter requires a matching link', async () => {
  const client = fixture(() => ({ data: [] }));
  await listTrainerSessions(client, { learnerId: 'learner' });
  assert.match(client.queries[0].columns, /hub_simulator_sessions!inner/);
  assert.deepEqual(client.queries[0].filters, [['hub_simulator_sessions.identity_id', 'learner']]);
});

test('a prototype database without links keeps the directory but claims no learner sessions', async () => {
  const client = fixture(query => query.columns === '*'
    ? { data: [{ id: 'one', trainee_name: 'Ada' }] }
    : { error: { code: 'PGRST200' } });
  assert.deepEqual(await listTrainerSessions(client), [{ id: 'one', trainee_name: 'Ada', learner: null }]);
  assert.deepEqual(await listTrainerSessions(client, { learnerId: 'learner' }), []);
});

test('other database failures are reported instead of hiding account links', async () => {
  await assert.rejects(listTrainerSessions(fixture(() => ({ error: { code: '57014' } }))), { code: '57014' });
});
