import assert from 'node:assert/strict';
import test from 'node:test';
import { hubMigrationCapability } from '../../src/hub/hubMigrationCapability.js';

test('a deployment can use the previous schema until the recovery migration appears', async () => {
  let calls = 0;
  const client = { from: () => ({ select: () => ({ limit: async () => ({
    error: ++calls === 1 ? { code: '42703', message: 'column hub_identities.recovery_generation does not exist' } : null,
  }) }) }) };
  const ready = hubMigrationCapability(client, 'recovery_generation');
  assert.equal(await ready(), false);
  assert.equal(await ready(), true);
  assert.equal(await ready(), true);
  assert.equal(calls, 2);
});

test('database failures do not bypass session enforcement', async () => {
  const client = { from: () => ({ select: () => ({ limit: async () => ({
    error: { code: '42501', message: 'Permission denied for recovery_generation' },
  }) }) }) };
  await assert.rejects(hubMigrationCapability(client, 'recovery_generation')(),
    error => error.code === 'HUB_SCHEMA_UNAVAILABLE');
});
