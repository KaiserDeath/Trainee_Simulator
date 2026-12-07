import {useCallback} from 'react';
import {getMyHubScoredEvaluations} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {useHubResource} from './useHubResource';
import {HubPageHeader,HubButton,HubSnapshot,HubEmptyState} from './HubUi';
export default function HubLearnerResults({paths}) {
  const {t}=useHubLocale();
  const load=useCallback(()=>getMyHubScoredEvaluations(),[]);
  const resource=useHubResource('my-evaluations',load);
  const evaluations=resource.data?.evaluations||[];
  const practice=paths.flatMap(path=>(path.modules||[]).flatMap(module=>(module.activities||[]).filter(activity=>activity.type==='focused_practice'&&activity.completed)));
  return <section>
    <HubPageHeader title={t('My results')} actions={<HubButton disabled={resource.busy} onClick={resource.refresh}>{t('Update snapshot')}</HubButton>}><p>{t('Learning completion, practice and official submissions are separate records.')}</p></HubPageHeader>
    <section className="hub-home-card"><h2>{t('Learning progress')}</h2>
      {!paths.length&&<HubEmptyState title={t('No training assigned yet')} href="#/home" action={t('My training')}>{t('Your Capacitador can assign training for onboarding or reinforcement.')}</HubEmptyState>}
      {paths.map(path=><p key={path.course.id}>{t(path.course.title)}: {path.progress.completedActivities} / {path.progress.totalActivities}</p>)}
    </section>
    <section className="hub-home-card"><h2>{t('Practice')}</h2><p>{t('Completed assigned practice activities are shown below. Free simulator sessions are separate from official evaluations.')}</p>
      {!practice.length&&<HubEmptyState title={t('No completed assigned practice')} href="#/practice" action={t('Practice')}>{t('Open practice to review available reinforcement activities.')}</HubEmptyState>}
      {practice.map(activity=><p key={activity.id}>{t(activity.title)} · {t('Completed')}</p>)}
    </section>
    <section className="hub-home-card"><h2>{t('Official evaluation results')}</h2><HubSnapshot resource={resource}/>
      {resource.data&&!evaluations.length&&<HubEmptyState title={t('No evaluations assigned')} href="#/evaluations" action={t('View evaluation status')}>{t('Your trainer can confirm which evaluations are available to you.')}</HubEmptyState>}
      {evaluations.map(evaluation=><article className="hub-result-item" key={evaluation.id}><h3>{t(evaluation.title)}</h3>{!evaluation.attempts?.length&&<p>{t('No recorded attempts')}</p>}<ol>{evaluation.attempts?.map(attempt=><li key={attempt.id}>{t('Attempt ')}{attempt.attempt_in_set} · {t(attempt.status)} · {attempt.score??'—'} · {t(attempt.status==='submitted'?'Officially submitted':'Not yet submitted')}</li>)}</ol></article>)}
    </section>
  </section>;
}
