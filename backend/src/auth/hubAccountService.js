import {readAllById} from '../domain/readAllById.js';
import { randomBytes, randomUUID } from 'node:crypto';

import { HubError } from '../hub/HubError.js';
import {
  HUB_ACCESS_COOKIE,
  clearHubSessionCookies,
  readHubCookies,
  setHubSessionCookies,
} from './hubCookies.js';

const APPROVED_ROLES = new Set(['postulante', 'trainer', 'admin', 'rrhh']);
const INTERNAL_AUTH_DOMAIN = 'auth.trez.invalid';

function normalizePersonName(value, label) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 120) {
    throw new HubError(400, 'HUB_VALIDATION_ERROR', `${label} is required and must be at most 120 characters.`, {fieldErrors:{[label === 'First name' ? 'firstName' : 'surname']: 'NAME_REQUIRED'}});
  }
  return name;
}

function asciiLettersAndNumbers(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '');
}

export function buildHubUsername(firstNameValue, surnameValue, suffix = 1) {
  const firstName = normalizePersonName(firstNameValue, 'First name');
  const surname = normalizePersonName(surnameValue, 'Surname');
  const initial = asciiLettersAndNumbers(firstName).slice(0, 1).toUpperCase();
  const normalizedSurname = asciiLettersAndNumbers(surname).toLowerCase();
  if (!initial || !normalizedSurname) {
    throw new HubError(400, 'HUB_VALIDATION_ERROR', 'First name and surname must contain characters supported by the username format.', {fieldErrors:{...(!initial?{firstName:'USERNAME_CHARACTERS'}:{}),...(!normalizedSurname?{surname:'USERNAME_CHARACTERS'}:{})}});
  }
  const numericSuffix = Number(suffix);
  if (!Number.isSafeInteger(numericSuffix) || numericSuffix < 1) throw new TypeError('Username suffix must be a positive integer.');
  const username = `${initial}${normalizedSurname}${numericSuffix === 1 ? '' : numericSuffix}`;
  if (username.length > 64) throw new HubError(400, 'HUB_VALIDATION_ERROR', 'The generated username must be at most 64 characters.', {fieldErrors:{surname:'USERNAME_LENGTH'}});
  return username;
}

function normalizeUsername(value) {
  const raw = String(value || '').trim();
  if (!/^[A-Za-z][A-Za-z0-9]{2,63}$/.test(raw)) throw new HubError(400, 'HUB_VALIDATION_ERROR', 'A valid username is required.');
  return raw.slice(0, 1).toUpperCase() + raw.slice(1).toLowerCase();
}

function internalAuthEmail(username) {
  return `${username.toLowerCase()}@${INTERNAL_AUTH_DOMAIN}`;
}

function normalizeRoles(value) {
  if (!Array.isArray(value) || value.length === 0) throw new HubError(400, 'HUB_VALIDATION_ERROR', 'At least one approved Hub role is required.');
  const roles = [...new Set(value.map((role) => String(role).trim().toLowerCase()))];
  if (roles.some((role) => !APPROVED_ROLES.has(role))) throw new HubError(400, 'HUB_VALIDATION_ERROR', 'One or more Hub roles are invalid.');
  if (roles.includes('rrhh') && roles.length !== 1) throw new HubError(400, 'HUB_VALIDATION_ERROR', 'The RRHH role is read-only and must be assigned exclusively.');
  if (roles.includes('postulante') && roles.length !== 1) throw new HubError(400, 'HUB_VALIDATION_ERROR', 'The POSTULANTE role must be assigned exclusively.');
  return roles;
}

function persistenceError() {
  return new HubError(503, 'HUB_IDENTITY_DIRECTORY_UNAVAILABLE', 'The Hub identity directory is temporarily unavailable.');
}

function authenticationError() {
  return new HubError(401, 'HUB_LOGIN_FAILED', 'The username or password is incorrect.');
}

