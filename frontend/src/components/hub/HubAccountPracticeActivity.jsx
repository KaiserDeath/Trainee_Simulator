import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useRef,useState } from 'react';
import { commandHubAccountPractice } from '../../api/client';
import HubAccountIdLabActivity from './HubAccountIdLabActivity';
import { HubKioskField, HubKioskReference } from './HubPracticeKiosk.jsx';
import { practiceKioskFor } from './hubKioskIdentifiers';

function focusPracticeHeading(heading) {
  if (heading && !heading.closest('[hidden]')) heading.focus();
}

export default function HubAccountPracticeActivity({activity,disabled,onComplete,onProgress}){
  const {t} = useHubLocale();
  const [context,setContext]=useState(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [identifier,setIdentifier]=useState('');
  const [password,setPassword]=useState('');
  const [confirmId,setConfirmId]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [kiosk,setKiosk]=useState('');
  const pending=useRef(new Map());
  const assignedKiosk = practiceKioskFor(context?.game);
  const lab = activity.content?.executionKind === 'account_id_lab';
  const command=async(action,input={},complete=false)=>{
    setBusy(true);setNotice('');
    const fingerprint=JSON.stringify([action,input]);
    const key=pending.current.get(fingerprint)||crypto.randomUUID();pending.current.set(fingerprint,key);
    try{
      const response=await commandHubAccountPractice(activity.id,action,{...input,idempotencyKey:key});
      setContext(response.data);pending.current.delete(fingerprint);
      if (!lab) onProgress(response.data.account ? 1 : 0, 2);
      if (action === 'create') {
        setConfirmPassword(input.password);
        setPassword('');
        setNotice(hubMessage('Account created. Review its details and confirm the Backend request.'));
      }
      if(action==='confirm'){setConfirmPassword('');setNotice(hubMessage("Backend confirmed. Copy the created identifier for the next search module."));}
      if(complete)await onComplete({serverCompleted:true});
    } catch (error) {
      const failure = error?.response?.data?.error;
      const matchesAccount = action === 'confirm' && input.identifier.trim() === context?.account?.identifier && input.kiosk === assignedKiosk;
      if (failure?.code === 'HUB_ACCOUNT_CONFIRMATION_MISMATCH' && matchesAccount) {
        setNotice(hubMessage('The Game ID and kiosk match. Re-enter the game password you chose when you created the player.'));
      } else {
        setNotice(hubServerMessage(failure?.message || hubMessage('Account practice is unavailable. Retry this action.'), hubMessage('Account practice is unavailable. Retry this action.')));
      }
    }
    finally{setBusy(false);}
  };
  const copyDetail = async (value, success, fallback) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(success);
    } catch {
      setNotice(fallback);
    }
  };
  const createHeadingId = `account-create-${activity.id}`;
  const sourceHeadingId = `account-source-${activity.id}`;
  const confirmHeadingId = `account-confirm-${activity.id}`;
  const kioskSourceId = `account-kiosk-source-${activity.id}`;

  return (
    <div className="hub-account-practice">
      {!context && (
        <button
          className={activity.completed ? 'hub-secondary-button' : 'hub-primary-button'}
          type="button"
          disabled={busy || (disabled && !activity.completed)}
          onClick={() => command('start')}
        >
          {t(activity.completed ? 'View completed account practice' : lab ? 'Start assigned Account ID Lab' : 'Open linked Orion account practice')}
        </button>
      )}
      {notice && <p className="hub-inline-notice" role="status">{t(notice)}</p>}
      {context && lab && (
        <HubAccountIdLabActivity
          activity={{...activity,content:{...activity.content,policyStatus:'approved',policy:context.policy,policyVersionId:context.policyVersionId,customerUsername:context.customerUsername}}}
          disabled={disabled || busy}
          onProgress={onProgress}
          onComplete={state => command('validate', {identifier: state.answer}, true)}
        />
      )}
      {context && !lab && (
        <>
          <dl className="hub-account-practice-context">
            <div><dt>{t('Assigned customer')}</dt><dd>{context.customerUsername}</dd></div>
            <div><dt>{t('Game')}</dt><dd>{context.game}</dd></div>
            <div><dt>{t('Backend request')}</dt><dd>{t(context.operation.type)} · {t(context.operation.status)}</dd></div>
          </dl>

          {!context.account && (
            <form className="hub-account-practice-panel" onSubmit={event => { event.preventDefault(); command('create', {identifier, password}); }}>
              <h3 ref={focusPracticeHeading} tabIndex={-1} id={createHeadingId}>{t('Orion Stars — Create player')}</h3>
              <p id={`${createHeadingId}-help`}>
                {t(context.labVerified ? 'Use the Game ID you validated and choose a password for this practice account.' : 'Complete the assigned Account ID Lab first.')}
              </p>
              <fieldset aria-labelledby={createHeadingId} aria-describedby={`${createHeadingId}-help`} disabled={disabled || busy || !context.labVerified}>
                <div className="hub-account-practice-fields">
                  <label>
                    {t('Game ID')}
                    <input required autoCapitalize="off" spellCheck={false} value={identifier} onChange={event => { setIdentifier(event.target.value); pending.current.clear(); }} maxLength={200}/>
                  </label>
                  <label>
                    {t('Game password')}
                    <input required type="password" autoComplete="new-password" value={password} onChange={event => { setPassword(event.target.value); pending.current.clear(); }} maxLength={200}/>
                  </label>
                </div>
                <button className="hub-primary-button" type="submit">{t('Create player')}</button>
              </fieldset>
            </form>
          )}

          {context.account && (
            <div className="hub-account-practice-handoff">
              <section className="hub-account-practice-created" aria-labelledby={sourceHeadingId}>
                <h3 ref={focusPracticeHeading} tabIndex={-1} id={sourceHeadingId}>{t('{0} account details', [context.game])}</h3>
                <dl>
                  <div>
                    <dt>{t('Created Game ID')}</dt>
                    <dd>
                      <span>{context.account.identifier}</span>
                      <button className="hub-secondary-button" type="button" onClick={() => copyDetail(
                        context.account.identifier,
                        hubMessage('Created Game ID copied.'),
                        hubMessage('Select and copy the Game ID shown in account details.')
                      )}>{t('Copy created Game ID')}</button>
                    </dd>
                  </div>
                  {assignedKiosk && !context.artifactId && (
                    <div>
                      <dt>{t('Kiosk on this request')}</dt>
                      <dd><HubKioskReference id={kioskSourceId} kiosk={assignedKiosk} showLabel={false}/></dd>
                    </div>
                  )}
                </dl>
              </section>
              {!context.artifactId && (
                <form className="hub-account-practice-panel" onSubmit={event => { event.preventDefault(); command('confirm', {identifier: confirmId, password: confirmPassword, kiosk}, true); }}>
                  <h3 id={confirmHeadingId}>{t('Confirm in Trez Backend')}</h3>
                  <p id={`${confirmHeadingId}-help`}>{t('Copy the Game ID and kiosk from the account details. Use the password you chose when you created the player.')}</p>
                  <fieldset aria-labelledby={confirmHeadingId} aria-describedby={`${confirmHeadingId}-help`} disabled={disabled || busy}>
                    <div className="hub-account-practice-fields">
                      <label>
                        {t('Created Game ID')}
                        <input required autoCapitalize="off" spellCheck={false} value={confirmId} onChange={event => { setConfirmId(event.target.value); pending.current.clear(); }}/>
                      </label>
                      <label>
                        {t('Created password')}
                        <input required type="password" autoComplete="off" value={confirmPassword} onChange={event => { setConfirmPassword(event.target.value); pending.current.clear(); }}/>
                      </label>
                      <HubKioskField
                        game={context.game}
                        sourceId={kioskSourceId}
                        required
                        value={kiosk}
                        onChange={event => { setKiosk(event.target.value); pending.current.clear(); }}
                      />
                    </div>
                    <button className="hub-primary-button" type="submit">{t('Confirm Backend request')}</button>
                  </fieldset>
                </form>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
