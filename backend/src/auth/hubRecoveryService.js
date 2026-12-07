import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HubError } from '../hub/HubError.js';
import { workspaceUuid } from '../hub/hubWorkspaceService.js';
import { hubMigrationCapability } from '../hub/hubMigrationCapability.js';

const unavailable = () => new HubError(503, 'HUB_RECOVERY_UNAVAILABLE', 'Password recovery is temporarily unavailable.');
const invalidCode = () => new HubError(400, 'HUB_RECOVERY_INVALID', 'The recovery code is invalid or expired.');
const digest = value => createHash('sha256').update(value).digest('hex');

function sessionId(token, subject) {
  try {
    // The caller has already authenticated the token with Supabase.
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (claims.sub !== subject) return null;
    return workspaceUuid(claims.session_id);
  } catch {
    return null;
  }
}

export function createHubRecoveryService({ client }) {
  const isAvailable = hubMigrationCapability(client, 'recovery_generation');
  async function rpc(name, params) {
    const { data, error } = await client.rpc(name, params);
    if (!error) return data;
    const known = [
      ['HUB_OBJECT_NOT_FOUND', 404, 'The account was not found.'],
      ['HUB_ACCESS_DENIED', 403, 'This account is outside your support scope.'],
      ['HUB_RECOVERY_OUT_OF_SCOPE', 404, 'This account is outside your support scope.'],
      ['HUB_RECOVERY_USE_ACCOUNT', 409, 'Change your own password in My account.'],
      ['HUB_PASSWORD_RESET_UNAVAILABLE', 409, 'This account does not have a Hub sign-in.'],
      ['HUB_RECOVERY_BUSY', 409, 'A password update is in progress. Try again shortly.'],
    ].find(([code]) => error.message?.includes(code));
    if (known) throw new HubError(known[1], known[0], known[2]);
    throw unavailable();
  }

  return Object.freeze({
    isAvailable,
    async prepareSignIn(username) {
      const result = await client.from('hub_identities')
        .select('id, recovery_generation, recovery_pending')
        .ilike('username', username).eq('status', 'active').maybeSingle();
      if (result.error) throw unavailable();
      return result.data?.recovery_pending === false ? result.data : null;
    },

    bindSession(identity, session, subject, generation) {
      return rpc('hub_auth_session', {
        p_identity: identity,
        p_session: sessionId(session.access_token, subject),
        p_generation: generation ?? null,
      });
    },

    async reserveOwnPasswordChange(identity, generation) {
      const claim = randomUUID();
      if (!await rpc('hub_claim_own_password_change', { p_identity: identity, p_generation: generation, p_claim: claim })) {
        throw new HubError(409, 'HUB_RECOVERY_BUSY', 'A password update is in progress. Try again shortly.');
      }
      return claim;
    },

    finishOwnPasswordChange(identity, claim) {
      return rpc('hub_release_own_password_change', { p_identity: identity, p_claim: claim });
    },

    async issue(actor, target, { activePostulanteOnly = false } = {}) {
      const recoveryCode = randomBytes(18).toString('base64url');
      const account = await rpc('hub_issue_recovery', {
        p_subject: actor.subjectId,
        p_target: workspaceUuid(target),
        p_digest: digest(recoveryCode),
        p_learner_only: activePostulanteOnly,
      });
      return { ...account, recoveryCode };
    },

    async eligibleLearners(actor, targets) {
      if (!targets.length || !await isAvailable()) return new Set();
      const data = await rpc('hub_supportable_learners', {
        p_subject: actor.subjectId, p_targets: targets,
      });
      return new Set(data || []);
    },

    setCohortSupport(actor, trainerId, cohortId, enabled) {
      return rpc('hub_set_cohort_support', {
        p_subject: actor.subjectId,
        p_trainer: workspaceUuid(trainerId),
        p_cohort: workspaceUuid(cohortId),
        p_enabled: enabled,
      });
    },

    async redeem({ username: rawUsername, code, newPassword, address }) {
      const username = typeof rawUsername === 'string' ? rawUsername.trim().toLowerCase() : '';
      if (!/^[a-z][a-z0-9]{2,63}$/.test(username) || typeof code !== 'string' ||
          !/^[A-Za-z0-9_-]{24}$/.test(code.trim())) throw invalidCode();
      if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128 ||
          newPassword.toLowerCase() === username) {
        throw new HubError(400, 'HUB_PASSWORD_REJECTED', 'Choose a new password of 8 to 128 characters, different from your username.');
      }

      const claimId = randomUUID();
      const claim = await rpc('hub_claim_recovery', {
        p_username: username,
        p_digest: digest(code.trim()),
        p_address: digest(address || 'unknown'),
        p_claim: claimId,
      });
      if (claim?.status === 'limited') {
        throw new HubError(429, 'HUB_RECOVERY_THROTTLED', 'Too many recovery attempts. Try again later.');
      }
      if (claim?.status !== 'claimed') throw invalidCode();

      // This claim authorizes only the following password write. It grants no normal session.
      const { data, error } = await client.auth.admin.updateUserById(claim.authUserId, {
        password: newPassword,
        app_metadata: { must_change_password: false },
      });
      const finish = {
        p_target: claim.identityId,
        p_claim: claimId,
      };
      if (error?.code === 'weak_password' || error?.code === 'same_password' ||
          error?.code === 'validation_failed') {
        await rpc('hub_finish_recovery', { ...finish, p_success: false });
        throw new HubError(400, 'HUB_PASSWORD_REJECTED', 'Choose a different password that meets the password rules.');
      }
      // On an uncertain response the account stays locked and the claim expires for a safe retry.
      if (error || data?.user?.id !== claim.authUserId) throw unavailable();
      if (!await rpc('hub_finish_recovery', { ...finish, p_success: true })) throw unavailable();
      return { changed: true };
    },
  });
}
