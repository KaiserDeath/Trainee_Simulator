import { useCallback, useEffect, useRef, useState } from 'react';
import { getHubStudioLesson, runHubStudioLearning } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import HubMediaItem from './HubMediaItem';
import HubLearningReceipt from './HubLearningReceipt';
import HubLearningReference from './HubLearningReference';
import HubProgressBar from './HubProgressBar';
import HubStudioLessonText from './HubStudioLessonText';
import { formatProgressPercentage, studioLessonHref } from './hubLearningModel';
import { studioReferenceEntries } from './learningReferenceEntries';
import { studioError } from './studioDraftUi';
import { useHubResource } from './useHubResource';

function StudioLesson({ lesson, complete, onComplete, busy, answer, onAnswer }) {
  const { t } = useHubLocale();
  return <article className="hub-home-card">
    <h2 id="hub-studio-active-lesson" tabIndex={-1}>{lesson.title}</h2>
    <HubProgressBar label={t("Activity progress")} percentage={complete ? 100 : 0} />
    <HubStudioLessonText text={lesson.body}/>
    {lesson.assetId&&<HubMediaItem assetId={lesson.assetId}/>}
    {!complete && lesson.question && <fieldset disabled={busy}><legend>{lesson.question}</legend>
      {lesson.options.map((option,index)=><label key={index} className="hub-studio-checkbox">
        <input type="radio" name={lesson.id} checked={answer===index} onChange={()=>onAnswer(index)}/>{option}</label>)}
    </fieldset>}
    {complete?<p>{t('Completed')}</p>:<button type="button" className="hub-primary-button" disabled={busy||(lesson.question&&answer===null)} onClick={()=>onComplete(lesson.id,answer)}>{t(lesson.question?'Check answer':'Mark complete')}</button>}
  </article>;
}

