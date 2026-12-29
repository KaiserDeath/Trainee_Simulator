import HubPasswordPanel from './HubPasswordPanel';
import HubLearnerResults from './HubLearnerResults';
import {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {getHubLearningResume, getHubStudioLearning, saveHubLearningResume} from '../../api/client';
import HubStudioLearning, {HubStudioNextStep, HubStudioStudy} from './HubStudioLearning';
import {useHubResource} from './useHubResource';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {activityComplete, checkpointModuleLinks, courseKey, learnerRoute, nextLearningModule, nextStudioCourse} from './hubLearningModel';
import HubLearnerHome from './HubLearnerHome';
import HubLearningPath from './HubLearningPath';
import {HubBackLink} from './HubLessonLayout';
import HubScoredEvaluationOverview from './HubScoredEvaluationOverview';
import HubCohorts from './HubCohorts';
import HubTrainingAssignments from './HubTrainingAssignments';
import HubSimulatorPractice from './HubSimulatorPractice';

const selectionFor = (paths, route) => {
  const path = paths.find(item => courseKey(item) === route.course);
  return path?.modules.some(module => module.id === route.module) ? {course: route.course, module: route.module} : null;
};

export default function HubLearnerWorkspace({paths, busyActivityId, onCompleteActivity, onReloadProgress, onRefreshProgress, assessmentOpen, onActiveChange, navigationSlot}) {
  const {t, locale} = useHubLocale();
  const [hash, setHash] = useState(() => window.location.hash);
  const [resumeRevision, setResumeRevision] = useState(0);
  const [selection, setSelection] = useState(() => selectionFor(paths, learnerRoute(window.location.hash)) || {course: courseKey(paths[0] || {}), module: paths[0]?.modules[0]?.id});
  const dirty = useRef(new Set());
  const resumeWrites = useRef({ latest: '', queue: Promise.resolve() });
  const navigation = useRef({hash, paths, assessmentOpen, t, selection});
  useEffect(() => {navigation.current = {hash, paths, assessmentOpen, t, selection};}, [hash, paths, assessmentOpen, t, selection]);
  useEffect(() => {
    const change = () => {
      const current = navigation.current;
      const next = window.location.hash;
      if (next === '#hub-main-content') return;
      if (next === current.hash) return;
      const nextRoute=learnerRoute(next);const currentRoute=learnerRoute(current.hash);const selected=selectionFor(current.paths,nextRoute);
      const changingModule=selected&&(selected.course!==current.selection.course||selected.module!==current.selection.module);
      const leavingStudy=['learn','module'].includes(currentRoute.kind)&&!(nextRoute.kind==='learn'||(nextRoute.kind==='module'&&selected));
      if (current.assessmentOpen || (dirty.current.size>0 && (changingModule||leavingStudy) && !window.confirm(current.t('Leave this activity? Unsaved entries will remain in this page until you select another module.')))) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${current.hash}`);
        return;
      }
      if (selected) setSelection(selected);
      if(changingModule)dirty.current.clear();
      navigation.current = {...current, hash: next, selection:selected||current.selection};
      if (nextRoute.kind === 'home') setResumeRevision(revision => revision + 1);
      setHash(next);
      requestAnimationFrame(() => {
        if (nextRoute.kind === 'studio') return;
        const activityChanged = nextRoute.activity !== currentRoute.activity && nextRoute.kind === 'module' && !changingModule;
        const heading = (activityChanged && document.querySelector('[data-active-activity] .hub-activity-header h2')) ||
          document.querySelector('#hub-main-content [data-learner-view]:not([hidden]) h1');
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({preventScroll: true});
          window.scrollTo(0, 0);
        }
      });
    };
    const leave = event => {if (dirty.current.size>0 || navigation.current.assessmentOpen) {event.preventDefault(); event.returnValue = '';}};
    window.addEventListener('hashchange', change); window.addEventListener('popstate', change); window.addEventListener('beforeunload', leave);
    return () => {window.removeEventListener('hashchange', change); window.removeEventListener('popstate', change); window.removeEventListener('beforeunload', leave);};
  }, []);

  const route = learnerRoute(hash);
  const rememberStudyItem = useCallback(pointer => {
    const state = resumeWrites.current;
    const key = JSON.stringify(pointer);
    if (key === state.latest) return;
    state.latest = key;
    state.queue = state.queue.then(async () => {
      if (state.latest !== key) return;
      try { await saveHubLearningResume(pointer); }
      catch { if (state.latest === key) state.latest = ''; }
    });
  }, []);
  const loadResume = useCallback(async () => {
    await resumeWrites.current.queue;
    return getHubLearningResume(locale);
  }, [locale]);
  const resume = useHubResource(`${locale}:${resumeRevision}`, loadResume, !assessmentOpen && route.kind === 'home');
  const target = resume.data?.target;
  const loadStudio = useCallback(() => getHubStudioLearning(locale), [locale]);
  const studio = useHubResource(locale,loadStudio,!assessmentOpen && route.kind==='home');
  const studioCourses = studio.data?.courses || [];
  const selectedPath = paths.find(path => courseKey(path) === selection.course) || paths[0];
  const validModuleRoute = route.kind !== 'module' || Boolean(selectionFor(paths, route));
  const studyVisible = ['module', 'learn'].includes(route.kind) && validModuleRoute;
  const resumePath = target?.kind === 'module' && paths.find(path => courseKey(path) === target.courseId);
  const resumeModule = resumePath && resumePath.modules.find(module => module.id === target.moduleId && !module.locked && !module.completed);
  const resumeActivity = resumeModule && resumeModule.activities.find(item => item.id === target.activityId && !activityComplete(item));
  const legacyResume = resumeActivity ? {path: resumePath, module: resumeModule, activity: resumeActivity} : null;
  const next = legacyResume || nextLearningModule(paths);
  const studioResume = target?.kind === 'studio' && studioCourses.some(course => course.releaseId === target.releaseId && course.enrolmentId && !course.completedAt) ? target : null;
  const hasStudioResume = studioCourses.some(course => course.enrolmentId && !course.completedAt);
  const legacyStarted = next && (next.module.status === 'in_progress' || next.module.activities?.some(activityComplete));
  const studioStarted = studioCourses.some(course => course.enrolmentId && !course.completedAt && course.studiedAt);
  const useStudioResume = Boolean(studioResume) || (hasStudioResume && !legacyResume && (!legacyStarted || studioStarted));
  const resolvingResume = resume.busy || (target?.kind === 'studio' && studio.busy);
  const modules = paths.flatMap(path => path.modules.map(module => ({path, module})));
  const firstVisit = !legacyResume && modules.length > 0 && modules.every(({module}) => !module.completed && module.status !== 'in_progress' && !module.activities.some(activityComplete));
  const currentView = route.kind === 'evaluations' ? (route.checkpoint ? 'home' : 'results')
    : ['learn', 'module', 'studio', 'groups'].includes(route.kind) ? 'home' : route.kind;
  const studioNext = useStudioResume && nextStudioCourse(studioCourses, studioResume);
  const menu = <nav className="hub-learner-nav" aria-label={t('Learning navigation')}>
    {[['home', 'My course'], ['practice', 'Practice'], ['results', 'Results']].map(([kind, text]) => <a key={kind} href={`#/${kind}`} aria-current={currentView === kind ? 'page' : undefined} aria-disabled={assessmentOpen || undefined} onClick={event => {if (assessmentOpen) event.preventDefault();}}>{t(text)}</a>)}
  </nav>;

  return <div className="hub-learner-shell">
    {navigationSlot && createPortal(menu, navigationSlot)}
    {!assessmentOpen && route.kind === 'home' && <div data-learner-view>
      <HubLearnerHome paths={paths} modules={modules} next={next} firstVisit={firstVisit} resolving={resolvingResume}
        showNextStep={modules.length > 0 || (!studio.busy && !studio.error && !studioCourses.some(course => course.enrolmentId))}
        notice={studio.error && <p className="hub-inline-notice" role="status">{t('Some courses could not be loaded.')} <button type="button" className="hub-secondary-button" onClick={studio.refresh}>{t('Retry')}</button></p>}
        studioNext={studioNext && <HubStudioNextStep course={studioNext} resumeTarget={studioResume}/>}
        otherCourses={<HubStudioLearning courses={studioCourses} hasPath={paths.length > 0}/>}/>
    </div>}
    {!assessmentOpen && route.kind === 'studio' && <div data-learner-view><HubStudioStudy key={route.release} release={route.release} lessonId={route.lesson} onStudyItem={rememberStudyItem}/></div>}
    {!assessmentOpen&&route.kind==='account'&&<div data-learner-view><h1>{t('My account')}</h1><HubPasswordPanel/></div>}
    {!assessmentOpen&&route.kind==='results'&&<div data-learner-view><HubLearnerResults paths={paths}/></div>}
    {!assessmentOpen&&route.kind==='practice'&&<div data-learner-view><div className="hub-course-page"><h1>{t('Practice')}</h1><HubSimulatorPractice/><HubTrainingAssignments mine paths={paths}/></div></div>}
    <div data-learner-view hidden={assessmentOpen || !studyVisible} onInputCapture={event => {
      const activityId = event.target.closest?.('[data-hub-activity-id]')?.getAttribute('data-hub-activity-id');
      if (activityId && !event.target.closest?.('[data-learning-reference], [data-hub-readiness]')) dirty.current.add(activityId);
    }}>
      {selectedPath ? <HubLearningPath path={selectedPath} selectedModuleId={selection.module} requestedActivityId={route.kind === 'module' && validModuleRoute ? route.activity : undefined} busyActivityId={busyActivityId} showReference={!assessmentOpen && studyVisible} onStudyItem={!assessmentOpen && studyVisible ? rememberStudyItem : undefined} onCompleteActivity={async (activity, state) => {
        const saved = await onCompleteActivity(activity, state);
        if (saved) dirty.current.delete(activity.id);
        return saved;
      }} onReloadProgress={async activity => {
        const saved = await onReloadProgress(activity);
        if (saved) dirty.current.delete(activity.id);
        return saved;
      }}/> : <><h1>{t('Learning workspace')}</h1><p className="hub-empty-state">{t('No learning modules are currently assigned.')}</p><HubBackLink href="#/home">{t('My course')}</HubBackLink></>}
    </div>
    <div data-learner-view hidden={assessmentOpen || (route.kind !== 'missing' && validModuleRoute)}><h1>{t('Module unavailable')}</h1><p>{t('This link is not part of your assigned training. Go back to your course to choose a step.')}</p><HubBackLink href="#/home">{t('My course')}</HubBackLink></div>
    {!assessmentOpen && route.kind === 'groups' && <div data-learner-view><HubBackLink href="#/home">{t('My course')}</HubBackLink><h1>{t('My training groups')}</h1><HubCohorts canManage={false} locale={locale}/></div>}
    <div data-learner-view hidden={!assessmentOpen && route.kind !== 'evaluations'} className="hub-course-page hub-checkpoint-page">
      {!assessmentOpen && <HubBackLink href={route.checkpoint ? '#/home' : '#/results'}>{t(route.checkpoint ? 'My course' : 'Results')}</HubBackLink>}
      <h1>{t(route.checkpoint ? 'Checkpoint' : 'Checkpoints')}</h1>{assessmentOpen && <p className="hub-inline-notice">{t('An assessment is open. Complete it before changing workspace.')}</p>}
      <HubScoredEvaluationOverview active={route.kind === 'evaluations'} checkpoint={route.checkpoint} moduleLinks={checkpointModuleLinks(paths)} onActiveChange={onActiveChange} onRefreshProgress={onRefreshProgress}/>
    </div>
  </div>;
}
