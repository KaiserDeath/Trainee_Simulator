// Identity comes only from the explicit hub_simulator_sessions link written by
// the server at session start. An entered trainee name is never matched to an
// account; sessions without a link stay `learner: null`.
const LINKED = '*, hub_simulator_sessions(hub_identities(id, display_name))';
const LINKED_TO_LEARNER = '*, hub_simulator_sessions!inner(identity_id, hub_identities(id, display_name))';
// PostgREST/PostgreSQL codes for a prototype database without the link table.
const MISSING_RELATION = new Set(['PGRST200', 'PGRST205', '42P01']);

const first = value => Array.isArray(value) ? value[0] : value;

export function toTrainerSession({ hub_simulator_sessions: link, ...session }) {
  const identity = first(first(link)?.hub_identities);
  return {
    ...session,
    learner: identity ? { id: identity.id, displayName: identity.display_name || null } : null
  };
}

export async function listTrainerSessions(client, { learnerId } = {}) {
  const read = columns => {
    let query = client.from('trainee_sessions').select(columns);
    if (learnerId) query = query.eq('hub_simulator_sessions.identity_id', learnerId);
    return query.order('started_at', { ascending: false });
  };
  const linked = await read(learnerId ? LINKED_TO_LEARNER : LINKED);
  if (!linked.error) return linked.data.map(toTrainerSession);
  if (!MISSING_RELATION.has(linked.error.code)) throw linked.error;
  // Without links there is no evidence that any session belongs to this learner.
  if (learnerId) return [];
  const { data, error } = await client.from('trainee_sessions').select('*').order('started_at', { ascending: false });
  if (error) throw error;
  return data.map(toTrainerSession);
}
