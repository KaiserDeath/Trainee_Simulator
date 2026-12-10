import HubPasswordPanel from './HubPasswordPanel';
import HubLearnerResults from './HubLearnerResults';
import {useCallback, useEffect, useRef, useState} from 'react';
import {getHubLearningResume, getHubStudioLearning, saveHubLearningResume} from '../../api/client';
import HubStudioLearning, {HubStudioStudy} from './HubStudioLearning';
import {useHubResource} from './useHubResource';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {activityComplete, checkpointModuleLinks, courseKey, learnerRoute, moduleHref, moduleReadingMinutes, moduleState, nextLearningModule} from './hubLearningModel';
import {assignedReferenceEntries, findReferenceEntries} from './learningReferenceEntries';
import HubLearningPath, {ModuleObjectives, ProgressBar} from './HubLearningPath';
import HubLearningPreview from './HubLearningPreview';
import HubScoredEvaluationOverview from './HubScoredEvaluationOverview';
import HubCohorts from './HubCohorts';
import HubTrainingAssignments from './HubTrainingAssignments';

const stateText = {available: 'Available', completed: 'Completed', locked: 'Prerequisite required'};
const selectionFor = (paths, route) => {
  const path = paths.find(item => courseKey(item) === route.course);
  return path?.modules.some(module => module.id === route.module) ? {course: route.course, module: route.module} : null;
};

