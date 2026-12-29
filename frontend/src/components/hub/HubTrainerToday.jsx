import {getHubStudioAssignments} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubMoreLearners from './HubMoreLearners';
import {HubCheckpointLimit, HubLoadProblem, HubTrainerHeader, HubUpdated} from './HubTrainerPage';
import {learnerHref} from './simulatorRoute';
import {assignHref, blockedCheckpoints, currentCourse, learnerStatus, overdueCourses, unpublishedCheckpoints} from './trainerModel';
import {useHubResource} from './useHubResource';
import {useTrainerLearners} from './useTrainerLearners';

const PAGE_LIMIT = 10;
async function loadAssignments() {
  const assignments = [];
  let cursor;
  for (let page = 0; page < PAGE_LIMIT; page++) {
    const {data} = await getHubStudioAssignments(cursor);
    assignments.push(...(data.assignments || []));
    cursor = data.nextCursor;
    if (!cursor) break;
  }
  return {data: {assignments, partial: Boolean(cursor)}};
}

export default function HubTrainerToday({active, evaluations}) {
  const {t} = useHubLocale();
  const learners = useTrainerLearners(active);
  const assignments = useHubResource('trainer-assignments', loadAssignments, active);
  const resources = [learners, evaluations, assignments];
  const known = new Set(learners.rows.map(row => row.id));
  // A learner missing from a complete list no longer has an active account.
  const blocked = blockedCheckpoints(evaluations.data).filter(row => known.has(row.learnerId) || learners.hasMore || !learners.data);
  const blockedIds = new Set(blocked.map(row => row.learnerId));
  const unpublished = unpublishedCheckpoints(evaluations.data);
  const items = [
    ...blocked.map(row => ({
      key: row.key, title: row.learnerName || t('Learner'), action: t('Review attempts'), href: learnerHref(row.learnerId, 'evaluations'),
      text: `${t('No attempts left on {0}.', [t(row.evaluation.title)])}${row.best === null ? '' : ` ${t('Best score {0}%.', [row.best])}`}`,
    })),
    ...overdueCourses(assignments.data?.assignments).map(row => ({
      key: row.key, title: row.title, action: t('See assignments'), href: '#hub-assignments', text: t('Past the due date: {0}.', [row.learners.join(', ')]),
    })),
    ...learners.rows.filter(row => !currentCourse(row)).map(row => ({
      key: row.id, title: row.displayName, action: t('Assign course'), href: assignHref({learner: row.id}), text: t('Has no operator course yet.'),
    })),
    ...(unpublished.length ? [{
      key: 'unpublished', title: t(unpublished.length === 1 ? '1 checkpoint is not published' : '{0} checkpoints are not published', [unpublished.length]),
      action: t('Review checkpoints'), href: '#hub-evaluations', text: t('Learners cannot take: {0}.', [unpublished.map(row => t(row.title)).join('; ')]),
    }] : []),
  ];
  const learning = learners.rows.filter(row => currentCourse(row) && !currentCourse(row).completed && !blockedIds.has(row.id));
  const ready = resources.every(resource => resource.data || resource.error);
  const complete = resources.every(resource => resource.data && !resource.error);
  return <section className="hub-trainer-page">
    <HubTrainerHeader title={t('Today')} actions={<a className="hub-secondary-button" href={assignHref()}>{t('Assign training')}</a>}>
      {ready && items.length > 0 && t(items.length === 1 ? '1 thing needs you.' : '{0} things need you.', [items.length])}
    </HubTrainerHeader>
    <HubLoadProblem resource={learners}>{t('Learners could not be loaded.')}</HubLoadProblem>
    <HubLoadProblem resource={evaluations}>{t('Checkpoint results could not be loaded.')}</HubLoadProblem>
    <HubLoadProblem resource={assignments}>{t('Due dates could not be loaded.')}</HubLoadProblem>
    <section className="hub-list-card" aria-labelledby="hub-needs-you"><h2 id="hub-needs-you">{t('Needs you')}</h2>
      {!ready && <p role="status">{t('Loading…')}</p>}
      {ready && !items.length && <p>{t(complete ? 'Nothing needs you right now.' : 'Nothing found in the information that loaded.')}</p>}
      {ready && items.length > 0 && <ul>{items.map((item, index) => <li key={item.key}><div><strong>{item.title}</strong><p>{item.text}</p></div>
        <a className={index ? 'hub-secondary-button' : 'hub-primary-button'} href={item.href} aria-label={`${item.action}: ${item.title}`}>{item.action}</a></li>)}</ul>}
      <HubCheckpointLimit policies={evaluations.data}/>
      {assignments.data?.partial && <p>{t('Only the first {0} assignments were checked for due dates.', [assignments.data.assignments.length])}</p>}
    </section>
    {learning.length > 0 && <section className="hub-list-card" aria-labelledby="hub-learning-now"><h2 id="hub-learning-now">{t('Learning now')}</h2>
      <table className="hub-list-table"><thead><tr><th scope="col">{t('Learner')}</th><th scope="col">{t('Course')}</th><th scope="col">{t('Progress')}</th></tr></thead>
        <tbody>{learning.slice(0, 8).map(row => {
          const course = currentCourse(row);
          return <tr key={row.id}><th scope="row"><a href={learnerHref(row.id, 'learning')}>{row.displayName}</a></th><td data-label={t('Course')}>{t(course.title)}</td><td data-label={t('Progress')}>{t(learnerStatus(row, blockedIds).label)} · {course.percentage}%</td></tr>;
        })}</tbody></table>
    </section>}
    <HubMoreLearners learners={learners}/>
    <div className="hub-page-foot"><a href="#hub-management">{t('See all learners')}</a><HubUpdated resources={resources}/></div>
  </section>;
}
