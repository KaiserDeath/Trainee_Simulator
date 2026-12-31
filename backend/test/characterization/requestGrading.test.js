import assert from 'node:assert/strict';
import test from 'node:test';

process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-characterization-only';

const { supabase } = await import('../../src/config/supabase.js');
const { processOperation } = await import('../../src/services/operationService.js');

const REQUESTED_AT = '2026-12-30T15:00:00.000Z';
const AFTER = '2026-12-30T15:02:00.000Z';
const BEFORE = '2026-12-30T14:58:00.000Z';
const KIOSKS = { 'Orion Stars': 'OrionStars', Vblink: 'Vblink', 'Golden Dragon': 'GoldenDragon' };

const reset = (overrides = {}) => ({
  id: 'reset-1', session_id: 'session-1', game_account_id: 'account-1',
  type: 'GAME RESET PASSWORD', created_at: AFTER, ...overrides
});

/** Submits one answer through the real service; every query runs against these rows. */
async function submit({ operation, answer, history = [], accounts = [] }) {
  const tables = {
    trainee_sessions: [{ id: 'session-1', status: 'active' }],
    sandbox_operations: [{
      id: 'operation-1', session_id: 'session-1', customer_id: 'customer-1',
      status: 'PENDING', created_at: REQUESTED_AT, ...operation
    }],
    sandbox_game_accounts: accounts,
    sandbox_game_history: history,
    sandbox_transaction_history: [],
    trainee_action_logs: []
  };
  const original = supabase.from;
  supabase.from = table => {
    assert.ok(tables[table], `unexpected query: ${table}`);
    const filters = [];
    let changes = null;
    const run = () => {
      const rows = tables[table].filter(row => filters.every(matches => matches(row)));
      if (changes) rows.forEach(row => Object.assign(row, changes));
      return structuredClone(rows);
    };
    const one = () => Promise.resolve({ data: run()[0] ?? null, error: null });
    const query = {
      select: () => query, order: () => query, limit: () => query,
      eq(field, value) { filters.push(row => row[field] === value); return query; },
      gte(field, value) { filters.push(row => Date.parse(row[field]) >= Date.parse(value)); return query; },
      update(values) { changes = values; return query; },
      insert(row) { tables[table].push(row); return Promise.resolve({ error: null }); },
      single: one, maybeSingle: one,
      then: (resolve, reject) => Promise.resolve({ data: run(), error: null }).then(resolve, reject)
    };
    return query;
  };
  try {
    const result = await processOperation('operation-1', {
      action: 'APPROVED', traineeName: 'Trainee', requestData: answer
    });
    // The verdict returned is the one stored for the score and the trainer's report.
    assert.equal(tables.sandbox_operations[0].is_correct, result.isCorrect);
    assert.equal(tables.sandbox_operations[0].status, 'APPROVED');
    return result.isCorrect;
  } finally {
    supabase.from = original;
  }
}

const submitReset = (game, { password = '123456', answer = {}, history = [] } = {}) => submit({
  operation: {
    type: 'RESET PASSWORD', game, game_account_id: 'account-1',
    game_account: { game, game_username: 'player-1', password, balance: 100 }
  },
  answer: { gameId: 'player-1', newPassword: password, kiosk: KIOSKS[game], ...answer },
  history
});

for (const game of ['Orion Stars', 'Vblink']) {
  test(`${game}: the starting password is not accepted without a reset`, async () => {
    assert.equal(await submitReset(game), false);
  });

  test(`${game}: a reset made after the request is correct, whatever password it sets`, async () => {
    assert.equal(await submitReset(game, { history: [reset()] }), true);
    assert.equal(await submitReset(game, { password: 'new-pass-1', history: [reset()] }), true);
    assert.equal(await submitReset(game, { history: [reset({ created_at: REQUESTED_AT })] }), true);
  });

  test(`${game}: a reset that does not answer this request is not accepted`, async () => {
    for (const other of [
      { created_at: BEFORE },
      { game_account_id: 'account-2' },
      { session_id: 'session-2' },
      { type: 'GAME ADD CREDITS' }
    ]) {
      assert.equal(await submitReset(game, { history: [reset(other)] }), false, JSON.stringify(other));
    }
  });

  test(`${game}: a real reset still needs the right password and kiosk`, async () => {
    for (const answer of [{ newPassword: 'other' }, { kiosk: 'GoldenDragon' }, { gameId: 'player-2' }]) {
      assert.equal(await submitReset(game, { answer, history: [reset()] }), false, JSON.stringify(answer));
    }
  });
}

test('Golden Dragon: a request whose password was not changed needs no reset', async () => {
  assert.equal(await submitReset('Golden Dragon', { password: 'gd9281' }), true);
});

test('Golden Dragon: a changed password is not accepted until it is reset', async () => {
  assert.equal(await submitReset('Golden Dragon', {
    password: 'CHANGED:gd9281', answer: { newPassword: 'gd9281' }
  }), false);
});

for (const [game, kiosk] of Object.entries(KIOSKS)) {
  test(`${game}: a created account is only correct with its own kiosk`, async () => {
    const create = submitted => submit({
      operation: { type: 'CREATE ACCOUNT', game, game_account: null },
      answer: { gameId: 'new-player', newPassword: 'pass-1', kiosk: submitted },
      accounts: [{
        id: 'account-9', session_id: 'session-1', customer_id: 'customer-1', game,
        game_username: 'new-player', password: 'pass-1', created_at: AFTER
      }]
    });
    assert.equal(await create(kiosk), true);
    for (const wrong of Object.values(KIOSKS).filter(value => value !== kiosk)) {
      assert.equal(await create(wrong), false, wrong);
    }
  });
}
