import { useCallback, useEffect, useState } from 'react';
import { getHubStudioLesson, runHubStudioLearning } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import HubLearningReference from './HubLearningReference';
import HubLessonLayout, { HubBackLink, HubNextLink, HubStepDone } from './HubLessonLayout';
import HubMediaItem from './HubMediaItem';
import HubStudioLessonText from './HubStudioLessonText';
import { studioLessonHref } from './hubLearningModel';
import { studioReferenceEntries } from './learningReferenceEntries';
import { studioError } from './studioDraftUi';
import { useHubResource } from './useHubResource';

function StudioLesson({ lesson, complete, onComplete, busy, answer, onAnswer, feedback }) {
  const { t } = useHubLocale();
  return <article className="hub-activity-card">
    <header className="hub-activity-header">
      <h2 id="hub-studio-active-lesson" tabIndex={-1}>{lesson.title}</h2>
      {complete && <span className="hub-status is-complete">{t('Completed')}</span>}
    </header>
    <HubStudioLessonText text={lesson.body}/>
    {lesson.assetId&&<HubMediaItem assetId={lesson.assetId}/>}
    {!complete && lesson.question && <fieldset className="hub-checklist" disabled={busy}><legend>{lesson.question}</legend>
      {lesson.options.map((option,index)=><label key={index}>
        <input type="radio" name={lesson.id} checked={answer===index} onChange={()=>onAnswer(index)}/><span>{option}</span></label>)}
    </fieldset>}
    {feedback}
    {!complete && <div className="hub-lesson-actions">
      <button type="button" className="hub-primary-button" disabled={busy||(lesson.question&&answer===null)} onClick={()=>onComplete(lesson,answer)}>{t(lesson.question?'Check answer':'Complete and continue')}</button>
    </div>}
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
  const course = resource.data?.courses?.find(item => item.releaseId === release && item.enrolmentId);
  const modules = course?.document.modules || [];
  const lessons = modules.flatMap(module => module.lessons.map(lesson => ({module, lesson})));
  const courseComplete = Boolean(course?.completedAt || confirmed.courseComplete);
  const completed = new Set([...(course?.completedLessons || []), ...confirmed.lessons]);
  const nextPending = done => lessons.find(({lesson}) => lesson.required !== false && !done.has(lesson.id)) || lessons.find(({lesson}) => !done.has(lesson.id));
  const pending = nextPending(completed);
  const requested = lessonId && lessons.find(({lesson}) => lesson.id === lessonId);
  const active = requested || lessons.find(({lesson}) => lesson.id === initialLesson) || (courseComplete ? lessons[0] : pending) || lessons[0];
  const activeId = active?.lesson.id;
  const isComplete = completed.has(activeId);
  const activeFeedback = feedback[activeId];
  const busy = saving || resource.busy;

  useEffect(() => {
    const heading = document.getElementById(activeId ? 'hub-studio-active-lesson' : 'hub-studio-unavailable');
    heading?.focus({preventScroll: true});
    if (activeId) window.scrollTo(0, 0);
  }, [activeId]);

  useEffect(() => {
    if (activeId && !isComplete && !courseComplete) onStudyItem?.({kind: 'studio', releaseId: release, lessonId: activeId});
  }, [activeId, courseComplete, isComplete, onStudyItem, release]);

  function report(id, message) {
    setFeedback(previous => ({...previous, [id]: message}));
  }

  async function complete({ id, question }, choice) {
    const from = window.location.hash;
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
      // A checked answer stays on screen; a lesson that was only read moves straight on.
      const next = !question && !data.courseComplete && nextPending(new Set([...completed, id]));
      if (next && window.location.hash === from) window.location.assign(studioLessonHref(release, next.lesson.id));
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

  if (!course) return <>
    <HubBackLink href="#/home">{t('My course')}</HubBackLink>
    <h1 id="hub-studio-unavailable" tabIndex={-1}>{t('Learning workspace')}</h1>
    {resource.busy ? <p role="status">{t('Loading course…')}</p>
      : <p role="alert">{t('This course could not be opened.')} {resource.error && <button type="button" className="hub-secondary-button" onClick={resource.refresh}>{t('Retry')}</button>}</p>}
  </>;
  const step = lessons.length > 0 && t('Lesson {0} of {1}', [lessons.indexOf(active) + 1, lessons.length]);
  const items = lessons.map(({lesson}) => ({
    id: lesson.id, title: lesson.title, kind: t(lesson.question ? 'Question' : 'Read'),
    active: lesson.id === activeId, complete: completed.has(lesson.id), percentage: 0, href: studioLessonHref(release, lesson.id),
  }));
  const notice = <>
    {activeFeedback?.text && <p role="status">{t(activeFeedback.text)}</p>}
    {(activeFeedback?.uncertain || resource.error) && <div className="hub-inline-notice">
      <p role="alert">{t(activeFeedback?.uncertain ? 'Progress could not be confirmed. Refresh to check what was saved.' : 'Course progress could not be refreshed.')}</p>
      <button type="button" className="hub-secondary-button" disabled={busy} onClick={refreshProgress}>{t('Refresh progress')}</button>
    </div>}
  </>;
  return <HubLessonLayout title={course.document.title} step={step} items={items}>
    {!active && <p>{t('No activities assigned')}</p>}
    {active && <>
      {lessonId && !requested && <p className="hub-inline-notice" role="status">{t('That activity is unavailable. An assigned activity is shown below.')}</p>}
      <StudioLesson key={activeId} lesson={active.lesson} complete={isComplete} busy={busy || activeFeedback?.uncertain} onComplete={complete} feedback={notice}
        answer={answers[activeId] ?? null} onAnswer={answer => setAnswers(previous => ({...previous, [activeId]: answer}))}/>
      {courseComplete ? <HubStepDone title={t('{0} is done', [course.document.title])} focus={confirmed.courseComplete}
        action={<a className="hub-primary-button" href="#/home">{t('Back to my course')}</a>}>{t('Your progress is saved.')}</HubStepDone>
        : isComplete && pending && <p className="hub-lesson-next" role="status"><HubNextLink href={studioLessonHref(release, pending.lesson.id)}>{t('Next: {0}', [pending.lesson.title])}</HubNextLink></p>}
      <HubLearningReference entries={studioReferenceEntries(release, modules)} moduleId={active.module.id} activeId={activeId}/>
    </>}
  </HubLessonLayout>;
}

const courseProgress = course => course.requiredLessons ? Math.round(course.completedRequired / course.requiredLessons * 100) : 0;

function useOpenCourse() {
  const { t } = useHubLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function open(course, lessonId) {
    const from = window.location.hash;
    setBusy(true);
    setError('');
    try {
      await runHubStudioLearning(course.releaseId, {command: 'start'});
      if (window.location.hash === from) window.location.assign(studioLessonHref(course.releaseId, lessonId));
    } catch (failure) {
      setError(studioError(failure, t));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, open };
}

export function HubStudioNextStep({ course, resumeTarget }) {
  const { t } = useHubLocale();
  const { busy, error, open } = useOpenCourse();
  const progress = courseProgress(course);
  return <section className="hub-continue" aria-labelledby="hub-next-title">
    <div>
      <p>{t('Your next step')}</p>
      <h2 id="hub-next-title">{course.document.title}</h2>
      {(resumeTarget?.title || course.document.description) && <p>{resumeTarget?.title || course.document.description}</p>}
      <p>{t('{0}% complete', [progress])}</p>
    </div>
    <button type="button" className="hub-primary-button hub-next-button" disabled={busy} onClick={() => open(course, resumeTarget?.lessonId)}>{t(course.studiedAt || resumeTarget ? 'Continue' : 'Start')}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}

export default function HubStudioLearning({ courses, hasPath }) {
  const { t } = useHubLocale();
  const { busy, error, open } = useOpenCourse();
  const optional = courses.filter(course => !course.enrolmentId);
  const groups = new Map();
  for (const entry of courses.filter(course => course.enrolmentId)) groups.set(entry.courseId, [...(groups.get(entry.courseId) || []), entry]);
  if (!courses.length) return null;
  return <>
    {error && <p role="alert">{error}</p>}
    {groups.size > 0 && <section className="hub-course-section" aria-labelledby="hub-other-courses">
      <h2 id="hub-other-courses">{t(hasPath ? 'Other courses' : 'Assigned to you')}</h2>
      <ul className="hub-course-list">{[...groups.values()].map(versions => {
        const primary = versions.find(course => course.studiedAt && !course.completedAt) || versions.find(course => !course.completedAt) || versions[0];
        const updates = versions.filter(course => course !== primary && !course.completedAt);
        const history = versions.filter(course => course.completedAt);
        return <li key={primary.courseId}>
          <div><h3>{primary.document.title}</h3><p>{primary.completedAt ? t('Done') : t('{0}% complete', [courseProgress(primary)])}</p>
            {history.length > 0 && <details><summary>{t('Training history')}</summary><ul>{history.map(item => <li key={item.releaseId}>{t('Completed version {0}', [item.version])}</li>)}</ul></details>}
          </div>
          <button type="button" className="hub-secondary-button" disabled={busy} aria-label={`${t(primary.completedAt ? 'Review course' : primary.studiedAt ? 'Continue' : 'Start')}: ${primary.document.title}`} onClick={() => open(primary)}>{t(primary.completedAt ? 'Review course' : primary.studiedAt ? 'Continue' : 'Start')}</button>
          {updates.map(update => <button key={update.releaseId} type="button" className="hub-secondary-button" disabled={busy} onClick={() => open(update)}>{t(update.studiedAt ? 'Continue version {0}' : 'Start required update v{0}', [update.version])}</button>)}
        </li>;
      })}</ul>
    </section>}
    {optional.length > 0 && <section className="hub-course-section" aria-labelledby="hub-optional-courses">
      <h2 id="hub-optional-courses">{t('Optional courses')}</h2>
      <ul className="hub-course-list">{optional.map(course => <li key={course.releaseId}>
        <div><h3>{course.document.title}</h3>{course.document.description && <p>{course.document.description}</p>}</div>
        <button type="button" className="hub-secondary-button" disabled={busy} aria-label={`${t('Start')}: ${course.document.title}`} onClick={() => open(course)}>{t('Start')}</button>
      </li>)}</ul>
    </section>}
  </>;
}
