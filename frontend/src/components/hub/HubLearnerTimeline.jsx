import {useHubLocale} from '../../i18n/HubLocaleContext';
import {HubEmptyState} from './HubUi';
import HubFormalEvidence from './HubFormalEvidence';

export default function HubLearnerTimeline({attempts,learnerId,evidence=false,selectedAttempt,dates={}}) {
  const {t,locale}=useHubLocale();
  const formatDate=value=>new Date(value).toLocaleString(locale==='es'?'es-PE':'en-US');
  const ordered=[...attempts].sort((a,b)=>Date.parse(b.started_at)-Date.parse(a.started_at));
  const chosen=ordered.find(row=>row.id===selectedAttempt);
  const link=id=>`#hub-detail/${encodeURIComponent(learnerId)}/evidence?${new URLSearchParams({attempt:id,...Object.fromEntries(Object.entries(dates).filter(([,value])=>value))})}`;
  if(evidence)return <section><h2>{t('Evidence')}</h2><p>{t('Choose an attempt from this learner’s filtered history to review its recorded evidence.')}</p>
    {ordered.length>0&&<details open={!selectedAttempt}><summary>{t('Choose a recorded attempt')} ({ordered.length})</summary><ul className="hub-attempt-picker">{ordered.map(row=><li key={`${row.source}:${row.id}`}><a href={link(row.id)} aria-current={row.id===selectedAttempt?'page':undefined}>{t(row.evaluationTitle||'Assessment')} · {t('Attempt ')}{row.attempt_number??'—'} · {formatDate(row.started_at)}</a></li>)}</ul></details>}
    {selectedAttempt&&!chosen&&<HubEmptyState title={t('Attempt unavailable in this date window')}>{t('Change the date filters or choose another recorded attempt.')}</HubEmptyState>}
    {chosen&&<article className="hub-home-card"><h3>{t(chosen.evaluationTitle||'Assessment')}</h3><p>{t(chosen.source==='governed_evaluation'?'Governed evaluation':'Legacy assessment')} · {t(chosen.status)}</p>
      {chosen.source==='governed_evaluation'&&<p>{t(chosen.officialSubmitted?'Officially submitted':'Not yet submitted')}</p>}
      <p>{t('Configuration revision')}: {chosen.settings_snapshot?.revision??chosen.settings_snapshot?.evaluationRevision??t('Not recorded')}</p>
      {chosen.source==='governed_evaluation'?<HubFormalEvidence key={chosen.id} attempt={chosen} label={chosen.evaluationTitle||t('Formal assessment')}/>:<><p>{t('Evidence source: recorded operation results')}</p>{(chosen.operationResults||[]).length?<ul>{chosen.operationResults.map((row,index)=><li key={row.id||index}>{t(row.operation_type)} · {row.game||t('Game not recorded')} · {t(row.status)} · {t(row.is_correct===true?'Correct':row.is_correct===false?'Incorrect':'Not graded')}{row.failure_points?.length>0&&<ul>{row.failure_points.map((text,i)=><li key={i}>{String(text)}</li>)}</ul>}</li>)}</ul>:<p>{t('No operation evidence recorded for this attempt.')}</p>}</>}
    </article>}
    {!ordered.length&&<HubEmptyState title={t('No recorded attempts')}>{t('Try another date window or return after the learner completes an evaluation.')}</HubEmptyState>}
  </section>;
  return <section><h2>{t('Evaluations')}</h2><p>{t('A scored result is not an official submission. Review the recorded status and policy revision.')}</p>
    {!ordered.length&&<HubEmptyState title={t('No recorded attempts')}>{t('Try another date window or return after the learner completes an evaluation.')}</HubEmptyState>}
    <ol className="hub-learner-timeline">{ordered.map(row=><li className="hub-home-card" key={`${row.source}:${row.id}`}><h3>{t(row.evaluationTitle||'Assessment')} · {t('Attempt ')}{row.attempt_number??'—'}</h3>
      <p>{formatDate(row.started_at)} · {t(row.status)} · {row.score==null?t('Not scored'):`${row.score}%`}</p>
      {row.source==='governed_evaluation'&&<p>{t(row.officialSubmitted?'Officially submitted':'Not yet submitted')}</p>}
      <a className="hub-secondary-button" href={link(row.id)}>{t('Evidence')}</a>
    </li>)}</ol>
  </section>;
}
