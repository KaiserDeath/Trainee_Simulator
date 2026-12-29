import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, CircleCheck } from 'lucide-react';
import { getHubStudioCourse, getHubStudioCourses, getHubWorkspaceCatalog, runHubStudioCommand } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import HubContentStudio from './HubContentStudio';
import HubTrainerCourseTable from './HubTrainerCourseTable';
import { HubMediaThumbnail } from './HubMediaItem';
import HubStudioEditor from './HubStudioEditor';
import HubStudioAudience from './HubStudioAudience';
import { emptyStudioAudience, starterDocument, studioError } from './studioDraftUi';
import { useHubResource } from './useHubResource';
import { WorkspaceDialog } from '../layout/WorkspaceDialog';

/** `header` turns on the trainer page: one table of every course, with assignment on its own page. */
export default function HubStudioCourses({ active, canEditLegacy, routeCourseId, onNavigateCourse, header }) {
  const { t } = useHubLocale();
  const catalog = useHubResource('hub-studio-catalog', getHubStudioCourses, active);
  const { refresh: refreshCatalog } = catalog;
  const operatorCatalog = useHubResource('hub-course-catalog', getHubWorkspaceCatalog, Boolean(header && active));
  const [viewing, setViewing] = useState(null);
  const [course, setCourse] = useState(null);
  const flush = useRef(null);
  const [editorKey, setEditorKey] = useState(0);
  const [contentLanguage, setContentLanguage] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [assigning, setAssigning] = useState(null);
  const [audience, setAudience] = useState(emptyStudioAudience);
  const [assignError, setAssignError] = useState('');
  const [assignResult, setAssignResult] = useState(null);
  const assignmentPending = useRef(false);
  const assignmentTitle = useRef(null);
  const assignmentError = useRef(null);
  const loadRoute = useCallback(()=>getHubStudioCourse(routeCourseId),[routeCourseId]);
  const directCourse = useHubResource(routeCourseId,loadRoute,Boolean(routeCourseId&&course?.id!==routeCourseId));
  const editorVisible=Boolean(routeCourseId&&course?.id===routeCourseId);
  const directData=directCourse.data?.courses?.[0];
  useEffect(() => {
    if (assignResult !== null) assignmentTitle.current?.focus();
    if (assignError) assignmentError.current?.focus();
  }, [assignResult, assignError]);
  useEffect(()=>{
    if(!active)return;
    const refresh=()=>{if(document.visibilityState==='visible')void refreshCatalog();};
    window.addEventListener('focus',refresh);
    return()=>window.removeEventListener('focus',refresh);
  },[active,refreshCatalog]);

  useEffect(()=>{
    if(!directData||directData.id!==routeCourseId||directData.id===course?.id)return;
    let active=true;
    queueMicrotask(async()=>{
      if(flush.current&&!await flush.current()){
        if(active&&course)await onNavigateCourse(course.id);
        return;
      }
      if(!active)return;
      setCourse(directData);
      setEditorKey(value=>value+1);
    });
    return()=>{active=false;};
  },[directData,course,routeCourseId,onNavigateCourse]);

  async function request(action) {
    setBusy(true);
    setNotice('');
    try {
      await action();
    } catch (error) {
      setNotice(studioError(error, t));
    } finally {
      setBusy(false);
    }
  }

  async function open(id) {
    if(course?.id!==id&&flush.current&&!await flush.current()){
      if(course)await onNavigateCourse(course.id);
      return;
    }
    const { data } = await getHubStudioCourse(id);
    const next = data.courses[0];
    if (!next) throw new Error('Missing course');
    setCourse(next);
    setEditorKey(key => key + 1);
    if(routeCourseId!==id)await onNavigateCourse(id);
  }

  async function edit(entry) {
    if (!entry.releaseId && entry.liveNumber) await runHubStudioCommand(entry.id, { command: 'edit' });
    await open(entry.id);
  }

  async function create(document = starterDocument(t('Untitled course'))) {
    const id = crypto.randomUUID();
    await runHubStudioCommand(id, { command: 'create', document });
    await open(id);
  }

  async function duplicate(entry) {
    const { data } = await getHubStudioCourse(entry.id);
    const source = data.courses[0].document;
    await create({ ...source, title: t('Copy of {0}',[source.title]), titleEs: source.titleEs ? t('Copy of {0}',[source.titleEs]) : '' });
  }

  async function assign(event) {
    event.preventDefault();
    if (assignmentPending.current || assignResult !== null || (!audience.learnerIds.length && !audience.cohortIds.length)) return;
    assignmentPending.current = true;
    setBusy(true);
    setAssignError('');
    try {
      const { data } = await runHubStudioCommand(assigning.id, { command: 'assign', audience });
      if (!Number.isInteger(data?.assigned) || data.assigned < 0) {
        setAssignError('The course assignment could not be confirmed. Try again.');
        return;
      }
      setAssignResult(data.assigned);
      void catalog.refresh();
    } catch (error) {
      setAssignError(studioError(error,t));
    } finally {
      assignmentPending.current = false;
      setBusy(false);
    }
  }


  const cards = catalog.data?.courses?.filter(row =>
    row.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) &&
    (filter==='all'||(filter==='live'&&row.liveNumber)||(filter==='drafts'&&row.draftStatus==='draft')||(filter==='review'&&row.draftStatus==='pending_review'))) || [];
  const operatorCourses = (operatorCatalog.data?.courses || []).filter(row => ['all','live'].includes(filter) && t(row.title).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .map(row => ({ ...row, moduleCount: (operatorCatalog.data.modules || []).filter(module => module.course_id === row.id).length }));
  const newCourse = <button type="button" className="hub-primary-button" onClick={()=>request(()=>create())} disabled={busy}>{t(header ? 'New course' : '+ New Course')}</button>;
  if (header && viewing && !routeCourseId) return <section className="hub-trainer-page">
    <button type="button" className="hub-back-link hub-back-button" onClick={()=>setViewing(null)}><ArrowLeft size={18} aria-hidden="true"/>{t('Courses')}</button>
    <h1>{t(viewing.title)}</h1>
    <HubContentStudio canEdit={false} catalogResource={operatorCatalog} onlyCourseId={viewing.id}/>
  </section>;
  return <>
    {course&&<div className="hub-studio" hidden={!editorVisible}>
      {editorVisible&&notice&&<p role="status">{notice}</p>}
      <HubStudioEditor key={editorKey} course={course}
        language={contentLanguage?.courseId===course.id ? contentLanguage.language : 'en'}
        setLanguage={language=>setContentLanguage({courseId:course.id,language})} flushRef={flush} onExit={async()=>{await onNavigateCourse();await catalog.refresh();}} onReload={()=>request(()=>open(course.id))} onUpdate={async data=>{
        await request(async()=>{await catalog.refresh();await open(course.id);});
        if(data.state==='published')setNotice(t('Published. {0} new assignments.',[data.assigned||0]));
        else if(data.state==='pending_review')setNotice(t('Sent for approval.'));
      }}/>
    </div>}
    <div className={header ? 'hub-studio hub-trainer-page' : 'hub-studio'} hidden={editorVisible}>
    {header?.(catalog.data?.enabled ? newCourse : null)}
    {routeCourseId&&directCourse.busy&&<p role="status">{t('Loading course…')}</p>}
    {routeCourseId&&directCourse.error&&<p role="alert">{t('This course could not be opened.')} <button type="button" onClick={directCourse.refresh}>{t('Retry')}</button></p>}
    {catalog.busy&&!catalog.data&&<p role="status">{t('Loading courses…')}</p>}
    {catalog.error&&<p role="alert">{t('Courses could not be loaded.')} <button type="button" onClick={catalog.refresh}>{t('Retry')}</button></p>}
    {notice&&<p className="hub-page-notice" role="status">{notice}</p>}
    {header && operatorCatalog.error && <p role="alert">{t('Operator courses could not be loaded.')} <button type="button" onClick={operatorCatalog.refresh}>{t('Retry')}</button></p>}
    {(catalog.data?.enabled || header) && <>
      <div className="hub-studio-toolbar">
        <label>{t('Search courses')}<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <label>{t('Status')}<select value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">{t('All')}</option><option value="live">{t('Live')}</option><option value="drafts">{t('Drafts')}</option><option value="review">{t('Needs review')}</option></select></label>
        {!header && newCourse}
      </div>
      {catalog.data?.canReview&&catalog.data.courses.some(entry=>entry.draftStatus==='pending_review')&&<button type="button" className="hub-secondary-button" onClick={()=>setFilter(filter==='review'?'all':'review')}>{t('Needs review')}</button>}
      {catalog.data?.notifications?.length>0&&<details className="hub-studio-notices"><summary>{t('Course notifications')}</summary><ul>{catalog.data.notifications.map(item=><li key={item.id}><button type="button" onClick={()=>request(()=>open(item.courseId))}>{t(item.event==='review'?'Course ready for review':item.event==='published'?'Course published':'Changes requested')}</button></li>)}</ul></details>}
      {header ? cards.length + operatorCourses.length > 0 && <HubTrainerCourseTable operatorCourses={operatorCourses} studioCourses={cards} busy={busy} onView={setViewing} onEdit={entry=>request(()=>edit(entry))} onDuplicate={entry=>request(()=>duplicate(entry))}/> : <div className="hub-course-grid">{cards.map(entry=><article className="hub-home-card hub-studio-card" key={entry.id}>
        {entry.coverAssetId?<HubMediaThumbnail assetId={entry.coverAssetId} fallback={<BookOpen size={26} aria-hidden="true"/>}/>:<div className="hub-studio-cover"><BookOpen size={26} aria-hidden="true"/></div>}
        <h2>{entry.title}</h2>
        <p className="hub-studio-status" data-state={entry.draftStatus||'live'}>{entry.liveNumber?t('Live v{0}',[entry.liveNumber]):t(entry.draftStatus==='pending_review'?'In review':'Draft')}{entry.liveNumber&&entry.draftStatus&&' · '}{entry.liveNumber&&entry.draftStatus&&t(entry.draftStatus==='pending_review'?'In review':'Draft changes')}</p>
        <p>{t('{0} modules',[entry.moduleCount])}{entry.minutes?` · ${t('{0} min',[entry.minutes])}`:''} · {t('{0} enrolled',[entry.enrolled])}</p>
        <div className="hub-home-actions">
          <button type="button" className="hub-secondary-button" disabled={busy} onClick={()=>request(()=>edit(entry))}>{t(entry.draftStatus==='pending_review'?'Open review':'Edit')}</button>
          {entry.liveNumber&&<button type="button" className="hub-secondary-button" disabled={busy} onClick={()=>{
            setAudience(emptyStudioAudience);
            setAssignError('');
            setAssignResult(null);
            setAssigning(entry);
          }}>{t('Assign')}</button>}
          <button type="button" className="hub-secondary-button" disabled={busy} onClick={()=>request(()=>duplicate(entry))}>{t('Duplicate')}</button>
        </div>
      </article>)}</div>}
      {!cards.length&&!(header&&operatorCourses.length)&&!(header&&(catalog.busy||operatorCatalog.busy))&&<p>{t('No courses match your search.')}</p>}
      {!header&&<h2>{t('Existing simulator courses')}</h2>}
    </>}
    {!header&&<HubContentStudio canEdit={canEditLegacy}/>}
    {assigning&&<WorkspaceDialog
      title={t(assignResult === null ? 'Assign course' : assignResult > 0 ? 'Course assigned' : 'No new assignments')}
      description={assigning.title}
      titleRef={assignmentTitle}
      icon={assignResult > 0 ? <CircleCheck size={22} /> : <BookOpen size={22} />}
      tone={assignResult > 0 ? 'success' : 'neutral'}
      onDismiss={()=>setAssigning(null)}
      busy={busy}
    >
      {assignResult === null ? <form onSubmit={assign}>
        <HubStudioAudience value={audience} onChange={value => { setAudience(value); setAssignError(''); }} assignOnly disabled={busy}/>
        {assignError&&<p className="work-dialog-error" role="alert" tabIndex={-1} ref={assignmentError}>{t(assignError)}</p>}
        <footer className="work-dialog-actions">
          <button type="button" className="work-button" disabled={busy} onClick={()=>setAssigning(null)}>{t('Cancel')}</button>
          <button type="submit" className="work-button work-button-primary" disabled={busy||(!audience.learnerIds.length&&!audience.cohortIds.length)}>{t(busy ? 'Assigning…' : 'Assign course')}</button>
        </footer>
      </form> : <>
        <p className="work-dialog-feedback" role="status">{assignResult > 0
          ? t(assignResult === 1 ? '1 new assignment' : '{0} new assignments', [assignResult])
          : t('The selected learners may already have this course or may be outside your support access.')}</p>
        <footer className="work-dialog-actions">
          <button type="button" className="work-button work-button-primary" onClick={()=>setAssigning(null)}>{t('Close')}</button>
        </footer>
      </>}
    </WorkspaceDialog>}
  </div></>;
}
