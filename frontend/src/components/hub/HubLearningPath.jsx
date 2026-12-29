import { useCallback, useEffect, useMemo, useState } from 'react';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubActivityRenderer from './HubActivityRenderer';
import HubLearningReceipt from './HubLearningReceipt';
import HubLearningReference from './HubLearningReference';
import HubProgressBar from './HubProgressBar';
import HubContentScope from '../../i18n/HubContentScope';
import { useHubContentText } from '../../i18n/HubContentContext';
import { activityComplete, activityProgressPercentage, courseKey, formatProgressPercentage, moduleHref, moduleReadingMinutes, nextModuleActivity } from './hubLearningModel';
import { assignedReferenceEntries } from './learningReferenceEntries';

const progressValues = (progress = {}) => ({
  completed: progress.completedActivities ?? progress.completed ?? 0,
  total: progress.totalActivities ?? progress.total ?? 0,
  percentage: Math.max(0, Math.min(100, progress.percentage ?? 0)),
});


const moduleProgress = (module) => {
  const activities = module.activities || [];
  const completed = activities.filter(activityComplete).length;
  return {
    completedActivities: completed,
    totalActivities: activities.length,
    percentage: activities.length ? Math.round((completed / activities.length) * 100) : 0,
  };
};

function ProgressBar({ progress, label }) {
  const {t}=useHubLocale();
  const values = progressValues(progress);
  const text = values.total > 0
    ? t(values.total===1?'{0} of {1} activity complete':'{0} of {1} activities complete',[values.completed,values.total])
    : t('No activities assigned');

  return <HubProgressBar label={label} percentage={values.percentage} text={text} />;
}

function Prerequisites({ prerequisites = [] }) {
  const {t} = useHubLocale();
  if (!prerequisites.length) return <p className="hub-prerequisite-empty">{t("No prerequisites")}</p>;

  return (
    <ul className="hub-prerequisites" aria-label={t("Module prerequisites")}>
      {prerequisites.map((prerequisite) => (
        <li key={prerequisite.id || prerequisite.title}>
          <span aria-hidden="true">{prerequisite.completed ? '✓' : '○'}</span>
          <span>{t(prerequisite.title)}</span>
          <span>{prerequisite.completed ? t("Complete") : t("Required")}</span>
        </li>
      ))}
    </ul>
  );
}

function ActivityObjectives({ activity }) {
  const ct = useHubContentText();
  return <li><strong>{ct(activity.title)}</strong><ul>
    {activity.content.learningObjectives.map((objective, index) => <li key={index}>{ct(objective)}</li>)}
  </ul></li>;
}

export function ModuleObjectives({ module }) {
  const { t } = useHubLocale();
  if (module.locked) return null;
  const activities = (module.activities || []).filter(activity => activity.content?.learningObjectives?.length);
  if (!activities.length) return null;
  return <details className="hub-player-outline hub-module-objectives">
    <summary>{t('Learning objectives')}</summary>
    <ul>{activities.map(activity => <HubContentScope key={activity.id} translation={activity.displayTranslation}>
      <ActivityObjectives activity={activity}/>
    </HubContentScope>)}</ul>
  </details>;
}

