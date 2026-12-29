import {useCallback} from 'react';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {getTrainerLearnerSessions} from '../../api/client';
import {useHubResource} from './useHubResource';
import {HubEmptyState, HubSnapshot} from './HubUi';
import {simulatorHref} from './simulatorRoute';

export default function HubLearnerSimulator({learnerId, refreshToken}) {
  const {t, formatDate} = useHubLocale();
  // refreshToken is a dependency so Update reloads while earlier rows stay visible.
  const load = useCallback(async () => {
    const response = await getTrainerLearnerSessions(learnerId);
    // An older server ignores the filter; never show another learner's session here.
    return {...response, data: {sessions: response.data.filter(session => session.learner?.id === learnerId)}};
  }, [learnerId, refreshToken]); // eslint-disable-line react-hooks/exhaustive-deps
  const resource = useHubResource(learnerId, load);
  const sessions = resource.data?.sessions;
  return <section className="hub-home-card" aria-labelledby="hub-learner-simulator-title">
    <h2 id="hub-learner-simulator-title">{t('Simulator sessions')}</h2>
    <p>{t('Free practice in the operator simulator. These sessions do not change official evaluation results.')}</p>
    <HubSnapshot resource={resource}/>
    {sessions && !sessions.length && <HubEmptyState title={t('No simulator sessions yet')}>{t('Sessions appear here when this learner practices with their Training Hub account.')}</HubEmptyState>}
    {sessions?.length > 0 && <ul className="hub-session-list">{sessions.map(session => {
      const ended = session.completed_at || session.ended_at;
      const minutes = ended && session.started_at ? Math.max(0, Math.round((new Date(ended) - new Date(session.started_at)) / 60000)) : null;
      const started = session.started_at ? formatDate(session.started_at) : t('Start not recorded');
      return <li key={session.id}>
        <div><strong>{started}</strong><span>{t(session.status)}{minutes !== null && ` · ${t('{0} min', [minutes])}`}</span></div>
        <a className="hub-secondary-button" href={simulatorHref('trainees', session.id)} aria-label={t('Review session from {0}', [started])}>{t('Review session')}</a>
      </li>;
    })}</ul>}
  </section>;
}