export default function HubLearnerWorkspace({paths, busyActivityId, onCompleteActivity, onReloadProgress, onRefreshProgress, assessmentOpen, onActiveChange}) {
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
          if (activityChanged && heading.closest('[data-active-activity]')) heading.scrollIntoView({block: 'nearest'});
          else window.scrollTo(0, 0);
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
  const firstVisit = modules.length > 0 && modules.every(({module}) => !module.completed && module.status !== 'in_progress' && !module.activities.some(activityComplete));
  const catalogPath = paths.find(path => courseKey(path) === route.course);
  const references = route.kind === 'catalog' && route.query?.trim() ? findReferenceEntries(
    (catalogPath ? [catalogPath] : paths).flatMap(path => assignedReferenceEntries(path, locale, t)), route.query
  ) : [];
  const matchingModules = new Set(references.map(entry => entry.moduleId));
  const matching = modules.filter(({path, module}) => {
    const text = `${t(module.title)} ${t(module.summary || '')} ${t(path.course.title || '')}`.toLocaleLowerCase(locale);
    const lessonTitles = (module.locked ? [] : module.activities || []).map(activity => t(activity.title)).join(' ').toLocaleLowerCase(locale);
    return (!route.course || courseKey(path) === route.course) && (!route.state || moduleState(module) === route.state)
      && (`${text} ${lessonTitles}`.includes((route.query || '').trim().toLocaleLowerCase(locale)) || matchingModules.has(module.id));
  });
  function filter(key, value) {
    const parameters = new URLSearchParams(hash.split('?')[1] || '');
    if (value) parameters.set(key, value); else parameters.delete(key);
    const nextHash = `#/catalog${parameters.size ? `?${parameters}` : ''}`;
    window.history.replaceState(null, '', nextHash); setHash(nextHash);
  }
  function selectModule(id) {
    const module = selectedPath?.modules.find(item => item.id === id);
    if (module) window.location.hash = moduleHref(selectedPath, module);
  }

  return <div className="hub-learner-shell">
    <nav className="hub-learner-nav" aria-label={t('Learning navigation')}>
      {[['#/home', 'My training', 'home'], ['#/practice','Practice','practice'], ['#/evaluations', 'Evaluations', 'evaluations'], ['#/results','My results','results']].map(([href, text, kind]) => <a key={kind} href={href} aria-current={(route.kind === kind || (kind === 'home' && ['catalog','learn','module','studio','groups'].includes(route.kind))) ? 'page' : undefined} aria-disabled={assessmentOpen || undefined} onClick={event => {if (assessmentOpen) event.preventDefault();}}>{t(text)}</a>)}
    </nav>
    {!assessmentOpen&&['home','catalog','groups'].includes(route.kind)&&<nav className="hub-secondary-nav" aria-label={t('Training resources')}><a href="#/catalog" aria-current={route.kind==='catalog'?'page':undefined}>{t('Module catalog')}</a><a href="#/groups" aria-current={route.kind==='groups'?'page':undefined}>{t('My training groups')}</a></nav>}
    {!assessmentOpen && route.kind === 'home' && <div data-learner-view>
      <div className="hub-workspace-intro"><h1>{t('My training')}</h1></div>
      {studio.error && <p className="hub-inline-notice" role="status">{t('Some courses could not be loaded.')} <button type="button" className="hub-secondary-button" onClick={studio.refresh}>{t('Retry')}</button></p>}
      {!resolvingResume && !useStudioResume && (modules.length > 0 || (!studio.busy && !studio.error)) && <HubLearningPreview next={next} modules={modules} firstVisit={firstVisit} hasStudioEnrolments={studioCourses.some(course => course.enrolmentId)}/>}
      <HubStudioLearning courses={studioCourses} showResume={!resolvingResume && useStudioResume} resumeTarget={studioResume}/>
      <div className="hub-home-grid">
        <div>
          <section className="hub-home-card" aria-labelledby="hub-assigned-title"><h2 id="hub-assigned-title">{t('Assigned training')}</h2>
            {!paths.length && <p className="hub-empty-state">{t('No learning modules are currently assigned.')}</p>}
            {paths.map(path => <article className="hub-assigned-course" key={courseKey(path)}><h3>{t(path.course.title || 'Assigned course')}</h3><p>{t(path.course.description || '')}</p><ProgressBar progress={path.progress} label={t('Course progress')}/><a href={`#/catalog?course=${encodeURIComponent(courseKey(path))}`}>{t('View assigned modules')}</a></article>)}
          </section>
        </div>
        <div>
          <section className="hub-home-card"><h2>{t('Learning progress')}</h2><p className="hub-home-metric">{modules.filter(({module}) => module.completed).length}<small> / {modules.length} {t('modules completed')}</small></p><p>{t('Learning progress is separate from formal evaluation results.')}</p><a href="#/evaluations">{t('View evaluation status')}</a></section>

          <HubTrainingAssignments mine paths={paths}/>
          <p><a className="hub-secondary-button" href="/simulator">{t('Open free operator simulator')}</a></p>
        </div>
      </div>
    </div>}
    {!assessmentOpen && route.kind === 'studio' && <div data-learner-view><HubStudioStudy key={route.release} release={route.release} lessonId={route.lesson} onStudyItem={rememberStudyItem}/></div>}
    {!assessmentOpen&&route.kind==='account'&&<div data-learner-view><h1>{t('My account')}</h1><HubPasswordPanel/></div>}
    {!assessmentOpen&&route.kind==='results'&&<div data-learner-view><HubLearnerResults paths={paths}/></div>}
    {!assessmentOpen&&route.kind==='practice'&&<div data-learner-view><h1>{t('Practice')}</h1><p>{t('Practice does not change an official evaluation result.')}</p><a className="hub-primary-button" href="/simulator">{t('Open free operator simulator')}</a><h2>{t('Assigned training')}</h2><a href="#/catalog">{t('Browse modules')}</a><HubTrainingAssignments mine paths={paths}/></div>}
    {!assessmentOpen && route.kind === 'catalog' && <div data-learner-view>
      <div className="hub-workspace-intro"><h1>{t('Module catalog')}</h1><p>{t('Explore assigned modules. Prerequisites explain what you can open next.')}</p></div>
      {catalogPath && <section className="hub-home-card" aria-labelledby="hub-course-preview-title"><h2 id="hub-course-preview-title">{t(catalogPath.course.title || 'Assigned course')}</h2>{catalogPath.course.description && <p>{t(catalogPath.course.description)}</p>}<ProgressBar progress={catalogPath.progress} label={t("Course progress")}/></section>}
      <div className="hub-catalog-filters">
        <label>{t('Search modules')}<input type="search" value={route.query || ''} onChange={event => filter('q', event.target.value)}/></label>
        <label>{t('Course')}<select value={route.course || ''} onChange={event => filter('course', event.target.value)}><option value="">{t('All assigned courses')}</option>{paths.map(path => <option value={courseKey(path)} key={courseKey(path)}>{t(path.course.title || 'Assigned course')}</option>)}</select></label>
        <label>{t('Availability')}<select value={route.state || ''} onChange={event => filter('state', event.target.value)}><option value="">{t('All assigned modules')}</option>{Object.entries(stateText).map(([value, text]) => <option key={value} value={value}>{t(text)}</option>)}</select></label>
      </div>
      <p className="hub-catalog-count" role="status">{t('{0} modules shown', [matching.length])}</p>
      <div className="hub-catalog-grid">{matching.map(({path, module}) => {
        const readingTime = moduleReadingMinutes(module);
        return <article className="hub-home-card hub-catalog-card" key={`${courseKey(path)}:${module.id}`}>
        <p className="hub-meta-label">{t(path.course.title || 'Assigned course')}{module.order ? ` · ${t('Module ')}${module.order}` : ''}</p>
        <span className="hub-module-status">{t(stateText[moduleState(module)])}</span>
        <h2>{t(module.title)}</h2><p>{t(module.summary || '')}</p>
        {readingTime && <p className="hub-meta-label">{t('About {0} min of reading', [readingTime])}</p>}
        <ModuleObjectives module={module}/>
        {module.locked && <p className="hub-inline-notice">{t('Complete the listed prerequisites to open this module.')}</p>}
        <a className="hub-secondary-button" href={moduleHref(path, module)}>{t('View module')}</a>
      </article>;
      })}</div>
      {!matching.length && <section className="hub-home-card"><h2>{t(modules.length ? 'No matching modules' : 'No training assigned yet')}</h2><p>{t(modules.length ? 'Try another search or reset the filters.' : 'Ask your trainer to assign a course. You can use free practice while you wait.')}</p><a className="hub-secondary-button" href={modules.length ? '#/catalog' : '#/practice'}>{t(modules.length ? 'Reset filters' : 'Go to practice')}</a></section>}
    </div>}
    <div data-learner-view hidden={assessmentOpen || !studyVisible} onInputCapture={event => {
      const activityId = event.target.closest?.('[data-hub-activity-id]')?.getAttribute('data-hub-activity-id');
      if (activityId && !event.target.closest?.('[data-learning-reference], [data-hub-readiness]')) dirty.current.add(activityId);
    }}>
      {selectedPath ? <HubLearningPath path={selectedPath} selectedModuleId={selection.module} requestedActivityId={route.kind === 'module' && validModuleRoute ? route.activity : undefined} onSelectModule={selectModule} busyActivityId={busyActivityId} showReference={!assessmentOpen && studyVisible} onStudyItem={!assessmentOpen && studyVisible ? rememberStudyItem : undefined} onCompleteActivity={async (activity, state) => {
        const saved = await onCompleteActivity(activity, state);
        if (saved) dirty.current.delete(activity.id);
        return saved;
      }} onReloadProgress={async activity => {
        const saved = await onReloadProgress(activity);
        if (saved) dirty.current.delete(activity.id);
        return saved;
      }}/> : <><h1>{t('Learning workspace')}</h1><p className="hub-empty-state">{t('No learning modules are currently assigned.')}</p><a href="#/catalog">{t('Back to catalog')}</a></>}
    </div>
    <div data-learner-view hidden={assessmentOpen || (route.kind !== 'missing' && validModuleRoute)}><h1>{t('Module unavailable')}</h1><p>{t('This link is not part of your assigned training. Open the catalog to choose an available module.')}</p><a href="#/catalog">{t('Back to catalog')}</a></div>
    {!assessmentOpen && route.kind === 'groups' && <div data-learner-view><h1>{t('My training groups')}</h1><HubCohorts canManage={false} locale={locale}/></div>}
    <div data-learner-view hidden={!assessmentOpen && route.kind !== 'evaluations'}><h1>{t('Evaluations')}</h1>{assessmentOpen && <p className="hub-inline-notice">{t('An assessment is open. Complete it before changing workspace.')}</p>}
      <HubScoredEvaluationOverview active={route.kind === 'evaluations'} checkpoint={route.checkpoint} moduleLinks={checkpointModuleLinks(paths)} onActiveChange={onActiveChange} onRefreshProgress={onRefreshProgress}/>
    </div>
  </div>;
}
