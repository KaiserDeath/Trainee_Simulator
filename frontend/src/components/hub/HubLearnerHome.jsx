import { useHubLocale } from '../../i18n/HubLocaleContext';
import HubCoursePath from './HubCoursePath';
import { HubNextLink } from './HubLessonLayout';
import { courseKey, isCheckpoint, stepHref } from './hubLearningModel';

function CourseProgress({ path }) {
  const { t } = useHubLocale();
  const total = path.modules.length;
  if (!total) return null;
  const completed = path.modules.filter(module => module.completed).length;
  const text = t('{0} of {1} steps done', [completed, total]);
  return <div className="hub-course-progress">
    <progress max={total} value={completed} aria-label={t('Course progress')} aria-valuetext={text}/>
    <span>{text}</span>
  </div>;
}

function NextStep({ next, modules, firstVisit }) {
  const { t } = useHubLocale();
  if (next) {
    const { path, module, activity } = next;
    const checkpoint = isCheckpoint(module);
    return <section className="hub-continue" aria-labelledby="hub-next-title">
      <div>
        <p>{t(firstVisit ? 'Start here' : 'Your next step')}</p>
        <h2 id="hub-next-title">{t(module.title)}</h2>
        {checkpoint ? <p>{t('You need 100% to pass. Each checkpoint has 3 attempts.')}</p> : module.summary && <p>{t(module.summary)}</p>}
      </div>
      <HubNextLink href={stepHref(path, module, activity)}>{t(checkpoint ? 'Go to checkpoint' : firstVisit ? 'Start' : 'Continue')}</HubNextLink>
    </section>;
  }
  const complete = modules.length > 0 && modules.every(({ module }) => module.completed);
  return <section className="hub-continue" aria-labelledby="hub-next-title">
    <div>
      <h2 id="hub-next-title">{t(complete ? 'You finished every step' : modules.length ? 'Your next step is not open yet' : 'No training assigned yet')}</h2>
      <p>{t(complete ? 'You can review any step below or check your results.' : modules.length ? 'The path below shows what opens it. Ask your trainer if you need help.' : 'Ask your trainer to assign a course. You can practice while you wait.')}</p>
    </div>
    {complete ? <HubNextLink href="#/results">{t('See my results')}</HubNextLink> : !modules.length && <HubNextLink href="#/practice">{t('Go to practice')}</HubNextLink>}
  </section>;
}

/** One place to continue, then the whole course in order. */
export default function HubLearnerHome({ paths, modules, next, firstVisit, resolving, showNextStep, notice, studioNext, otherCourses }) {
  const { t } = useHubLocale();
  const single = paths.length === 1;
  return <div className="hub-course-page">
    <h1>{single ? t(paths[0].course.title || 'Assigned course') : t('My course')}</h1>
    {single && <CourseProgress path={paths[0]}/>}
    {notice}
    {resolving ? <section className="hub-continue"><p role="status">{t('Finding your next step…')}</p></section>
      : studioNext || (showNextStep && <NextStep next={next} modules={modules} firstVisit={firstVisit}/>)}
    {paths.map(path => <section key={courseKey(path)} className="hub-course-section" aria-labelledby={`hub-path-${courseKey(path)}`}>
      <h2 id={`hub-path-${courseKey(path)}`}>{single ? t('Your path') : t(path.course.title || 'Assigned course')}</h2>
      {!single && <CourseProgress path={path}/>}
      <HubCoursePath path={path} currentId={studioNext ? null : next?.path === path ? next.module.id : null}/>
    </section>)}
    {otherCourses}
    {paths.some(path => path.course.provisional) && <p className="hub-course-note">{t('This course is still being reviewed, so some steps may change.')}</p>}
    <p className="hub-course-note"><a href="#/groups">{t('My training groups')}</a></p>
  </div>;
}
