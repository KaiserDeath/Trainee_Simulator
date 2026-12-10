import {
  MOVEMENT_TYPES
} from './scoringService.js';

export const MAX_CANCELLATION_REASON_LENGTH = 1000;

export const PENDING_RECONCILIATION =
  'PENDING_RECONCILIATION';

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

export function isPendingReconciliation(operation) {
  return (
    operation?.movement_scenario ===
    PENDING_RECONCILIATION
  );
}

// A movement the bot tried but could not confirm. The trainee never operates
// it from Pending; they only answer "It did apply" / "It did not apply" from the
// Needs reconciliation tab, and the answer settles it.
export function assertReconciliationAnswer({
  operation,
  requestData = {}
}) {
  const isAnswer =
    requestData.reconciliation === true;

  if (isPendingReconciliation(operation) === isAnswer) {
    return;
  }

  const error = new Error(
    isAnswer
      ? 'This movement is not pending reconciliation'
      : 'Pending reconciliation: answer it from Needs reconciliation, do not operate it'
  );
  error.statusCode = 409;
  error.code = 'PENDING_RECONCILIATION';
  throw error;
}

function formatCredits(value) {
  return Number(value || 0).toFixed(2);
}

// The failed balance read is unavailable. The game history holds the evidence.
export function buildReconciliationMessage(operation) {
  const before =
    Number(operation.game_balance_at_request || 0);
  const amount = Number(operation.amount || 0);
  const isAdd = operation.type === 'ADD CREDITS';
  const expected = isAdd
    ? before + amount
    : Math.max(before - amount, 0);

  const key = isAdd
    ? 'The bot could not verify the balance. Check the game transaction history for this movement before answering. Balance before: {0}. Expected after: at least {1}. Movement amount: {2}.'
    : 'The bot could not verify the balance. Check the game transaction history for this movement before answering. Balance before: {0}. Expected after: at most {1}. Movement amount: {2}.';
  return { key, args: [formatCredits(before), formatCredits(expected), formatCredits(amount)] };
}

export function buildReconciliationNote(operation) {
  const { key, args } = buildReconciliationMessage(operation);
  return key.replace(/\{(\d+)\}/g, (_, index) => args[Number(index)]);
}

export function getMovementCancellationReason({
  operation,
  action,
  requestData = {}
}) {
  const requiresReason =
    MOVEMENT_TYPES.includes(operation.type) &&
    (
      action === 'CANCELLED' ||
      isPendingReconciliation(operation)
    );

  if (!requiresReason) {
    return null;
  }

  const reason = String(
    requestData.cancellationReason ?? ''
  ).trim();

  if (!reason) {
    throw badRequest(
      isPendingReconciliation(operation)
        ? 'A reason is required to reconcile a movement'
        : 'Cancellation reason is required for credit movements'
    );
  }

  if (
    reason.length >
    MAX_CANCELLATION_REASON_LENGTH
  ) {
    throw badRequest(
      `Cancellation reason must be ${MAX_CANCELLATION_REASON_LENGTH} characters or fewer`
    );
  }

  return reason;
}
