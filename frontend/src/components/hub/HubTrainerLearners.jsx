import {useCallback, useRef, useState} from 'react';
import {getHubPostulanteAccounts} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubCreateLearner from './HubCreateLearner';
import HubMoreLearners from './HubMoreLearners';
import {HubCheckpointLimit, HubLoadProblem, HubTabs, HubTrainerHeader, HubUpdated} from './HubTrainerPage';
import {learnerHref} from './simulatorRoute';
import {assignHref, blockedCheckpoints, currentCourse, learnerStatus, learnerTabs} from './trainerModel';
import {useHubResource} from './useHubResource';
import {useDebounced, useTrainerLearners} from './useTrainerLearners';

function DeactivatedLearners({search}) {
  const {t} = useHubLocale();
  const load = useCallback(() => getHubPostulanteAccounts({search, status: 'deactivated', limit: 100}), [search]);
  const accounts = useHubResource('deactivated-learners', load);
  const rows = accounts.data?.postulantes || [];
  return <>
    <HubLoadProblem resource={accounts}>{t('Learners could not be loaded.')}</HubLoadProblem>
    {accounts.busy && !accounts.data && <p role="status">{t('Loading…')}</p>}
    {accounts.data && !rows.length && <p>{t('No deactivated learners match.')}</p>}
    {rows.length > 0 && <section className="hub-list-card"><table className="hub-list-table"><thead><tr><th scope="col">{t('Learner')}</th><th scope="col">{t('Username')}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}><th scope="row">{row.displayName}</th><td data-label={t('Username')}>{row.username}</td></tr>)}</tbody></table></section>}
    {accounts.data?.page?.nextCursor && <p>{t('Showing {0} of {1} learners.', [rows.length, accounts.data.page.total])} {t('Search to find others.')}</p>}
  </>;
}

export default function HubTrainerLearners({active, evaluations, allowNewHire}) {
  const {t} = useHubLocale();
  const [query, setQuery] = useState('');
  const search = useDebounced(query.trim());
  const [show, setShow] = useState('all');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(null);
  const createButton = useRef(null);
  const learners = useTrainerLearners(active, search);
  const blockedIds = new Set(blockedCheckpoints(evaluations.data).map(row => row.learnerId));
  const rows = learners.rows.map(learner => ({learner, course: currentCourse(learner), status: learnerStatus(learner, blockedIds)}))
    .filter(row => show !== 'help' || row.status.needsHelp)
    .sort((a, b) => Number(b.status.needsHelp) - Number(a.status.needsHelp) || a.learner.displayName.localeCompare(b.learner.displayName));
  function closeForm() {
    setCreating(false);
    requestAnimationFrame(() => createButton.current?.focus());
  }
  return <section className="hub-trainer-page">
    <HubTrainerHeader title={t('Learners')} actions={<>
      <button type="button" className="hub-secondary-button" ref={createButton} aria-expanded={creating} onClick={() => {setCreated(null); setCreating(value => !value);}}>{t('Add learner')}</button>
      <a className="hub-primary-button" href={assignHref()}>{t('Assign training')}</a>
    </>}/>
    {creating && <HubCreateLearner allowNewHire={allowNewHire} onStart={() => setCreated(null)} onClose={closeForm} onCreated={data => {setCreated(data); void learners.refresh();}}/>}
    {creating && created && <div className="hub-page-notice">
      <p role="status">{t('Account created. Username: {0}. Temporary password: {1}. Share it securely; it is shown only now.', [created.identity.username, created.initialPassword])}</p>
      <a className="hub-secondary-button" href={assignHref({learner: created.identity.id})}>{t('Assign course')}</a>
    </div>}
    <HubTabs tabs={learnerTabs} current="management" label={t('Learners')}/>
    <div className="hub-list-filters">
      <label>{t('Search')}<input type="search" value={query} placeholder={t('Name or username')} onChange={event => setQuery(event.target.value)}/></label>
      <label>{t('Show')}<select value={show} onChange={event => setShow(event.target.value)}>
        <option value="all">{t('Everyone')}</option><option value="help">{t('Needs help')}</option><option value="deactivated">{t('Deactivated accounts')}</option>
      </select></label>
    </div>
    {show === 'deactivated' ? <DeactivatedLearners search={search}/> : <>
      <HubLoadProblem resource={learners}>{t('Learners could not be loaded.')}</HubLoadProblem>
      <HubLoadProblem resource={evaluations}>{t('Checkpoint results could not be loaded, so status may be incomplete.')}</HubLoadProblem>
      {!learners.data && learners.busy && <p role="status">{t('Loading…')}</p>}
      {learners.data && !rows.length && <p role="status">{t(learners.rows.length || search ? 'No learners match. Change the search or choose Everyone.' : 'No learners yet. Add the first one.')}</p>}
      {rows.length > 0 && <section className="hub-list-card"><table className="hub-list-table"><thead><tr><th scope="col">{t('Learner')}</th><th scope="col">{t('Status')}</th><th scope="col">{t('Course')}</th><th scope="col">{t('Progress')}</th></tr></thead>
        <tbody>{rows.map(({learner, course, status}) => <tr key={learner.id}>
          <th scope="row"><a href={learnerHref(learner.id, 'evaluations')}>{learner.displayName}</a></th>
          <td data-label={t('Status')}><span className={status.needsHelp ? 'hub-needs-help' : undefined}>{t(status.label)}</span></td>
          <td data-label={t('Course')}>{course ? t(course.title) : '—'}{course?.others > 0 && <> {t('and {0} more', [course.others])}</>}</td>
          <td data-label={t('Progress')}>{course ? <span className="hub-list-progress"><progress max="100" value={course.percentage} aria-label={t('{0} course progress', [learner.displayName])}/>{course.percentage}%</span> : '—'}</td>
        </tr>)}</tbody></table></section>}
      <HubMoreLearners learners={learners}/>
      <HubCheckpointLimit policies={evaluations.data}/>
      <HubUpdated resources={[learners, evaluations]}/>
    </>}
  </section>;
}
