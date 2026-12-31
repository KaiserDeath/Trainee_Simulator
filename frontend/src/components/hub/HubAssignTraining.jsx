import {useCallback, useEffect, useRef, useState} from 'react';
import {CircleCheck} from 'lucide-react';
import {assignHubCourse, getHubAssignableCourses, getHubStudioAudience, getHubStudioCourses, previewHubStudioAudience, runHubStudioCommand} from '../../api/client';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {assignmentFailure, unconfirmedAssignment} from './assignmentFailure';
import HubMoreLearners from './HubMoreLearners';
import {HubLoadProblem, HubTrainerHeader} from './HubTrainerPage';
import {emptyStudioAudience, studioError} from './studioDraftUi';
import {activeEnrolments} from './trainerModel';
import {useHubResource} from './useHubResource';
import {useDebounced, useTrainerLearners} from './useTrainerLearners';

const LEARNER_LIMIT = 100, GROUP_LIMIT = 10;
const studioAudience = (people, groups, dueOn) => ({...emptyStudioAudience, learnerIds: people, cohortIds: groups, dueOn: dueOn || null});

function Choice({type, name, checked, disabled, onChange, label, info}) {
  return <label className="hub-choice"><input type={type} name={name} checked={checked} disabled={disabled} onChange={onChange}/><span>{label}</span>{info && <small>{info}</small>}</label>;
}

/** Give one course to any number of people. Operator courses and authored courses use their own server commands. */
async function assignOperatorCourse(courseId, people) {
  const results = [];
  for (const person of people) {
    try {
      const {data} = await assignHubCourse(person.id, courseId);
      if (data?.enrolment?.id || data?.enrolment?.existing === true) results.push({person, state: data.enrolment.existing ? 'existing' : 'assigned'});
      else results.push({person, state: 'failed', reason: unconfirmedAssignment, retry: true});
    } catch (error) {results.push({person, state: 'failed', ...assignmentFailure(error)});}
  }
  return results;
}

/** Names who was left out, grouped by the reason the server gave. */
function NotAssigned({failed, everyone}) {
  const {t} = useHubLocale();
  const groups = new Map();
  for (const row of failed) {
    const reason = t(row.reason);
    groups.set(reason, [...(groups.get(reason) || []), row.person.name || t('Learner')]);
  }
  return [...groups].map(([reason, names]) => <p key={reason}>{!(everyone && groups.size === 1) && <>{t('Not assigned: {0}.', [names.join(', ')])} </>}{reason}</p>);
}