export function HubStudioStudy({ release, lessonId, onStudyItem }) {
  const { t, locale } = useHubLocale();
  const load = useCallback(() => getHubStudioLesson(release, locale), [release, locale]);
  const resource = useHubResource(`${release}:${locale}`, load);
  const [feedback, setFeedback] = useState({});
  const [saving, setSaving] = useState(false);
  const [initialLesson, setInitialLesson] = useState(null);
  const [answers, setAnswers] = useState({});
  const [confirmed, setConfirmed] = useState({ lessons: [], courseComplete: false });
  const heading = useRef(null);
  const course = resource.data?.courses?.find(item => item.releaseId === release && item.enrolmentId);
  const modules = course?.document.modules || [];
  const lessons = modules.flatMap(module => module.lessons.map(lesson => ({module, lesson})));
  const courseComplete = Boolean(course?.completedAt || confirmed.courseComplete);
  const completed = new Set([...(course?.completedLessons || []), ...confirmed.lessons]);
  const pending = lessons.find(({lesson}) => lesson.required !== false && !completed.has(lesson.id)) || lessons.find(({lesson}) => !completed.has(lesson.id));
  const requested = lessonId && lessons.find(({lesson}) => lesson.id === lessonId);
  const active = requested || lessons.find(({lesson}) => lesson.id === initialLesson) || (courseComplete ? lessons[0] : pending) || lessons[0];
  const activeId = active?.lesson.id;
  const activeIndex = lessons.indexOf(active);
  const isComplete = completed.has(activeId);
  const next = isComplete ? (courseComplete ? null : pending) : lessons[activeIndex + 1];
  const activeFeedback = feedback[activeId];
  const busy = saving || resource.busy;

  useEffect(() => {
    if (activeId) document.getElementById('hub-studio-active-lesson')?.focus();
    else heading.current?.focus();
  }, [activeId]);

  useEffect(() => {
    if (activeId && !isComplete && !courseComplete) onStudyItem?.({kind: 'studio', releaseId: release, lessonId: activeId});
  }, [activeId, courseComplete, isComplete, onStudyItem, release]);

  function report(id, message) {
    setFeedback(previous => ({...previous, [id]: message}));
  }

  async function complete(id, choice) {
    if (!lessonId) setInitialLesson(id);
    setSaving(true);
    report(id, null);
    try {
      const { data } = await runHubStudioLearning(release, {command: 'complete', lessonId: id, choice});
      if (!data.passed) {
        report(id, {text: 'Try another answer.'});
        return;
      }
      setConfirmed(previous => ({lessons: [...previous.lessons, id], courseComplete: previous.courseComplete || Boolean(data.courseComplete)}));
      await resource.refresh();
    } catch (error) {
      const status = error?.response?.status;
      report(id, !status || status >= 500 ? {uncertain: true} : {text: studioError(error, t)});
    } finally {
      setSaving(false);
    }
  }

  async function refreshProgress() {
    const data = await resource.refresh();
    const refreshed = data?.courses?.find(item => item.releaseId === release && item.enrolmentId);
    if (refreshed && activeFeedback?.uncertain) {
      report(activeId, refreshed.completedLessons?.includes(activeId) ? null : {text: 'Progress was refreshed. You can try this lesson again.'});
    }
  }

  return <div className="hub-studio">
    <nav className="hub-player-crumbs" aria-label={t('Learning location')}>
      <a href="#/home">{t('My training')}</a>
      {course && <><span aria-hidden="true">/</span><span aria-current="page">{course.document.title}</span></>}
    </nav>
    {!course && <h1 ref={heading} tabIndex={-1}>{t('Learning workspace')}</h1>}
    {resource.busy&&!course&&<p role="status">{t('Loading course…')}</p>}
    {!resource.busy&&!course&&<p role="alert">{t('This course could not be opened.')} {resource.error && <button type="button" className="hub-secondary-button" onClick={resource.refresh}>{t('Retry')}</button>}</p>}
    {course&&<article>
      <h1>{course.document.title}</h1>
      {course.document.description && <p>{course.document.description}</p>}
      {course.document.minutes > 0 && <p className="hub-meta-label">{t('About {0} min', [course.document.minutes])}</p>}
      {active ? <>
        {lessonId && !requested && <p className="hub-inline-notice" role="status">{t('That activity is unavailable. An assigned activity is shown below.')}</p>}
        <details className="hub-player-outline">
          <summary>{t('Course syllabus')} <span>{t('{0} of {1}', [completed.size, lessons.length])}</span></summary>
          <nav aria-label={t('Course syllabus')}>
            {modules.map(module => <section key={module.id}><h3>{module.title}</h3><ol>
              {module.lessons.map(lesson => <li key={lesson.id}><a href={studioLessonHref(release, lesson.id)} aria-current={lesson.id === activeId ? 'step' : undefined}>
                <span>{lesson.title}</span><small>{t(completed.has(lesson.id) ? 'Completed' : 'Assigned')} · {formatProgressPercentage(completed.has(lesson.id) ? 100 : 0, locale)}</small>
              </a></li>)}
            </ol></section>)}
          </nav>
        </details>
        <HubLearningReference entries={studioReferenceEntries(release, modules)} moduleId={active.module.id} activeId={activeId}/>
        <p className="hub-meta-label">{active.module.title}</p>
        <StudioLesson key={activeId} lesson={active.lesson} complete={isComplete} busy={busy || activeFeedback?.uncertain} onComplete={complete}
          answer={answers[activeId] ?? null} onAnswer={answer => setAnswers(previous => ({...previous, [activeId]: answer}))}/>
        {isComplete && <HubLearningReceipt message={courseComplete ? t("Course completed.") : t("Lesson completed.")}/>}
        {activeFeedback?.text && <p role="status">{t(activeFeedback.text)}</p>}
        {(activeFeedback?.uncertain || resource.error) && <div className="hub-inline-notice">
          <p role="alert">{t(activeFeedback?.uncertain ? 'Progress could not be confirmed. Refresh to check what was saved.' : 'Course progress could not be refreshed.')}</p>
          <button type="button" className="hub-secondary-button" disabled={busy} onClick={refreshProgress}>{t('Refresh progress')}</button>
        </div>}
        <nav className="hub-player-actions" aria-label={t('Activity navigation')}>
          {activeIndex > 0 && <a className="hub-secondary-button" href={studioLessonHref(release, lessons[activeIndex - 1].lesson.id)}>{t('Previous activity')}</a>}
          {next && <a className={isComplete ? 'hub-primary-button' : 'hub-secondary-button'} href={studioLessonHref(release, next.lesson.id)}>{t('Continue to {0}', [next.lesson.title])}</a>}
          {courseComplete && <a className="hub-primary-button" href="#/home">{t('Back to training')}</a>}
        </nav>
      </> : <p>{t('No activities assigned')}</p>}
    </article>}
  </div>;
}

