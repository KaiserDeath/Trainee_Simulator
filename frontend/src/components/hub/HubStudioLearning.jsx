import { useCallback, useState } from 'react';
import { getHubStudioLesson, runHubStudioLearning } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import HubMediaItem from './HubMediaItem';
import HubStudioLessonText from './HubStudioLessonText';
import { studioError } from './studioDraftUi';
import { useHubResource } from './useHubResource';

function StudioLesson({ lesson, complete, onComplete, busy }) {
  const { t } = useHubLocale();
  const [answer, setAnswer] = useState(null);
  return <article className="hub-home-card">
    <h3>{lesson.title}</h3>
    <HubStudioLessonText text={lesson.body}/>
    {lesson.assetId&&<HubMediaItem assetId={lesson.assetId}/>}
    {!complete && lesson.question && <fieldset disabled={busy}><legend>{lesson.question}</legend>
      {lesson.options.map((option,index)=><label key={index} className="hub-studio-checkbox">
        <input type="radio" name={lesson.id} checked={answer===index} onChange={()=>setAnswer(index)}/>{option}</label>)}
    </fieldset>}
    {complete?<p>{t('Completed')}</p>:<button type="button" className="hub-primary-button" disabled={busy||(lesson.question&&answer===null)} onClick={()=>onComplete(lesson.id,answer)}>{t(lesson.question?'Check answer':'Mark complete')}</button>}
  </article>;
}

function StudyRelease({ release, onBack, refreshCourses }) {
  const { t, locale } = useHubLocale();
  const load = useCallback(()=>getHubStudioLesson(release,locale),[release,locale]);
  const resource = useHubResource(release+locale,load);
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const course = resource.data?.courses[0];
  async function complete(id,choice) {
    setBusy(true);
    setNotice('');
    try {
      const {data}=await runHubStudioLearning(release,{command:'complete',lessonId:id,choice});
      setNotice(t(data.passed?(data.courseComplete?'Course completed.':'Lesson completed.'):'Try another answer.'));
      if(data.passed)await Promise.all([resource.refresh(),refreshCourses()]);
    }catch(error){setNotice(studioError(error,t));}
    finally{setBusy(false);}
  }
  return <div className="hub-studio">
    <button type="button" className="hub-secondary-button" onClick={onBack}>{t('Back to training')}</button>
    {resource.busy&&!course&&<p role="status">{t('Loading course…')}</p>}
    {(resource.error||(!resource.busy&&!course))&&<p role="alert">{t('This course could not be opened.')} <button type="button" onClick={resource.refresh}>{t('Retry')}</button></p>}
    {notice&&<p role="status">{notice}</p>}
    {course&&<article>
      <h2>{course.document.title}</h2>
      <p>{course.document.description}</p>
      {course.document.modules.map(module=><section key={module.id}><h2>{module.title}</h2>
        {module.lessons.map(lesson=><StudioLesson key={lesson.id} lesson={lesson} complete={course.completedLessons.includes(lesson.id)} busy={busy} onComplete={complete}/>)}
      </section>)}
    </article>}
  </div>;
}

export default function HubStudioLearning({ courses, refreshCourses }) {
  const { t } = useHubLocale();
  const [release,setRelease] = useState(null);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const assigned = courses.filter(course=>course.enrolmentId);
  const optional = courses.filter(course=>!course.enrolmentId);
  const incomplete = assigned.filter(course=>!course.completedAt);
  const next = incomplete.find(course=>course.studiedAt)||incomplete[0];
  const groupedByCourse = new Map();
  for (const entry of assigned) {
    if (!groupedByCourse.has(entry.courseId)) groupedByCourse.set(entry.courseId, []);
    groupedByCourse.get(entry.courseId).push(entry);
  }
  const grouped = [...groupedByCourse.values()];
  const progress = course=>course.requiredLessons?Math.round(course.completedRequired/course.requiredLessons*100):0;

  async function open(course) {
    setBusy(true);
    setNotice('');
    try {
      await runHubStudioLearning(course.releaseId,{command:'start'});
      setRelease(course.releaseId);
      void refreshCourses();
    }catch(error){setNotice(studioError(error,t));}
    finally{setBusy(false);}
  }

  if(release)return <StudyRelease key={release} release={release} onBack={()=>setRelease(null)} refreshCourses={refreshCourses}/>;
  if(!courses.length)return null;
  return <div className="hub-studio">
    {notice&&<p role="alert">{notice}</p>}
    {next&&<section className="hub-home-card hub-next-step">
      <h2>{t('Welcome to Trez! Ready to continue?')}</h2>
      <p>{t('{0}% complete',[progress(next)])}</p>
      <progress max={100} value={progress(next)} aria-label={t('Course progress')}/>
      <button type="button" className="hub-primary-button" disabled={busy} onClick={()=>open(next)}>{t('Resume: {0}',[next.document.title])}</button>
    </section>}
    {grouped.length>0&&<section>
      <h2>{t('Assigned to you')}</h2>
      <div className="hub-course-grid">{grouped.map(versions=>{
        const primary=versions.find(course=>course.studiedAt&&!course.completedAt)||versions.find(course=>!course.completedAt)||versions[0];
        const updates=versions.filter(course=>course!==primary&&!course.completedAt);
        const history=versions.filter(course=>course.completedAt);
        return <article key={primary.courseId} className="hub-home-card"><h3>{primary.document.title}</h3>
          <p>{t('{0}% complete',[progress(primary)])}</p>
          {!primary.completedAt&&primary!==next&&<button type="button" className="hub-secondary-button" disabled={busy} onClick={()=>open(primary)}>{t('Resume')}</button>}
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
