import {useState} from 'react';
import {getHubAssessmentSettings, getHubPostulanteAccounts} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubAssessmentLimits from './HubAssessmentLimits';
import HubAssessmentReport from './HubAssessmentReport';
import HubCheckpointSettings from './HubCheckpointSettings';
import HubEvaluationRecords from './HubEvaluationRecords';
import HubQuestionBank from './HubQuestionBank';
import {HubCheckpointLimit, HubLoadProblem, HubTabs, HubTrainerHeader, HubUpdated} from './HubTrainerPage';
import {learnerHref} from './simulatorRoute';
import {checkpointResults, evaluationTabs} from './trainerModel';
import {useHubResource} from './useHubResource';

const loadLearnerNames = async () => ({data: (await getHubPostulanteAccounts()).data.postulantes || []});
const resultText = {passed: 'Passed', closed: 'No attempts left', open: 'In progress'};

/** A section that loads only when someone opens it. */
function OnDemand({title, children}) {
  const [opened, setOpened] = useState(false);
  return <details className="hub-on-demand" onToggle={event => {if (event.currentTarget.open) setOpened(true);}}><summary>{title}</summary>{opened && children}</details>;
}
function Limits() {
  const {t} = useHubLocale();
  const settings = useHubResource('assessment-limits', getHubAssessmentSettings);
  return <><HubLoadProblem resource={settings}>{t('Settings could not be loaded.')}</HubLoadProblem>
    {settings.data?.settings && <HubAssessmentLimits settings={settings.data.settings} canEdit/>}</>;
}
function Report() {
  const {t} = useHubLocale();
  const accounts = useHubResource('report-learners', loadLearnerNames);
  return <><HubLoadProblem resource={accounts}>{t('Learners could not be loaded.')}</HubLoadProblem>
    <div className="hub-assessment-admin"><HubAssessmentReport accounts={accounts.data || []} active/></div></>;
}

export default function HubTrainerEvaluations({view, evaluations}) {
  const {t} = useHubLocale();
  const [saved, setSaved] = useState({base: null, rows: {}});
  const changed = saved.base === evaluations.data ? saved.rows : {};
  const policies = evaluations.data;
  const rows = checkpointResults(policies).sort((a, b) => a.learnerName.localeCompare(b.learnerName) || a.evaluation.position - b.evaluation.position);
  return <section className="hub-trainer-page">
    <HubTrainerHeader title={t('Evaluations')}>{t('Every checkpoint needs 100% to pass, with 3 attempts.')}</HubTrainerHeader>
    <HubTabs tabs={evaluationTabs} current={view} label={t('Evaluations')}/>
    <HubLoadProblem resource={evaluations}>{t('Checkpoints could not be loaded.')}</HubLoadProblem>
    {!policies && evaluations.busy && <p role="status">{t('Loading…')}</p>}
    <div hidden={view !== 'evaluations'}>
      {(policies?.evaluations || []).map(row => <HubCheckpointSettings key={row.id} evaluation={changed[row.id] || row} families={policies.gameFamilies || []}
        taken={new Set((policies.attempts || []).filter(item => item.evaluation_id === row.id).map(item => item.identity_id)).size}
        onSaved={next => setSaved(current => ({base: policies, rows: {...(current.base === policies ? current.rows : {}), [row.id]: next}}))}/>)}
      <HubQuestionBank canEdit/>
      <OnDemand title={t('Practice assessment limits')}><Limits/></OnDemand>
    </div>
    <div hidden={view !== 'reports'}>
      {policies && !rows.length && <p>{t('No checkpoint attempts yet.')}</p>}
      {rows.length > 0 && <section className="hub-list-card"><table className="hub-list-table"><thead><tr><th scope="col">{t('Learner')}</th><th scope="col">{t('Checkpoint')}</th><th scope="col">{t('Best score')}</th><th scope="col">{t('Result')}</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.key}>
          <th scope="row"><a href={learnerHref(row.learnerId, 'evaluations')}>{row.learnerName || t('Learner')}</a></th>
          <td data-label={t('Checkpoint')}>{t(row.evaluation.title)}</td><td data-label={t('Best score')}>{row.best === null ? '—' : `${row.best}%`}</td>
          <td data-label={t('Result')}><span className={row.state === 'closed' ? 'hub-needs-help' : row.state === 'passed' ? 'hub-is-live' : undefined}>{t(resultText[row.state])}</span>{row.state === 'open' && <small>{t('{0} of {1} attempts used', [row.used, row.max])}</small>}</td>
        </tr>)}</tbody></table></section>}
      <HubCheckpointLimit policies={policies}/>
      <OnDemand title={t('Full report and export')}><Report/></OnDemand>
      {policies && (policies.attempts?.length > 0 || policies.reopenEvents?.length > 0) && <OnDemand title={t('Private evidence and reopening history')}><HubEvaluationRecords policies={policies}/></OnDemand>}
    </div>
    <HubUpdated resources={[evaluations]}/>
  </section>;
}
