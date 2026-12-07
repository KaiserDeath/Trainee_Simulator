import { HubError } from './HubError.js';

// Positive results can be cached because the deployment retains additive migrations.
export function hubMigrationCapability(client, column) {
  let ready = false;
  return async () => {
    if (ready) return true;
    const { error } = await client.from('hub_identities').select(column).limit(0);
    if (!error) {
      ready = true;
      return true;
    }
    if (['42703', 'PGRST204'].includes(error.code) && String(error.message).includes(column)) {
      return false;
    }
    throw new HubError(503, 'HUB_SCHEMA_UNAVAILABLE', 'Training Hub is temporarily unavailable.');
  };
}