export default function HubStudioLearning({ courses, showResume, resumeTarget }) {
  const { t } = useHubLocale();
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const assigned = courses.filter(course=>course.enrolmentId);
  const optional = courses.filter(course=>!course.enrolmentId);
  const incomplete = assigned.filter(course=>!course.completedAt);
  const next = incomplete.find(course => course.releaseId === resumeTarget?.releaseId) || incomplete.find(course => course.studiedAt) || incomplete[0];
  const groupedByCourse = new Map();
  for (const entry of assigned) {
    if (!groupedByCourse.has(entry.courseId)) groupedByCourse.set(entry.courseId, []);
    groupedByCourse.get(entry.courseId).push(entry);
  }
  const grouped = [...groupedByCourse.values()];
  const progress = course=>course.requiredLessons?Math.round(course.completedRequired/course.requiredLessons*100):0;

  async function open(course, lessonId) {
    const from = window.location.hash;
    setBusy(true);
    setNotice('');
    try {
      await runHubStudioLearning(course.releaseId,{command:'start'});
      if (window.location.hash === from) window.location.assign(studioLessonHref(course.releaseId, lessonId));
    }catch(error){setNotice(studioError(error,t));}
    finally{setBusy(false);}
  }

  if(!courses.length)return null;
  return <div className="hub-studio">
    {notice&&<p role="alert">{notice}</p>}
    {next&&showResume&&<section className="hub-home-card hub-next-step">
      <h2>{next.document.title}</h2>
      {next.document.description && <p>{next.document.description}</p>}
      {next.document.minutes > 0 && <p className="hub-meta-label">{t('About {0} min', [next.document.minutes])}</p>}
      {resumeTarget?.title && <p><strong>{t('Next activity')}</strong> · {resumeTarget.title}</p>}
      <p>{t('{0}% complete',[progress(next)])}</p>
      <progress max={100} value={progress(next)} aria-label={t('Course progress')}/>
      <div className="hub-home-actions"><button type="button" className="hub-primary-button" disabled={busy} onClick={()=>open(next, resumeTarget?.lessonId)}>{t(next.studiedAt || resumeTarget ? 'Resume: {0}' : 'Start course: {0}',[next.document.title])}</button></div>
    </section>}
    {grouped.length>0&&<section>
      <h2>{t('Assigned to you')}</h2>
      <div className="hub-course-grid">{grouped.map(versions=>{
        const primary=versions.find(course=>course.studiedAt&&!course.completedAt)||versions.find(course=>!course.completedAt)||versions[0];
        const updates=versions.filter(course=>course!==primary&&!course.completedAt);
        const history=versions.filter(course=>course.completedAt);
        return <article key={primary.courseId} className="hub-home-card"><h3>{primary.document.title}</h3>
          <p>{t('{0}% complete',[progress(primary)])}</p>
          {(primary!==next||!showResume)&&<button type="button" className="hub-secondary-button" disabled={busy} onClick={()=>open(primary)}>{t(primary.completedAt?'Review course':primary.studiedAt?'Resume':'Start course')}</button>}
          {updates.map(update=><button key={update.releaseId} type="button" className="hub-secondary-button" disabled={busy} onClick={()=>open(update)}>{t(update.studiedAt?'Continue version {0}':'Start required update v{0}',[update.version])}</button>)}
          {history.length>0&&<details><summary>{t('Training history')}</summary><ul>{history.map(item=><li key={item.releaseId}>{t('Completed version {0}',[item.version])}</li>)}</ul></details>}
        </article>;
      })}</div>
    </section>}
    {optional.length>0&&<section>
      <h2>{t('Optional courses')}</h2>
      <div className="hub-course-grid">{optional.map(course=><article key={course.releaseId} className="hub-home-card"><h3>{course.document.title}</h3><p>{course.document.description}</p><button type="button" className="hub-secondary-button" disabled={busy} onClick={()=>open(course)}>{t('Start course')}</button></article>)}</div>
    </section>}
  </div>;
}
