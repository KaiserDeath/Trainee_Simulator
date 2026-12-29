import {useCallback, useMemo, useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {getHubAssessmentReport, getHubTrainerLearner} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubCoachingWorkspace from './HubCoachingWorkspace';
import HubHistoryFilters from './HubHistoryFilters';
import HubLearnerAccount from './HubLearnerAccount';
import HubLearnerSimulator from './HubLearnerSimulator';
import HubLearnerTimeline from './HubLearnerTimeline';
import HubReopenCheckpoint from './HubReopenCheckpoint';
import HubWorkspacePanel from './HubWorkspacePanel';
import {courseSections, checkpointName, isCheckpoint, nextLearningModule, normaliseLearningPaths} from './hubLearningModel';
import {HubLoadProblem, HubTabs, HubTrainerHeader, HubUpdated} from './HubTrainerPage';
import {assignHref, attemptMistakes, blockedCheckpoints} from './trainerModel';
import {useHubResource} from './useHubResource';

const tabs = [['evaluations', 'Results'], ['learning', 'Progress'], ['coaching', 'Coaching'], ['simulator', 'Practice'], ['account', 'Account']];
// Older record links opened an overview that only repeated these tabs.
const currentTab = tab => tab === 'overview' ? 'evaluations' : tab === 'evidence' ? 'evaluations' : tab;

function Attempts({attempts, itemResults, detailHref}) {
  const {t, formatDate} = useHubLocale();
  return <section className="hub-list-card"><table className="hub-list-table hub-attempts-table"><thead><tr><th scope="col">{t('Attempt')}</th><th scope="col">{t('Score')}</th><th scope="col">{t('What went wrong')}</th><th scope="col">{t('Details')}</th></tr></thead>
    <tbody>{attempts.map(row => {
      const mistakes = attemptMistakes(row, itemResults);
      return <tr key={`${row.source}:${row.id}`}>
        <th scope="row"><span>{t(row.evaluationTitle || 'Assessment')}</span><small>{t('Attempt {0}', [row.attempt_number ?? '—'])} · {formatDate(row.started_at)}</small></th>
        <td data-label={t('Score')}>{row.score === null || row.score === undefined ? '—' : `${row.score}%`}<small>{t(row.status)}{row.source === 'governed_evaluation' && row.status !== 'in_progress' && !row.officialSubmitted && <> · {t('Not yet submitted')}</>}</small></td>
        <td data-label={t('What went wrong')}>{mistakes.length ? <ul>{mistakes.slice(0, 3).map(text => <li key={text}>{t(text)}</li>)}{mistakes.length > 3 && <li>{t('and {0} more', [mistakes.length - 3])}</li>}</ul> : t(row.status === 'passed' ? 'Nothing' : 'Not recorded')}</td>
        <td data-label={t('Details')}><a href={detailHref(row.id)} aria-label={t('See details of {0}, attempt {1}', [t(row.evaluationTitle || 'Assessment'), row.attempt_number ?? '—'])}>{t('See details')}</a></td>
      </tr>;
    })}</tbody></table></section>;
}

function CourseProgress({path}) {
  const {t} = useHubLocale();
  const done = path.modules.filter(module => module.completed).length;
  return <section className="hub-list-card"><h2>{t(path.course.title || 'Assigned course')}</h2>
    <p>{t('{0} of {1} steps done', [done, path.modules.length])}</p>
    {courseSections(path).map((section, index) => {
      const title = section.checkpoint ? checkpointName(section.checkpoint.title) : null;
      return <details key={section.checkpoint?.id || index} className="hub-record-section">
        <summary><strong>{title ? t(title.topic || title.short) : t('More steps')}</strong><span>{t('{0} of {1} done', [section.modules.filter(module => module.completed).length, section.modules.length])}</span></summary>
        <ul>{section.modules.map(module => <li key={module.id}><span>{t(module.title)}</span><span>{module.completed ? t('Completed') : module.locked ? t('Not open yet') : isCheckpoint(module) ? t('Ready to start') : module.progress.completedActivities ? t('{0} of {1} activities done', [module.progress.completedActivities, module.progress.totalActivities]) : t('Not started')}</span></li>)}</ul>
      </details>;
    })}
  </section>;
}

export default function HubTrainerRecord({learnerId, tab: requestedTab, query, evaluations, canResetPassword, backLabel, onBack, onDeactivated}) {
  const {t} = useHubLocale();
  const tab = currentTab(requestedTab);
  const [reopened, setReopened] = useState(null);
  const [revision, setRevision] = useState(0);
  const params = new URLSearchParams(query);
  const selectedAttempt = requestedTab === 'evidence' ? params.get('attempt') : null;
  const from = params.get('from') || '', to = params.get('to') || '';
  const dates = useMemo(() => ({from, to}), [from, to]);
  const loadLearner = useCallback(() => getHubTrainerLearner(learnerId), [learnerId]);
  const loadReport = useCallback(() => getHubAssessmentReport({postulanteId: learnerId, ...dates}), [learnerId, dates]);
  const learnerResource = useHubResource(learnerId, loadLearner);
  const report = useHubResource(learnerId + JSON.stringify(dates), loadReport, tab === 'evaluations');
  const learner = learnerResource.data?.postulante;
  const paths = learner ? normaliseLearningPaths({enrolments: learner.enrolments || []}) : [];
  const course = paths.find(path => path.modules.some(module => !module.completed)) || paths[0];
  const next = nextLearningModule(course ? [course] : []);
  const blocked = blockedCheckpoints(evaluations.data).filter(row => row.learnerId === learnerId && row.key !== reopened?.key);
  const attempts = [...(report.data?.attempts || [])].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
  const href = (name, extra = {}) => {
    const search = new URLSearchParams(Object.entries({...dates, ...extra}).filter(([, value]) => value)).toString();
    return `#hub-detail/${encodeURIComponent(learnerId)}/${name}${search ? `?${search}` : ''}`;
  };
  function refresh() {
    void learnerResource.refresh();
    if (tab === 'evaluations') {void report.refresh(); void evaluations.refresh();}
    if (tab === 'simulator') setRevision(value => value + 1);
  }
  return <section className="hub-trainer-page hub-learner-detail">
    <button type="button" className="hub-back-link hub-back-button" onClick={onBack}><ArrowLeft size={18} aria-hidden="true"/>{backLabel}</button>
    <HubTrainerHeader title={learner?.displayName || t('Learner record')} actions={learner && <a className="hub-secondary-button" href={assignHref({learner: learnerId})}>{t('Assign training')}</a>}>
      {learner && (course ? <>{t('{0}: {1} of {2} steps done.', [t(course.course.title || 'Assigned course'), course.modules.filter(module => module.completed).length, course.modules.length])}{next && <> {t('Now on {0}.', [t(next.module.title)])}</>}</> : t('Has no operator course yet.'))}
    </HubTrainerHeader>
    <HubLoadProblem resource={learnerResource}>{t('This learner could not be loaded.')}</HubLoadProblem>
    {!learner && learnerResource.busy && <p role="status">{t('Loading…')}</p>}
    {learnerResource.data && !learner && <p role="status">{t('This learner is not available. The account may be deactivated.')}</p>}
    {reopened && <p className="hub-page-notice" role="status">{t('{0} is open again with 3 new attempts.', [t(reopened.evaluation.title)])}</p>}
    {learner && blocked.map(result => <HubReopenCheckpoint key={result.key} result={result} onReopened={row => {setReopened(row); void evaluations.refresh();}}/>)}
    <HubLoadProblem resource={evaluations}>{t('Checkpoint results could not be loaded, so status may be incomplete.')}</HubLoadProblem>
    <HubTabs tabs={tabs} current={tab} label={t('Learner record')} hrefFor={name => href(name)}/>
    {tab === 'evaluations' && <section>
      <HubLoadProblem resource={report}>{t('Results could not be loaded.')}</HubLoadProblem>
      {!report.data && report.busy && <p role="status">{t('Loading…')}</p>}
      {report.data?.truncated && <p className="hub-warning-notice" role="status">{t('Showing the 500 most recent attempts in this learner/date window. Narrow the date range to review older results.')}</p>}
      {report.data && (selectedAttempt ? <>
        <p><a href={href('evaluations')}>{t('Back to all results')}</a></p>
        <HubLearnerTimeline dates={dates} learnerId={learnerId} attempts={attempts} evidence selectedAttempt={selectedAttempt}/>
      </> : <>
        {attempts.length > 0 ? <Attempts attempts={attempts} itemResults={evaluations.data?.itemResults} detailHref={id => href('evidence', {attempt: id})}/>
          : <p>{t(from || to ? 'No results between these dates.' : 'No checkpoint attempts yet.')}</p>}
        {(attempts.length > 0 || from || to) && <details className="hub-date-filter" open={Boolean(from || to)}><summary>{t('Filter by date')}</summary>
          <HubHistoryFilters key={JSON.stringify(dates)} dates={dates} busy={report.busy} onApply={next => {
            if (next.from === from && next.to === to) void report.refresh();
            else window.location.hash = href('evaluations', next);
          }}/></details>}
      </>)}
    </section>}
    {tab === 'learning' && learner && (paths.length ? paths.map(path => <CourseProgress key={path.enrolment.id} path={path}/>) : <p>{t('No training assigned yet')}</p>)}
    {tab === 'simulator' && <HubLearnerSimulator learnerId={learnerId} refreshToken={revision}/>}
    {tab === 'account' && learner && <HubLearnerAccount learner={learner} canResetPassword={canResetPassword} onChanged={learnerResource.refresh} onDeactivated={onDeactivated}/>}
    <HubWorkspacePanel active={tab === 'coaching'}><HubCoachingWorkspace initialLearnerId={learnerId} refreshToken={0} canEdit/></HubWorkspacePanel>
    {!['account', 'coaching'].includes(tab) && <HubUpdated resources={tab === 'evaluations' ? [learnerResource, report] : [learnerResource]} onRefresh={refresh}/>}
  </section>;
}