function ActivitySlot({ activity, active, busy, percentage, onActivityProgress, onCompleteActivity, onReloadProgress, reference }) {
  const [visited, setVisited] = useState(active);
  const [saveFailed, setSaveFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const reportProgress = useCallback((completed, total) => {
    onActivityProgress(activity.id, completed, total);
  }, [activity.id, onActivityProgress]);
  if (active && !visited) setVisited(true);
  if (!active && !visited) return null;
  async function complete(state) {
    setSaveFailed(false);
    const saved = await onCompleteActivity(activity, state);
    setSaveFailed(saved === false);
    return saved;
  }
  async function reload() {
    setRefreshing(true);
    try {
      if (await onReloadProgress(activity)) setSaveFailed(false);
    } finally {
      setRefreshing(false);
    }
  }
  return <div hidden={!active} data-active-activity={active ? '' : undefined}>
    <HubActivityRenderer activity={activity} busy={busy} percentage={percentage} onProgress={reportProgress}
      saveFailed={saveFailed && !activityComplete(activity)} syncing={refreshing} onReloadProgress={reload} onComplete={complete} reference={reference}/>
  </div>;
}

function ModuleActivities({ path, module, requestedActivityId, busyActivityId, onCompleteActivity, onReloadProgress, onStudyItem, showReference }) {
  const { t, locale } = useHubLocale();
  const activities = module.activities || [];
  const references = useMemo(() => assignedReferenceEntries(path, locale, t), [path, locale, t]);
  const [initialActivityId] = useState(() => (nextModuleActivity(module) || activities[0])?.id);
  const [activitySteps, setActivitySteps] = useState({});
  const recordActivityProgress = useCallback((activityId, completed, total) => {
    setActivitySteps(current => {
      const previous = current[activityId];
      if (previous?.completed === completed && previous?.total === total) return current;
      return { ...current, [activityId]: { completed, total } };
    });
  }, []);
  const requested = activities.find(activity => activity.id === requestedActivityId);
  const active = requested || activities.find(activity => activity.id === initialActivityId) || nextModuleActivity(module) || activities[0];
  const activeId = active?.id;
  const courseId = courseKey(path);
  const canResume = active && !module.completed && !active.readOnly && !activityComplete(active);
  useEffect(() => {
    if (canResume) onStudyItem?.({kind: 'module', courseId, moduleId: module.id, activityId: activeId});
  }, [activeId, canResume, courseId, module.id, onStudyItem]);
  if (!active) return <p className="hub-empty-state">{t('No activities assigned')}</p>;

  const activeIndex = activities.indexOf(active);
  const following = activities[activeIndex + 1];
  const activeComplete = activityComplete(active);
  const nextActivity = activeComplete ? nextModuleActivity(module) : following;
  const moduleIndex = path.modules.indexOf(module);
  const nextModule = [...path.modules.slice(moduleIndex + 1), ...path.modules.slice(0, moduleIndex)]
    .find(item => !item.locked && !item.completed);
  return (
    <>
      <details className="hub-player-outline">
        <summary>{t('Module activities')} <span>{t('{0} of {1}', [activeIndex + 1, activities.length])}</span></summary>
        <nav aria-label={t('Module activities')}>
          <ol>
            {activities.map(activity => {
              const percentage = activityProgressPercentage(activity, activitySteps[activity.id]);
              const status = activityComplete(activity) ? 'Completed' : active === activity ? 'Current activity'
                : percentage > 0 || activity.status === 'in_progress' ? 'In progress' : 'Assigned';
              return <li key={activity.id}>
                <a href={moduleHref(path, module, activity.id)} aria-current={active === activity ? 'step' : undefined}>
                  <span>{t(activity.title)}</span>
                  <small>{t(status)} · {formatProgressPercentage(percentage, locale)}</small>
                </a>
              </li>;
            })}
          </ol>
        </nav>
      </details>
      {requestedActivityId && !requested && <p className="hub-inline-notice" role="status">{t('That activity is unavailable. An assigned activity is shown below.')}</p>}
      <div className="hub-activity-list">
        {activities.map(activity => <ActivitySlot key={activity.id} activity={activity} active={active === activity} busy={busyActivityId === activity.id}
          percentage={activityProgressPercentage(activity, activitySteps[activity.id])} onActivityProgress={recordActivityProgress}
          onCompleteActivity={onCompleteActivity} onReloadProgress={onReloadProgress}
          reference={showReference && active === activity ? <HubLearningReference entries={references} moduleId={module.id} activeId={activeId}/> : null}/>)}
      </div>
      {module.completed && <HubLearningReceipt message={t("Module completed")}/>}
      <nav className="hub-player-actions" aria-label={t('Activity navigation')}>
        {activeIndex > 0 && <a className="hub-secondary-button" href={moduleHref(path, module, activities[activeIndex - 1].id)}>{t('Previous activity')}</a>}
        {nextActivity && <a className={activeComplete ? 'hub-primary-button' : 'hub-secondary-button'} href={moduleHref(path, module, nextActivity.id)}>{t('Continue to {0}', [t(nextActivity.title)])}</a>}
        {!nextActivity && module.completed && (nextModule
          ? <a className="hub-primary-button" href={moduleHref(path, nextModule, nextModuleActivity(nextModule)?.id)}>{t('Next module')}</a>
          : <a className="hub-primary-button" href="#/home">{t('Back to training')}</a>)}
      </nav>
    </>
  );
}

export default function HubLearningPath({ path, selectedModuleId, requestedActivityId, onSelectModule, busyActivityId, onCompleteActivity, onReloadProgress, onStudyItem, showReference }) {
  const {t} = useHubLocale();
  const modules = path.modules || [];
  const selectedModule = modules.find((module) => module.id === selectedModuleId) || modules[0];

  if (!selectedModule) {
    return <><h1>{t('Learning workspace')}</h1><p className="hub-empty-state">{t('No learning modules are currently assigned.')}</p><a href="#/catalog">{t('Back to catalog')}</a></>;
  }

  const metadata = <div className="hub-module-metadata">
    {selectedModule.locked && <div><h2>{t('Prerequisites')}</h2><Prerequisites prerequisites={selectedModule.prerequisites}/></div>}
    {!selectedModule.locked && selectedModule.prerequisites?.length > 0 && <details>
      <summary>{t('Prerequisites satisfied')}</summary><Prerequisites prerequisites={selectedModule.prerequisites}/>
    </details>}
    <ProgressBar progress={selectedModule.progress || moduleProgress(selectedModule)} label={t("Module progress")}/>
  </div>;
  const readingTime = moduleReadingMinutes(selectedModule);
  return (
    <div className="hub-learning-player">
      <nav className="hub-player-crumbs" aria-label={t('Learning location')}>
        <a href="#/catalog">{t('Back to catalog')}</a><span aria-hidden="true">/</span>
        <a href={`#/catalog?course=${encodeURIComponent(courseKey(path))}`}>{t(path.course.title || 'Assigned course')}</a>
        <span aria-hidden="true">/</span><span aria-current="page">{t(selectedModule.title)}</span>
      </nav>
      <details className="hub-player-outline hub-module-nav">
        <summary>{t('Course syllabus')}</summary>
        <nav aria-label={t('Assigned learning path')}>
        <ol>
          {modules.map((module, index) => {
            const active = module.id === selectedModule.id;
            return (
              <li key={module.id}>
                <button
                  type="button"
                  className={active ? 'is-active' : ''}
                  aria-current={active ? 'step' : undefined}
                  onClick={() => onSelectModule(module.id)}
                >
                  <span className="hub-module-number">{module.order ?? index + 1}</span>
                  <span>
                    <strong>{t(module.title)}</strong>
                    <small>{module.locked ? t("Prerequisite required") : module.completed ? t("Completed") : t("Available")}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        </nav>
      </details>
      <section className="hub-module-detail" aria-labelledby="hub-module-title">
        {selectedModule.order && <span className="hub-eyebrow">{t('Module ')}{selectedModule.order}</span>}
        <h1 id="hub-module-title">{t(selectedModule.title)}</h1>
        {selectedModule.summary && <p className="hub-module-summary">{t(selectedModule.summary)}</p>}
        {readingTime && <p className="hub-meta-label">{t('About {0} min of reading', [readingTime])}</p>}
        <ModuleObjectives module={selectedModule}/>
        {metadata}
        {(selectedModule.provisional || selectedModule.scored === false) && (
          <p className="hub-provisional" role="note">
            {selectedModule.provisional ? t("Provisional learning content") : t("Validated learning content")} · {selectedModule.scored === false ? t("Non-scored") : t("Scoring status assigned by server")}{t(". Business validation is still required before provisional material can be used for formal assessment.")}</p>
        )}
        {selectedModule.locked ? (
          <p className="hub-inline-notice" role="status">{t("Complete the listed prerequisites to open this module.")}</p>
        ) : (
          <ModuleActivities key={moduleHref(path, selectedModule)} path={path} module={selectedModule} requestedActivityId={requestedActivityId} busyActivityId={busyActivityId} onCompleteActivity={onCompleteActivity} onReloadProgress={onReloadProgress} onStudyItem={onStudyItem} showReference={showReference}/>
        )}
      </section>
    </div>
  );
}

export { ProgressBar };
