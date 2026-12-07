import { useCallback, useState } from 'react';
import { getHubAdminAccounts, getHubStudioAudience, setHubCohortSupport, setHubLearnerSupport } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { studioError } from './studioDraftUi';
import { useHubResource } from './useHubResource';

export default function HubTrainerSupport() {
  const { t }=useHubLocale();
  const [open,setOpen]=useState(false);
  const [trainerQuery,setTrainerQuery]=useState('');
  const [trainerSearch,setTrainerSearch]=useState('');
  const [trainer,setTrainer]=useState('');
  const [targetQuery,setTargetQuery]=useState('');
  const [targetSearch,setTargetSearch]=useState('');
  const [kind,setKind]=useState('cohort');
  const [target,setTarget]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const loadTrainers=useCallback(()=>getHubAdminAccounts({search:trainerSearch,status:'active'}),[trainerSearch]);
  const loadTargets=useCallback(()=>getHubStudioAudience(targetSearch),[targetSearch]);
  const trainers=useHubResource(trainerSearch,loadTrainers,open);
  const targets=useHubResource(targetSearch,loadTargets,open);

  async function change(enabled) {
    setBusy(true);
    setNotice('');
    try {
      if (kind==='cohort') await setHubCohortSupport(trainer,target,enabled);
      else await setHubLearnerSupport(trainer,target,enabled);
      setNotice(t(enabled?'Trainer access granted.':'Trainer access removed.'));
    } catch(error) {
      setNotice(studioError(error,t));
    } finally {
      setBusy(false);
    }
  }
  return <details className="hub-home-card hub-studio" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{t('Manage trainer support')}</summary>
    <p>{t('Give a trainer access to support a learner or the current roster of a group.')}</p>
    <div className="hub-studio-toolbar">
      <form onSubmit={event=>{event.preventDefault();setTrainerSearch(trainerQuery);setTrainer('');}}>
        <label>{t('Find trainer')}<input type="search" value={trainerQuery} onChange={event=>setTrainerQuery(event.target.value)}/></label>
        <button type="submit">{t('Search')}</button>
      </form>
      <label>{t('Trainer')}<select value={trainer} onChange={event=>setTrainer(event.target.value)}><option value="">{t('Select a trainer')}</option>{trainers.data?.accounts?.filter(account=>account.roles.some(role=>role.toLowerCase()==='trainer')).map(account=><option key={account.id} value={account.id}>{account.displayName}</option>)}</select></label>
      <label>{t('Grant access for')}<select value={kind} onChange={event=>{setKind(event.target.value);setTarget('');}}><option value="cohort">{t('Group')}</option><option value="learner">{t('Learner')}</option></select></label>
      <form onSubmit={event=>{event.preventDefault();setTargetSearch(targetQuery);setTarget('');}}>
        <label>{t('Find people or groups')}<input type="search" value={targetQuery} onChange={event=>setTargetQuery(event.target.value)}/></label>
        <button type="submit">{t('Search')}</button>
      </form>
      <label>{t('Learner or group')}<select value={target} onChange={event=>setTarget(event.target.value)}><option value="">{t('Choose an option')}</option>{(targets.data?.[kind==='cohort'?'cohorts':'people']||[]).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    </div>
    {(trainers.error||targets.error)&&<p role="alert">{t('Audience options could not be loaded.')}</p>}
    <div className="hub-home-actions"><button type="button" className="hub-primary-button" disabled={busy||!trainer||!target} onClick={()=>change(true)}>{t('Grant support access')}</button><button type="button" className="hub-secondary-button" disabled={busy||!trainer||!target} onClick={()=>change(false)}>{t('Remove support access')}</button></div>
    {notice&&<p role="status">{notice}</p>}
  </details>;
}
