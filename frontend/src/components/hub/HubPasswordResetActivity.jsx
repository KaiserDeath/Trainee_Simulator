import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useRef,useState } from 'react';
import { commandHubCredentialPractice } from '../../api/client';
import { HubKioskField } from './HubPracticeKiosk.jsx';

export default function HubPasswordResetActivity({activity,disabled,onComplete,onProgress}){
  const {t} = useHubLocale();
  const [context,setContext]=useState(null);const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');
  const [form,setForm]=useState({identifier:'',password:'',kiosk:''});
  const retry=useRef(null);
  const update=key=>event=>{setForm(current=>({...current,[key]:event.target.value}));retry.current=null;};
  const act=async(command)=>{
    setBusy(true);setNotice('');retry.current ||= crypto.randomUUID();
    try{
      const response=await commandHubCredentialPractice(activity.id,command,{...(command==='start'?{}:form),idempotencyKey:retry.current});
      setContext(response.data);retry.current=null;setForm(current=>({...current,password:''}));
      onProgress(response.data.resetPerformed || response.data.confirmed ? 1 : 0, 2);
      if(command==='reset')setNotice(hubMessage("Game password reset recorded. Confirm the matching request in Backend."));
      if(command==='confirm'){setNotice(hubMessage("Backend request confirmed. No password literal was retained in learning evidence."));await onComplete({serverCompleted:true});}
    }catch(error){setNotice(hubServerMessage(error?.response?.data?.error?.message||hubMessage("Password practice could not complete the action."), hubMessage("Password practice could not complete the action.")));}
    finally{setBusy(false);}
  };
  const formTitle = `password-practice-${activity.id}`;
  return (
    <div className="hub-account-practice">
      {!context && (
        <button
          className={activity.completed ? 'hub-secondary-button' : 'hub-primary-button'}
          type="button"
          disabled={busy || (disabled && !activity.completed)}
          onClick={() => act('start')}
        >
          {t('Open assigned password reset practice')}
        </button>
      )}
      {notice && <p className="hub-inline-notice" role="status">{t(notice)}</p>}
      {context && (
        <>
          <dl className="hub-account-practice-context">
            <div><dt>{t('Assigned game')}</dt><dd>{context.game}</dd></div>
            <div><dt>{t('Exact player')}</dt><dd>{context.identifier}</dd></div>
            <div><dt>{t('Backend request')}</dt><dd>{t(context.operation.type)} · {t(context.operation.status)}</dd></div>
          </dl>
          {!context.confirmed && (
            <form className="hub-account-practice-panel" onSubmit={event => { event.preventDefault(); act(context.resetPerformed ? 'confirm' : 'reset'); }}>
              <h3 id={formTitle}>{t(context.resetPerformed ? 'Backend — password reset confirmation' : 'Orion Stars — reset assigned player password')}</h3>
              <fieldset aria-labelledby={formTitle} disabled={disabled || busy}>
                <div className="hub-account-practice-fields">
                  <label>{t('Exact Game ID')}<input required value={form.identifier} onChange={update('identifier')}/></label>
                  <label>
                    {t(context.resetPerformed ? 'Password entered in the game' : 'New game password')}
                    <input required type="password" autoComplete="off" value={form.password} onChange={update('password')} maxLength={200}/>
                  </label>
                  {context.resetPerformed && <HubKioskField game={context.game} required value={form.kiosk} onChange={update('kiosk')}/>}
                </div>
                <button className="hub-primary-button" type="submit">
                  {t(context.resetPerformed ? 'Confirm Backend reset request' : 'Reset game password')}
                </button>
              </fieldset>
            </form>
          )}
          {context.confirmed && <p>{t('Completed with server-verified game and Backend evidence.')}</p>}
        </>
      )}
    </div>
  );
}
