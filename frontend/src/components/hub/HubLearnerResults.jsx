import { useCallback } from 'react';
import { getMyHubScoredEvaluations } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { useRequirement } from './useRequirement';
import { activityComplete, bestScore, checkpointModuleLinks, courseKey, evaluationHref, evaluationState, evaluationStatusText, moduleHref } from './hubLearningModel';
import { hubActivityHandler, isHubPracticeHandler } from './hubModuleContract';
import { useHubResource } from './useHubResource';


function Checkpoints({ evaluations, links }) {
  const { t } = useHubLocale();
  const requirement = useRequirement();
  return <div className="hub-results-table"><table>
    <thead><tr><th scope="col">{t('Checkpoint')}</th><th scope="col">{t('Status')}</th><th scope="col">{t('Best score')}</th></tr></thead>
    <tbody>{evaluations.map(evaluation => {
      const link = links.get(evaluation.stable_code);
      const { state } = evaluationState(evaluation, link);
      const best = bestScore(evaluation);
      return <tr key={evaluation.id}>
        <th scope="row"><a href={evaluationHref(evaluation.stable_code)}>{t(evaluation.title)}</a></th>
        <td>{state === 'locked' ? requirement(link.path, link.module) : t(evaluationStatusText[state])}</td>
        <td>{best !== null ? `${best}%` : evaluation.attempts?.length ? '—' : t('Not taken')}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

export default function HubLearnerResults({ paths }) {
  const { t } = useHubLocale();
  const load = useCallback(() => getMyHubScoredEvaluations(), []);
  const { data, busy, error, refresh } = useHubResource('my-evaluations', load);
  const evaluations = data?.evaluations || [];
  const practice = paths.flatMap(path => path.modules.flatMap(module => module.activities
    .filter(activity => isHubPracticeHandler(hubActivityHandler(activity)) && activityComplete(activity))
    .map(activity => ({ path, module, activity }))));
  return <div className="hub-course-page">
    <h1>{t('Results')}</h1>
    <p>{t('You need 100% to pass a checkpoint. You get 3 attempts.')}</p>
    <section className="hub-course-section" aria-labelledby="hub-results-checkpoints"><h2 id="hub-results-checkpoints">{t('Checkpoints')}</h2>
      {busy && !data && <p role="status">{t('Loading…')}</p>}
      {error && <p className="hub-inline-notice" role="alert">{t('Your checkpoint results could not be loaded.')} <button type="button" className="hub-secondary-button" disabled={busy} onClick={refresh}>{t('Retry')}</button></p>}
      {data && !error && !evaluations.length && <p>{t('No checkpoints assigned yet.')}</p>}
      {evaluations.length > 0 && <Checkpoints evaluations={evaluations} links={checkpointModuleLinks(paths)}/>}
    </section>
    <section className="hub-course-section" aria-labelledby="hub-results-practice"><h2 id="hub-results-practice">{t('Practice you finished')}</h2>
      {practice.length ? <div className="hub-results-table"><table>
        <thead><tr><th scope="col">{t('Practice')}</th><th scope="col">{t('Status')}</th></tr></thead>
        <tbody>{practice.map(({ path, module, activity }) => <tr key={`${courseKey(path)}:${activity.id}`}>
          <th scope="row"><a href={moduleHref(path, module, activity.id)}>{t(activity.title)}</a></th><td>{t('Done')}</td>
        </tr>)}</tbody>
      </table></div> : <p>{t('Practice from your course appears here when you finish it.')}</p>}
    </section>
  </div>;
}
