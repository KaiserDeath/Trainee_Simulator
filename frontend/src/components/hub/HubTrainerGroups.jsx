import {useCallback, useEffect, useRef, useState} from 'react';
import {getHubAssignableCourses, getHubCohorts, getHubPostulanteAccounts, saveHubCohort} from '../../api/client';
import {hubMessage, hubServerMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {HubLoadProblem, HubTabs, HubTrainerHeader, HubUpdated} from './HubTrainerPage';
import {learnerTabs} from './trainerModel';
import {useHubResource} from './useHubResource';

const loadOptions = async () => {
  const [courses, learners] = await Promise.all([getHubAssignableCourses(), getHubPostulanteAccounts()]);
  return {data: {courses: courses.data.courses || [], learners: (learners.data.postulantes || []).filter(row => row.status === 'active')}};
};
const limaToday = () => new Date().toLocaleDateString('en-CA', {timeZone: 'America/Lima'});

function GroupForm({group, onSaved, onClose}) {
  const {t} = useHubLocale();
  const options = useHubResource('group-options', loadOptions);
  const [form, setForm] = useState({title: group?.title || '', courseId: group?.courseId || '', dueOn: group?.dueOn || ''});
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const retry = useRef(null);
  const title = useRef(null);
  useEffect(() => {title.current?.focus();}, []);
  const members = new Set((group?.members || []).map(row => row.id));
  const people = (options.data?.learners || []).filter(row => !members.has(row.id));
  async function save(event) {
    event.preventDefault();
    const body = {title: form.title, courseId: form.courseId, dueOn: form.dueOn || null, expectedRevision: group?.revision || 0, learnerIds: selected};
    const fingerprint = JSON.stringify(body);
    // The same form retried keeps its key, so a lost reply cannot create a second group.
    if (retry.current?.fingerprint !== fingerprint) retry.current = {fingerprint, key: crypto.randomUUID()};
    setBusy(true);
    setError(null);
    try {
      await saveHubCohort(group?.id || null, {...body, idempotencyKey: retry.current.key});
      onSaved();
    } catch (requestError) {
      const fallback = hubMessage('The save could not be confirmed. Retry the same form safely.');
      setError(hubServerMessage(requestError?.response?.data?.error?.message || fallback, fallback));
      setBusy(false);
    }
  }
  return <form className="hub-list-card hub-group-form" onSubmit={save}>
    <h2>{group ? t('Edit {0}', [group.title]) : t('New group')}</h2>
    <HubLoadProblem resource={options}>{t('Learners and courses could not be loaded.')}</HubLoadProblem>
    <label>{t('Group name')}<input ref={title} required maxLength={200} value={form.title} onChange={event => setForm({...form, title: event.target.value})}/></label>
    <label>{t('Course')}<select required disabled={Boolean(group)} value={form.courseId} onChange={event => setForm({...form, courseId: event.target.value})}>
      <option value="">{t('Choose a course')}</option>
      {group && !options.data?.courses.some(row => row.id === group.courseId) && <option value={group.courseId}>{t(group.courseTitle)}</option>}
      {(options.data?.courses || []).map(row => <option key={row.id} value={row.id}>{t(row.title)}</option>)}
    </select></label>
    <label>{t('Target date (optional)')}<input type="date" min="2000-01-01" max="2100-12-31" value={form.dueOn} onChange={event => setForm({...form, dueOn: event.target.value})}/></label>
    <fieldset className="hub-choice-list" disabled={busy}><legend>{t(group ? 'Add learners. Current members stay.' : 'Who is in it?')}</legend>
      {people.map(row => <label key={row.id} className="hub-choice"><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(event.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))}/><span>{row.displayName || row.username}</span></label>)}
      {options.data && !people.length && <p>{t('No other active learners.')}</p>}
    </fieldset>
    {selected.length > 100 && <p role="alert">{t('Choose at most 100 learners at a time.')}</p>}
    {error && <p role="alert">{t(error)}</p>}
    <div className="hub-form-actions"><button className="hub-primary-button" disabled={busy || selected.length > 100 || (!group && !selected.length)}>{t(busy ? 'Saving…' : 'Save group')}</button>
      <button type="button" className="hub-secondary-button" disabled={busy} onClick={onClose}>{t('Cancel')}</button></div>
  </form>;
}

export default function HubTrainerGroups({active}) {
  const {t, formatDate} = useHubLocale();
  const [cursors, setCursors] = useState([null]);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const createButton = useRef(null);
  const cursor = cursors.at(-1);
  const load = useCallback(() => getHubCohorts(cursor), [cursor]);
  const groups = useHubResource('trainer-groups', load, active);
  const rows = groups.data?.cohorts || [];
  function close() {
    setEditing(null);
    requestAnimationFrame(() => createButton.current?.focus());
  }
  return <section className="hub-trainer-page">
    <HubTrainerHeader title={t('Learners')} actions={<button type="button" ref={createButton} className="hub-primary-button" onClick={() => {setNotice(null); setEditing({group: null});}}>{t('New group')}</button>}/>
    <HubTabs tabs={learnerTabs} current="groups" label={t('Learners')}/>
    {notice && <p className="hub-page-notice" role="status">{t(notice)}</p>}
    {editing && <GroupForm key={editing.group?.id || 'new'} group={editing.group} onClose={close} onSaved={() => {close(); setNotice('Group saved. Progress and results are unchanged.'); void groups.refresh();}}/>}
    <HubLoadProblem resource={groups}>{t('Groups could not be loaded.')}</HubLoadProblem>
    {!groups.data && groups.busy && <p role="status">{t('Loading…')}</p>}
    {groups.data && !rows.length && <p>{t('No groups yet. A group gives several learners the same course and target date.')}</p>}
    {rows.length > 0 && <section className="hub-list-card"><table className="hub-list-table"><thead><tr><th scope="col">{t('Group')}</th><th scope="col">{t('Course')}</th><th scope="col">{t('Members')}</th><th scope="col">{t('Target date')}</th><th scope="col">{t('Actions')}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <th scope="row">{row.title}</th><td data-label={t('Course')}>{t(row.courseTitle)}</td>
        <td data-label={t('Members')}><details><summary>{t(row.members?.length === 1 ? '1 learner' : '{0} learners', [row.members?.length || 0])}</summary><ul>{(row.members || []).map(member => <li key={member.id}>{member.displayName}</li>)}</ul></details></td>
        <td data-label={t('Target date')}>{row.dueOn ? formatDate(`${row.dueOn}T00:00:00Z`, {dateStyle: 'medium', timeZone: 'UTC'}) : t('No target date')}{row.dueOn && row.dueOn < limaToday() && <small className="hub-needs-help">{t('Date passed')}</small>}</td>
        <td data-label={t('Actions')}><button type="button" className="hub-secondary-button" aria-label={t('Edit {0}', [row.title])} onClick={() => {setNotice(null); setEditing({group: row});}}>{t('Edit')}</button></td>
      </tr>)}</tbody></table></section>}
    <div className="hub-form-actions">
      {cursors.length > 1 && <button type="button" className="hub-secondary-button" disabled={groups.busy} onClick={() => setCursors(cursors.slice(0, -1))}>{t('Previous groups')}</button>}
      {groups.data?.nextCursor && <button type="button" className="hub-secondary-button" disabled={groups.busy} onClick={() => setCursors([...cursors, groups.data.nextCursor])}>{t('More groups')}</button>}
    </div>
    <HubUpdated resources={[groups]}/>
  </section>;
}
