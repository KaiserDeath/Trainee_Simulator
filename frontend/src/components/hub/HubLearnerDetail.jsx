import {useCallback,useMemo,useState} from 'react';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {getHubTrainerLearner,getHubAssessmentReport,resetHubPostulantePassword} from '../../api/client';
import HubPasswordResetDialog from './HubPasswordResetDialog';
import HubCoachingWorkspace from './HubCoachingWorkspace';
import HubWorkspacePanel from './HubWorkspacePanel';
import HubLearnerTimeline from './HubLearnerTimeline';
import HubLearnerSimulator from './HubLearnerSimulator';
import {useHubResource} from './useHubResource';
import {HubPageHeader,HubButton,HubSnapshot,HubEmptyState} from './HubUi';

function HistoryFilters({dates,busy,onApply}) {
  const {t}=useHubLocale();const [draft,setDraft]=useState(dates);
  return <form className="hub-directory-toolbar" onSubmit={event=>{event.preventDefault();onApply(draft);}}>
    <label>{t('From')}<input name="from" type="date" value={draft.from} onChange={event=>setDraft({...draft,from:event.target.value})}/></label>
    <label>{t('To')}<input name="to" type="date" min={draft.from||undefined} value={draft.to} onChange={event=>setDraft({...draft,to:event.target.value})}/></label>
    <HubButton type="submit" disabled={busy}>{t('Apply filters')}</HubButton>
  </form>;
}

export default function HubLearnerDetail({learnerId,tab,query,canEdit,canResetPassword,onBack}) {
  const {t}=useHubLocale();
  const [revision,setRevision]=useState(0);
  const [resetOpen,setResetOpen]=useState(false);
  const params=new URLSearchParams(query);
  const selectedAttempt=params.get('attempt');
  const from=params.get('from')||'',to=params.get('to')||'';
  const appliedDates=useMemo(()=>({from,to}),[from,to]);
  const loadLearner=useCallback(()=>getHubTrainerLearner(learnerId),[learnerId]);
  const loadReport=useCallback(()=>getHubAssessmentReport({postulanteId:learnerId,...appliedDates}),[learnerId,appliedDates]);
  const learnerResource=useHubResource(learnerId,loadLearner);
  const reportVisible=['evaluations','evidence'].includes(tab);
  const reportResource=useHubResource(learnerId+JSON.stringify(appliedDates),loadReport,reportVisible);
  const learner=learnerResource.data?.postulante;
  const report=reportResource.data;
  const enrolments=learner?.enrolments||[];
  const target=(name,dates=appliedDates)=>{const search=new URLSearchParams(Object.fromEntries(Object.entries(dates).filter(([,value])=>value))).toString();return `#hub-detail/${encodeURIComponent(learnerId)}/${name}${search?'?'+search:''}`;};
  const refresh=()=>{if(reportVisible){if(learnerResource.error)void learnerResource.refresh();void reportResource.refresh();}else if(['coaching','simulator'].includes(tab)){if(learnerResource.error)void learnerResource.refresh();setRevision(value=>value+1);}else void learnerResource.refresh();};
  const tabs=[['overview','Overview'],['learning','Learning progress'],['evaluations','Evaluations'],['evidence','Evidence'],...(canEdit?[['simulator','Simulator']]:[]),['coaching','Coaching']];
  return <section className="hub-learner-detail">
    <HubButton onClick={onBack}>{t('Back to learners')}</HubButton>
    <HubPageHeader title={learner?.displayName||learner?.display_name||t('Learner record')} actions={<>{canResetPassword&&learner?.username&&learner.status==='active'&&learner.canResetPassword!==false&&<HubButton onClick={()=>setResetOpen(true)}>{t('Reset password')}</HubButton>}<HubButton disabled={reportVisible?reportResource.busy:learnerResource.busy} onClick={refresh}>{t('Update snapshot')}</HubButton></>}>
      <p>{learner?.username||t('Username not recorded')}{learner?.status&&` · ${t(learner.status)}`}</p>
      <details className="hub-technical-details"><summary>{t('Technical details')}</summary><p>{t('Account ID')}: {learnerId}</p></details>
    </HubPageHeader>
    <nav className="hub-detail-tabs" aria-label={t('Learner record')}>{tabs.map(([id,label])=><a key={id} href={target(id)} aria-current={tab===id?'page':undefined}>{t(label)}</a>)}</nav>
    <HubSnapshot resource={learnerResource}/>
    {tab==='overview'&&learner&&<section className="hub-home-card"><h2>{t('Overview')}</h2><p>{t('Learning progress is separate from formal evaluation results.')}</p>
      {enrolments.length?<p>{t('{0} assigned courses',[enrolments.length])}</p>:<HubEmptyState title={t('No training assigned yet')}>{t('Return to the directory to assign a course.')}</HubEmptyState>}
      <div className="hub-home-actions"><a className="hub-primary-button" href={target('learning')}>{t('Learning progress')}</a><a className="hub-secondary-button" href={target('evaluations')}>{t('Evaluations')}</a><a className="hub-secondary-button" href={target('coaching')}>{t('Coaching')}</a></div>
    </section>}
    {tab==='learning'&&learner&&<section><h2>{t('Learning progress')}</h2>{!enrolments.length&&<HubEmptyState title={t('No training assigned yet')}>{t('Return to the directory to assign a course.')}</HubEmptyState>}{enrolments.map(enrolment=><article className="hub-home-card" key={enrolment.id}><h3>{t(enrolment.course?.title||'Assigned course')}</h3><p>{t(enrolment.status)}</p>{!(enrolment.modules||[]).length&&<p>{t('No learning modules are currently assigned.')}</p>}<ol>{(enrolment.modules||[]).map(module=><li key={module.id}><strong>{t(module.title)}</strong> · {t(module.status||'Not recorded')}{module.available===false&&<> · {t('Prerequisite required')}</>}<ul>{(module.activities||[]).map(activity=><li key={activity.id}>{t(activity.title)} · {t(activity.status||'not_started')}</li>)}</ul></li>)}</ol></article>)}</section>}
    {reportVisible&&<section>
      <HistoryFilters key={JSON.stringify(appliedDates)} dates={appliedDates} busy={reportResource.busy} onApply={dates=>{if(dates.from===from&&dates.to===to)void reportResource.refresh();else window.location.hash=target(tab,dates);}}/>
      <HubSnapshot resource={reportResource}/>
      {report?.truncated&&<p className="hub-warning-notice" role="status">{t('Showing the 500 most recent attempts in this learner/date window. Narrow the date range to review older results.')}</p>}
      {report&&<><p className="hub-meta-label">{t('History is limited to this learner and the applied date window.')}</p><HubLearnerTimeline dates={appliedDates} learnerId={learnerId} attempts={report.attempts||[]} evidence={tab==='evidence'} selectedAttempt={selectedAttempt}/></>}
    </section>}
    {tab==='simulator'&&canEdit&&<HubLearnerSimulator learnerId={learnerId} refreshToken={revision}/>}
    {resetOpen&&learner&&<HubPasswordResetDialog account={{id:learnerId,username:learner.username,displayName:learner.displayName||learner.display_name}} onClose={()=>setResetOpen(false)} resetPasswordForAccount={resetHubPostulantePassword}/>}
    <HubWorkspacePanel active={tab==='coaching'}><HubCoachingWorkspace initialLearnerId={learnerId} refreshToken={revision} canEdit={canEdit}/></HubWorkspacePanel>
  </section>;
}