export default function HubAssignTraining({query}) {
  const {t} = useHubLocale();
  const params = new URLSearchParams(query);
  const [courseId, setCourseId] = useState(params.get('course') || '');
  const [people, setPeople] = useState(() => params.get('learner') ? [{id: params.get('learner'), name: null}] : []);
  const [groups, setGroups] = useState([]);
  const [dueOn, setDueOn] = useState('');
  const [searchText, setSearchText] = useState('');
  const search = useDebounced(searchText.trim());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const heading = useRef(null);
  const errorNotice = useRef(null);
  const operatorCourses = useHubResource('assignable-courses', getHubAssignableCourses);
  const studioCourses = useHubResource('assignable-studio-courses', getHubStudioCourses);
  const courses = [
    ...(operatorCourses.data?.courses || []).map(row => ({id: row.id, title: t(row.title), info: t('Operator course')})),
    ...(studioCourses.data?.courses || []).filter(row => row.liveNumber).map(row => ({id: row.id, title: row.title, studio: true, info: row.minutes ? t('{0} min', [row.minutes]) : t(row.moduleCount === 1 ? '1 module' : '{0} modules', [row.moduleCount])})),
  ];
  const course = courses.find(row => row.id === courseId);
  const learners = useTrainerLearners(!course?.studio, search);
  const selection = [...people.map(row => row.id), ...groups.map(row => row.id)].join(',');
  const loadAudience = useCallback(() => getHubStudioAudience(search, selection), [search, selection]);
  const audience = useHubResource('assign-audience', loadAudience, Boolean(course?.studio));
  const preview = useCallback(() => previewHubStudioAudience(studioAudience(people.map(row => row.id), groups.map(row => row.id), null)), [people, groups]);
  const eligible = useHubResource('assign-preview', preview, Boolean(course?.studio && selection));
  const source = course?.studio ? audience : learners;
  const listed = course?.studio ? (audience.data?.people || []).map(row => ({id: row.id, name: row.label}))
    : learners.rows.map(row => {
      const enrolments = activeEnrolments(row);
      const has = course && enrolments.some(item => item.course?.id === course.id);
      return {id: row.id, name: row.displayName, info: has ? t('Already has this course') : enrolments.length ? t(enrolments.length === 1 ? '1 course' : '{0} courses', [enrolments.length]) : t('No course yet')};
    });
  const byId = new Map(listed.map(row => [row.id, row]));
  // A selected person stays visible when the search changes.
  const shown = [...people.filter(row => row.name && !byId.has(row.id)), ...listed];
  const chosen = people.map(row => byId.get(row.id) || row);
  const unknown = source.data && !source.busy && !search && !learners.hasMore ? chosen.filter(row => !row.name) : [];
  const total = people.length + groups.length;
  const tooMany = people.length > LEARNER_LIMIT || groups.length > GROUP_LIMIT;
  useEffect(() => {if (result) heading.current?.focus();}, [result]);
  useEffect(() => {if (error) errorNotice.current?.focus();}, [error]);

  const flip = (list, setList, row) => {setError(null); setList(list.some(item => item.id === row.id) ? list.filter(item => item.id !== row.id) : [...list, {id: row.id, name: row.name}]);};
  function chooseCourse(next) {
    setCourseId(next.id);
    setError(null);
    if (!next.studio) {setGroups([]); setDueOn('');}
  }
  async function submit(event) {
    event.preventDefault();
    if (!course || !total || tooMany || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (course.studio) {
        const {data} = await runHubStudioCommand(course.id, {command: 'assign', audience: studioAudience(people.map(row => row.id), groups.map(row => row.id), dueOn)});
        if (!Number.isInteger(data?.assigned) || data.assigned < 0) setError({text: t(unconfirmedAssignment)});
        else setResult({title: course.title, assigned: data.assigned});
      } else {
        const results = await assignOperatorCourse(course.id, chosen);
        const failed = results.filter(row => row.state === 'failed');
        const count = state => results.filter(row => row.state === state).length;
        if (failed.length === results.length) setError({failed});
        else setResult({title: course.title, assigned: count('assigned'), existing: count('existing'), failed, names: results.filter(row => row.state === 'assigned').map(row => row.person.name).filter(Boolean)});
      }
    } catch (requestError) {setError({text: studioError(requestError, t)});}
    finally {setBusy(false);}
  }
  function again(remaining = []) {
    setPeople(remaining);
    setGroups([]);
    setDueOn('');
    setSearchText('');
    setResult(null);
  }
  const target = total === 1 ? chosen[0]?.name || groups[0]?.name : null;

  return <section className="hub-trainer-page hub-assign-page">
    <HubTrainerHeader title={t('Assign training')}/>
    {result ? <section className="hub-list-card hub-assign-done">
      {result.assigned > 0 && <span className="hub-step-done-icon"><CircleCheck size={26} aria-hidden="true"/></span>}
      <h2 ref={heading} tabIndex={-1}>{result.assigned === 0 ? t('No new assignments') : result.names?.length === 1 ? t('{0} was assigned to {1}.', [result.title, result.names[0]]) : t(result.assigned === 1 ? '{0} was assigned to 1 learner.' : '{0} was assigned to {1} learners.', [result.title, result.assigned])}</h2>
      {result.existing > 0 && <p>{t(result.existing === 1 ? '1 learner already had it and keeps their progress.' : '{0} learners already had it and keep their progress.', [result.existing])}</p>}
      {result.assigned === 0 && !result.existing && <p>{t('The selected learners may already have this course or may be outside your support access.')}</p>}
      {result.failed?.length > 0 && <div role="alert"><NotAssigned failed={result.failed}/></div>}
      <div className="hub-form-actions">
        {result.failed?.some(row => row.retry) ? <button type="button" className="hub-primary-button" onClick={() => again(result.failed.filter(row => row.retry).map(row => row.person))}>{t('Try those again')}</button> : <a className="hub-primary-button" href="#hub-management">{t('Go to learners')}</a>}
        <button type="button" className="hub-secondary-button" onClick={() => again()}>{t('Assign more')}</button>
      </div>
    </section> : <form onSubmit={submit}>
      <HubLoadProblem resource={operatorCourses}>{t('Operator courses could not be loaded.')}</HubLoadProblem>
      <HubLoadProblem resource={studioCourses}>{t('Courses made in the Hub could not be loaded.')}</HubLoadProblem>
      <fieldset className="hub-choice-list" disabled={busy}><legend>{t('Which course?')}</legend>
        {!courses.length && <p role="status">{t(operatorCourses.busy || studioCourses.busy ? 'Loading courses…' : 'No course is available to assign.')}</p>}
        {courses.map(row => <Choice key={row.id} type="radio" name="course" checked={row.id === courseId} onChange={() => chooseCourse(row)} label={row.title} info={row.info}/>)}
      </fieldset>
      <fieldset className="hub-choice-list" disabled={busy}><legend>{t('Who is it for?')}</legend>
        <label className="hub-choice-search">{t(course?.studio ? 'Find people or groups' : 'Find people')}<input type="search" value={searchText} placeholder={t('Name or username')} onChange={event => setSearchText(event.target.value)}/></label>
        <HubLoadProblem resource={source}>{t('Learners could not be loaded.')}</HubLoadProblem>
        {source.busy && !source.data && <p role="status">{t('Loading…')}</p>}
        <div className="hub-choice-scroll">
          {course?.studio && [...groups.filter(row => !(audience.data?.cohorts || []).some(item => item.id === row.id)), ...(audience.data?.cohorts || []).map(row => ({id: row.id, name: row.label}))].map(row =>
            <Choice key={row.id} type="checkbox" checked={groups.some(item => item.id === row.id)} onChange={() => flip(groups, setGroups, row)} label={row.name} info={t('Group')}/>)}
          {shown.map(row => <Choice key={row.id} type="checkbox" checked={people.some(item => item.id === row.id)} onChange={() => flip(people, setPeople, row)} label={row.name} info={row.info}/>)}
        </div>
        {source.data && !shown.length && !(audience.data?.cohorts?.length && course?.studio) && <p>{t('No learners match.')}</p>}
        {!course?.studio && <HubMoreLearners learners={learners}/>}
        {course && !course.studio && <p>{t('Groups have their own operator course.')} <a href="#hub-groups">{t('See groups')}</a></p>}
      </fieldset>
      {course?.studio && <label className="hub-due-date">{t('Due date (optional)')}<input type="date" value={dueOn} disabled={busy} onChange={event => setDueOn(event.target.value)}/></label>}
      {unknown.length > 0 && <p role="alert">{t('The learner in this link is not available.')} <button type="button" onClick={() => setPeople(people.filter(row => !unknown.some(item => item.id === row.id)))}>{t('Remove')}</button></p>}
      {tooMany && <p role="alert">{t('Choose at most {0} learners and {1} groups at a time.', [LEARNER_LIMIT, GROUP_LIMIT])}</p>}
      {error && <div role="alert" ref={errorNotice} tabIndex={-1}>{error.failed ? <NotAssigned failed={error.failed} everyone/> : <p>{error.text}</p>}</div>}
      <div className="hub-form-actions"><button type="submit" className="hub-primary-button" disabled={busy || !course || !total || tooMany || unknown.length > 0}>{busy ? t('Assigning…') : target ? t('Assign to {0}', [target]) : total ? t('Assign to {0} selected', [total]) : t('Assign')}</button>
        <span role="status">{!course ? t('Choose a course.') : !total ? t('Choose at least one person or group.') : course.studio && eligible.data && !eligible.busy ? t(eligible.data.count === 1 ? '1 learner can receive it.' : '{0} learners can receive it.', [eligible.data.count ?? 0]) : t('Anyone who already has it keeps their progress.')}</span></div>
    </form>}
  </section>;
}
