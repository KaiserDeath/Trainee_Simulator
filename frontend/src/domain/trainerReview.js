// Presentation contract v1. These projections never alter recorded scores.
export const EXPLANATION_VERSION = 1;
const catalog = {
  Operation: ['terminal-action', 'Terminal action differs', 'Compare the recorded terminal decision with the expected decision.'],
  'Game amount': ['game-amount', 'Game amount differs', 'Verify the account and exact requested credits before accepting a transaction.'],
  'Game action': ['game-action-evidence', 'Matching game action unavailable', 'Inspect the game evidence. For reconciliation, verify the existing movement; never execute it again.'],
  'Game ID': ['account-id', 'Account ID differs', 'Verify the requested account ID against the recorded account.'],
  Kiosk: ['kiosk', 'Kiosk differs', 'Verify the requested kiosk.'],
  Balance: ['balance-evidence', 'Balance check differs', 'Verify the recorded balance and refresh evidence.'],
  Password: ['password-evidence', 'Password check differs', 'Review the redacted password-match check.'],
  'Backoffice password': ['backoffice-password-evidence', 'Backoffice password check differs', 'Review the redacted password-match check.'],
  'Customer reservation': ['reservation-evidence', 'Reservation check differs', 'Review the recorded reservation state.'],
  'Mobile ID and Mobile Password': ['account-creation-evidence', 'Account creation check differs', 'Verify account creation evidence and the requested account.'],
  'Game ID and password': ['account-creation-evidence', 'Account creation check differs', 'Verify account creation evidence and the requested account.']
};
export const requirements = (op) => op.validationRequirements || op.validation_requirements || [];
export const sentResult = (op) => op.sentResult || op.sent_result || op.status || 'UNKNOWN';
export function reviewResult(op) {
  if (String(sentResult(op)).toUpperCase() === 'PENDING') return 'Pending';
  if (!['APPROVED', 'CANCELLED'].includes(String(sentResult(op)).toUpperCase())) return 'Unverified';
  const checks = requirements(op);
  if (!checks.length || checks.some((check) => typeof check.ok !== 'boolean' || check.sent == null || check.sent === '' || check.expected == null || check.expected === '' || /missing|unknown|no match|not updated/i.test(String(check.sent)))) return 'Unverified';
  return checks.every((check) => check.ok) ? 'Correct' : 'Incorrect';
}
const passwordOutcomes = ['Match', 'No match', 'Updated', 'Not updated', 'Matches submitted value', 'Matches', 'Provided', 'Missing'];
const sourceText = (key, args = []) => key.replace(/\{(\d+)\}/g, (_, index) => args[Number(index)] ?? '');

export function requirementValue(value, label, t = sourceText) {
  if (value == null || value === '') return t('Not recorded');
  if (/password/i.test(label)) return passwordOutcomes.includes(String(value)) ? t(value) : t('Redacted');
  if (typeof value === 'number' && /amount|balance/i.test(label)) return t('{0} credits', [value]);
  if (['Operation', 'Game action', 'Recorded scorer verdict'].includes(label)) return t(String(value));
  return String(value);
}
export function explain(check, t = sourceText) {
  const entry = catalog[check.label];
  return {
    code: entry?.[0] || 'unsupported-check', version: EXPLANATION_VERSION,
    title: check.ok === true ? t('{0}: check passed', [t(check.label)]) : entry ? t(entry[1]) : t('{0}: inspect evidence', [t(check.label)]),
    instruction: t(entry?.[2] || 'Inspect the structured evidence; no supported corrective procedure is available.'),
    explanation: t('Report check: expected {0}; recorded {1}.', [
      requirementValue(check.expected, check.label, t),
      requirementValue(check.sent, check.label, t),
    ]),
  };
}
export function duration(seconds) {
  if (seconds == null || seconds === '' || !Number.isFinite(Number(seconds))) return 'Not recorded';
  return `${Math.max(0, Math.round(Number(seconds)))}s`;
}
