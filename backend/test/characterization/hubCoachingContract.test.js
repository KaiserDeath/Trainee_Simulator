import test from 'node:test';
import assert from 'node:assert/strict';
import { createHubWorkspaceService } from '../../src/hub/hubWorkspaceService.js';

const learnerId = '10000000-0000-4000-8000-000000000001';
const identity = {subjectId: 'synthetic-trainer'};
const command = {noteId: null, attemptId: '', expectedRevision: 0, body: ' Review evidence ', status: 'open', verificationAttemptId: '', idempotencyKey: 'synthetic-fixed-command'};

test('coaching service forwards a stable command and returns the write acknowledgement without a history read', async () => {
  const calls = [];
  const acknowledgement = {note: {id: 'synthetic-note'}, revision: {revision: 1, body: 'Review evidence'}};
  const service = createHubWorkspaceService({client: {
    rpc: async (name, args) => { calls.push({name, args}); return {data: name === 'hub_require_active_role' ? 'actor' : acknowledgement}; },
    from: () => { throw new Error('A confirmed write must not depend on history retrieval'); },
  }});
  assert.deepEqual(await service.saveNote(identity, learnerId, command), acknowledgement);
  assert.deepEqual(await service.saveNote(identity, learnerId, command), acknowledgement);
  const writes = calls.filter(call => call.name === 'hub_save_coaching_note');
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0], writes[1]);
  assert.deepEqual(writes[0].args, {
    p_external_subject: identity.subjectId, p_learner_id: learnerId,
    p_note_id: null, p_attempt_id: null, p_expected_revision: 0,
    p_body: 'Review evidence', p_status: 'open', p_verification_attempt_id: null,
    p_idempotency_key: command.idempotencyKey,
  });
});

for (const code of ['HUB_REVISION_CONFLICT', 'HUB_IDEMPOTENCY_CONFLICT']) {
  test(`coaching service preserves ${code} as an explicit 409`, async () => {
    const service = createHubWorkspaceService({client: {rpc: async name => name === 'hub_require_active_role'
      ? {data: 'actor'} : {error: {message: code}}}});
    await assert.rejects(service.saveNote(identity, learnerId, command), error => error.statusCode === 409 && error.code === code);
  });
}