function passwordPolicyError() {
  return new HubError(400, 'HUB_PASSWORD_REJECTED', 'Supabase rejected the password under its configured password policy.');
}

async function activeIdentityForAuthUser(serviceClient, authUserId) {
  const result = await serviceClient.from('hub_identities').select('id, username, status').eq('auth_user_id', authUserId).maybeSingle();
  if (result.error) throw persistenceError();
  return result.data;
}

export function createHubAccountService({ authClientFactory, serviceClient, authConfig, csrfProtection, recoveryService }) {
  const activeRecovery = async () => await recoveryService?.isAvailable() ? recoveryService : null;
  return Object.freeze({
    async login({ username: usernameValue, password: passwordValue, response }) {
      const username = normalizeUsername(usernameValue);
      const password = String(passwordValue || '');
      if (!password) throw authenticationError();
      const recovery = await activeRecovery();
      const loginState = recovery ? await recovery.prepareSignIn(username) : null;
      if (recovery && !loginState) throw authenticationError();
      const signedIn = await authClientFactory().auth.signInWithPassword({ email: internalAuthEmail(username), password });
      if (signedIn.error || !signedIn.data.session || !signedIn.data.user) throw authenticationError();
      const identity = await activeIdentityForAuthUser(serviceClient, signedIn.data.user.id);
      if (!identity || identity.status !== 'active' || identity.username?.toLowerCase() !== username.toLowerCase()) {
        await serviceClient.auth.admin.signOut(signedIn.data.session.access_token, 'local').catch(() => {});
        throw authenticationError();
      }
      if (recovery && (identity.id !== loginState.id ||
          !await recovery.bindSession(identity.id, signedIn.data.session, signedIn.data.user.id, loginState.recovery_generation))) {
        await serviceClient.auth.admin.signOut(signedIn.data.session.access_token, 'local').catch(() => {});
        throw authenticationError();
      }
      // Existing username-password accounts are upgraded when they next sign in.
      if (password.toLowerCase() === username.toLowerCase() && !signedIn.data.user.app_metadata?.must_change_password) {
        const marked = await serviceClient.auth.admin.updateUserById(signedIn.data.user.id, {app_metadata:{must_change_password:true}});
        if (marked.error) throw persistenceError();
      }
      setHubSessionCookies(response, authConfig, signedIn.data.session);
      return { csrfToken: csrfProtection.issue(null, response) };
    },

    async logout(request, response) {
      const accessToken = readHubCookies(request)[HUB_ACCESS_COOKIE];
      if (accessToken) await serviceClient.auth.admin.signOut(accessToken, 'local').catch(() => {});
      clearHubSessionCookies(response, authConfig);
    },

    async listAccounts() {
      let accounts;
      try {accounts=await readAllById(()=>serviceClient.from('hub_identities').select('id, username, first_name, surname, display_name, preferred_locale, status, hub_role_assignments(hub_roles(code))'));}
      catch {throw persistenceError();}
      return accounts.sort((a,b)=>(a.username||'').localeCompare(b.username||'')).map((identity) => ({
        id: identity.id,
        username: identity.username,
        firstName: identity.first_name,
        surname: identity.surname,
        displayName: identity.display_name,
        preferredLocale: identity.preferred_locale,
        status: identity.status,
        roles: (identity.hub_role_assignments || [])
          .map((assignment) => assignment.hub_roles?.code?.toUpperCase())
          .filter(Boolean),
      }));
    },

    async createAccount({ firstName: firstNameValue, surname: surnameValue, roles: roleValues, preferredLocale, newHire = false }, { trainerId } = {}) {
      const firstName = normalizePersonName(firstNameValue, 'First name');
      const surname = normalizePersonName(surnameValue, 'Surname');
      const roles = normalizeRoles(roleValues);
      const locale = preferredLocale === 'es' ? 'es' : 'en';
      if (roles.includes('postulante') && locale !== 'en') throw new HubError(400, 'HUB_VALIDATION_ERROR', 'Postulante accounts must use English.');

      const temporaryEmail = `provisioning-${randomUUID()}@${INTERNAL_AUTH_DOMAIN}`;
      const created = await serviceClient.auth.admin.createUser({
        email: temporaryEmail,
        password: randomBytes(32).toString('base64url'),
        email_confirm: true,
        user_metadata: { display_name: `${firstName} ${surname}` },
      });
      if (created.error || !created.data.user) throw persistenceError();

      const authUserId = created.data.user.id;
      let identityId = null;
      try {
        const roleResult = await serviceClient.from('hub_roles').select('id, code').in('code', roles);
        if (roleResult.error || roleResult.data.length !== roles.length) throw roleResult.error || new Error('Missing role');
        let identity = null;
        for (let suffix = 1; suffix <= 9999; suffix += 1) {
          const username = buildHubUsername(firstName, surname, suffix);
          const inserted = await serviceClient.from('hub_identities').insert({
            auth_user_id: authUserId,
            external_subject_reference: authUserId,
            email: temporaryEmail,
            first_name: firstName,
            surname,
            username,
            display_name: `${firstName} ${surname}`,
            preferred_locale: locale,
          }).select('id, username, display_name, preferred_locale, status').single();
          if (!inserted.error) {
            identity = inserted.data;
            identityId = identity.id;
            break;
          }
          if (inserted.error.code !== '23505') throw inserted.error;
        }
        if (!identity) throw new HubError(409, 'HUB_USERNAME_EXHAUSTED', 'A unique username could not be allocated.');

        const initialPassword = randomBytes(18).toString('base64url');
        const finalEmail = internalAuthEmail(identity.username);
        const authUpdate = await serviceClient.auth.admin.updateUserById(authUserId, {
          email: finalEmail,
          password: initialPassword,
          app_metadata: {must_change_password:true},
          email_confirm: true,
          user_metadata: { display_name: identity.display_name, username: identity.username },
        });
        if (authUpdate.error) throw passwordPolicyError();
        const emailUpdate = await serviceClient.from('hub_identities').update({ email: finalEmail }).eq('id', identity.id);
        if (emailUpdate.error) throw emailUpdate.error;
        const assignments = await serviceClient.from('hub_role_assignments').insert(roleResult.data.map((role) => ({ identity_id: identity.id, role_id: role.id })));
        if (assignments.error) throw assignments.error;
        if (trainerId) {
          const link = await serviceClient.from('hub_trainer_learner_assignments').insert({
            trainer_identity_id: trainerId,
            learner_identity_id: identity.id,
            assigned_by_identity_id: trainerId,
          });
          if (link.error) throw link.error;
        }
        if (newHire === true && roles.includes('postulante')) {
          const activation = await serviceClient.from('hub_identities').update({ studio_new_hire: true }).eq('id',identity.id);
          if (activation.error) throw activation.error;
        }
        return {
          identity: {
            id: identity.id,
            username: identity.username,
            displayName: identity.display_name,
            preferredLocale: identity.preferred_locale,
            status: identity.status,
          },
          roles,
          initialPassword,
        };
      } catch (error) {
        if (identityId) {
          if (trainerId) {
            try {
              await serviceClient.from('hub_trainer_learner_assignments').delete()
                .eq('trainer_identity_id', trainerId).eq('learner_identity_id', identityId);
            } catch {}
          }
          try {
            await serviceClient.from('hub_role_assignments').delete().eq('identity_id', identityId);
          } catch {}
          try {
            await serviceClient.from('hub_identities').delete().eq('id', identityId);
          } catch {}
        }
        await serviceClient.auth.admin.deleteUser(authUserId).catch(() => {});
        if (error instanceof HubError) throw error;
        throw persistenceError();
      }
    },

    async createPostulante({ firstName, surname, newHire }, actor) {
      let trainerId;
      if (actor?.roles.includes('TRAINER')) {
        const trainer = await serviceClient.from('hub_identities').select('id')
          .eq('external_subject_reference', actor.subjectId).eq('status', 'active').maybeSingle();
        if (trainer.error) throw persistenceError();
        if (!trainer.data) throw new HubError(403, 'HUB_IDENTITY_NOT_PROVISIONED', 'The Hub identity is not active.');
        trainerId = trainer.data.id;
      }
      return this.createAccount({ firstName, surname, newHire, roles: ['postulante'], preferredLocale: 'en' }, { trainerId });
    },

    async listPostulantes() {
      const accounts = await this.listAccounts();
      return accounts.filter((account) => account.roles.includes('POSTULANTE'));
    },

    async updatePostulante(identityId, { firstName: firstNameValue, surname: surnameValue }) {
      const firstName = normalizePersonName(firstNameValue, 'First name');
      const surname = normalizePersonName(surnameValue, 'Surname');
      const role = await serviceClient.from('hub_role_assignments')
        .select('identity_id, hub_roles!inner(code)')
        .eq('identity_id', identityId)
        .eq('hub_roles.code', 'postulante')
        .maybeSingle();
      if (role.error) throw persistenceError();
      if (!role.data) throw new HubError(404, 'HUB_OBJECT_NOT_FOUND', 'The Postulante was not found.');
      const result = await serviceClient.from('hub_identities').update({
        first_name: firstName,
        surname,
        display_name: `${firstName} ${surname}`,
        updated_at: new Date().toISOString(),
      }).eq('id', identityId).select('id, username, display_name, status').single();
      if (result.error) throw persistenceError();
      return result.data;
    },

    async deactivatePostulante(identityId) {
      const role = await serviceClient.from('hub_role_assignments')
        .select('identity_id, hub_roles!inner(code)')
        .eq('identity_id', identityId)
        .eq('hub_roles.code', 'postulante')
        .maybeSingle();
      if (role.error) throw persistenceError();
      if (!role.data) throw new HubError(404, 'HUB_OBJECT_NOT_FOUND', 'The Postulante was not found.');
      return this.deactivate(identityId);
    },

    async getAdministratorProfile(identity) {
      if (!identity.roles.includes('ADMIN')) throw new HubError(403, 'HUB_ROLE_FORBIDDEN', 'Administrator access is required.');
      const result = await serviceClient.from('hub_identities')
        .select('first_name, surname, username').eq('id', identity.hubIdentityId).eq('status', 'active').single();
      if (result.error || !result.data) throw persistenceError();
      return { firstName: result.data.first_name, surname: result.data.surname, username: result.data.username };
    },

    async updateAdministratorProfile(identity, { firstName: firstNameValue, surname: surnameValue }) {
      if (!identity.roles.includes('ADMIN')) throw new HubError(403, 'HUB_ROLE_FORBIDDEN', 'Administrator access is required.');
      const firstName = normalizePersonName(firstNameValue, 'First name');
      const surname = normalizePersonName(surnameValue, 'Surname');
      const result = await serviceClient.from('hub_identities').update({
        first_name: firstName,
        surname,
        display_name: `${firstName} ${surname}`,
        updated_at: new Date().toISOString(),
      }).eq('id', identity.hubIdentityId).eq('status', 'active').select('first_name, surname, username').single();
      if (result.error || !result.data) throw persistenceError();
      return { firstName: result.data.first_name, surname: result.data.surname, username: result.data.username };
    },

    async changeOwnPassword(identity, { currentPassword, newPassword }, response) {
      const username = normalizeUsername(identity.username);
      const recovery = await activeRecovery();
      const loginState = recovery ? await recovery.prepareSignIn(username) : null;
      if (recovery && loginState?.id !== identity.hubIdentityId) throw authenticationError();
      const verified = await authClientFactory().auth.signInWithPassword({ email: internalAuthEmail(username), password: String(currentPassword || '') });
      if (verified.error || !verified.data.user) throw authenticationError();
      const nextPassword = String(newPassword || '');
      if (nextPassword.length < 8 || nextPassword.length > 128 || nextPassword.toLowerCase() === username.toLowerCase() || nextPassword === String(currentPassword || '')) {
        throw new HubError(400, 'HUB_PASSWORD_REJECTED', 'Choose a new password of 8 to 128 characters, different from your username and current password.');
      }
      const claim = recovery ? await recovery.reserveOwnPasswordChange(identity.hubIdentityId, loginState.recovery_generation) : null;
      const updated = await serviceClient.auth.admin.updateUserById(verified.data.user.id, { password: nextPassword, app_metadata:{must_change_password:false} });
      if (claim && (!updated.error || ['weak_password', 'same_password', 'validation_failed'].includes(updated.error.code))) {
        await recovery.finishOwnPasswordChange(identity.hubIdentityId, claim);
      }
      if (updated.error) throw passwordPolicyError();
      if(response){
        const signedIn=await authClientFactory().auth.signInWithPassword({email:internalAuthEmail(username),password:nextPassword});
        if(signedIn.error||!signedIn.data.session){clearHubSessionCookies(response,authConfig);return {changed:true,signInRequired:true};}
        if (recovery && !await recovery.bindSession(identity.hubIdentityId, signedIn.data.session, verified.data.user.id, loginState.recovery_generation)) {
          clearHubSessionCookies(response, authConfig);
          return { changed: true, signInRequired: true };
        }
        setHubSessionCookies(response,authConfig,signedIn.data.session);
      }
      return { changed: true };
    },

    async resetAccountPassword(actor, identityId, options) {
      const recovery = await activeRecovery();
      if (recovery) return recovery.issue(actor, identityId, options);
      // The previous, random staff credential remains available until the recovery migration is active.
      if (options?.activePostulanteOnly || !actor.roles.includes('ADMIN')) {
        throw new HubError(503, 'HUB_RECOVERY_UNAVAILABLE', 'Password recovery is temporarily unavailable.');
      }
      const result = await serviceClient.from('hub_identities')
        .select('id, auth_user_id, username, status, hub_role_assignments(hub_roles(code))')
        .eq('id', identityId).maybeSingle();
      if (result.error) throw persistenceError();
      const target = result.data;
      if (!target || target.status !== 'active' || !target.auth_user_id || !target.username) {
        throw new HubError(404, 'HUB_OBJECT_NOT_FOUND', 'The Hub identity was not found.');
      }
      if (target.id === actor.hubIdentityId) throw new HubError(409, 'HUB_RECOVERY_USE_ACCOUNT', 'Change your own password in My account.');
      const roles = (target.hub_role_assignments || []).map(assignment => assignment.hub_roles?.code);
      if (roles.includes('postulante') || !roles.some(role => ['admin', 'trainer', 'rrhh'].includes(role))) {
        throw new HubError(403, 'HUB_ROLE_FORBIDDEN', 'Only staff account passwords can be reset.');
      }
      const initialPassword = randomBytes(18).toString('base64url');
      const updated = await serviceClient.auth.admin.updateUserById(target.auth_user_id, {
        password: initialPassword, app_metadata: { must_change_password: true },
      });
      if (updated.error) throw passwordPolicyError();
      return { id: target.id, username: target.username, initialPassword, reset: true };
    },

    async deactivate(identityId) {
      const result = await serviceClient.from('hub_identities')
        .update({ status: 'deactivated', deactivated_at: new Date().toISOString() })
        .eq('id', identityId).eq('status', 'active').select('id, auth_user_id').maybeSingle();
      if (result.error) throw persistenceError();
      if (!result.data) throw new HubError(404, 'HUB_OBJECT_NOT_FOUND', 'The Hub identity was not found.');
      return { id: result.data.id, status: 'deactivated' };
    },
  });
}
