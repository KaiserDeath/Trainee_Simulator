import { GOLDEN_DRAGON_GAME }
  from './createAccountGrading.js';
import { GAME_HISTORY_TABLE }
  from './historyStores.js';

// Orion Stars and Vblink accounts start with a known password, so typing the
// current one is not proof of a reset: the game history must show one made for
// this account after the request. Golden Dragon is exempt because about half of
// its requests need no reset; when one does, the stored password carries a
// prefix that only Reset → OK removes, and the password check catches it.
export async function hasRequiredPasswordReset({
  client,
  operation
}) {
  const game =
    operation.game_account?.game ||
    operation.game;

  if (game === GOLDEN_DRAGON_GAME) {
    return true;
  }

  if (
    !operation.game_account_id ||
    !operation.created_at
  ) {
    return false;
  }

  const { data, error } = await client
    .from(GAME_HISTORY_TABLE)
    .select('id')
    .eq('session_id', operation.session_id)
    .eq('game_account_id', operation.game_account_id)
    .eq('type', 'GAME RESET PASSWORD')
    .gte('created_at', operation.created_at)
    .limit(1);

  if (error) {
    throw error;
  }

  return data.length > 0;
}
