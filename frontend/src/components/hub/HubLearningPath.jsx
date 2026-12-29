import { useCallback, useEffect, useMemo, useState } from 'react';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { scopedContentText } from '../../i18n/hubContent';
import HubActivityRenderer from './HubActivityRenderer';
import HubLearningReference from './HubLearningReference';
import HubLessonLayout, { HubBackLink, HubNextLink, HubStepDone } from './HubLessonLayout';
import { useRequirement } from './useRequirement';
import { activityComplete, activityProgressPercentage, courseKey, moduleHref, nextModuleActivity, stepHref, stepNumber } from './hubLearningModel';
import { hubActivityHandler, isHubPracticeHandler } from './hubModuleContract';
import { assignedReferenceEntries } from './learningReferenceEntries';

const kindLabels = { article: 'Read', checklist: 'Check', acknowledgement: 'Confirm', official: 'Checkpoint' };
// These finish with the "Complete and continue" button, so the lesson can move on by itself.
const continuesAfterSaving = new Set(['article', 'checklist', 'acknowledgement']);

function ActivitySlot({ activity, active, busy, onActivityProgress, onCompleteActivity, onReloadProgress, reference }) {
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
    <HubActivityRenderer activity={activity} busy={busy} onProgress={reportProgress}
      saveFailed={saveFailed && !activityComplete(activity)} syncing={refreshing} onReloadProgress={reload} onComplete={complete} reference={reference}/>
  </div>;
}

function ModuleDone({ path, module, focus }) {
  const { t } = useHubLocale();
  const index = path.modules.indexOf(module);
  const nextModule = [...path.modules.slice(index + 1), ...path.modules.slice(0, index)].find(item => !item.locked && !item.completed);
  const completed = path.modules.filter(item => item.completed).length;
  return <HubStepDone title={t('{0} is done', [t(module.title)])} focus={focus}
    action={nextModule ? <HubNextLink href={stepHref(path, nextModule)}>{t('Next: {0}', [t(nextModule.title)])}</HubNextLink>
      : <a className="hub-primary-button" href="#/home">{t('Back to my course')}</a>}>
    {t('{0} of {1} steps done. Your progress is saved.', [completed, path.modules.length])}
  </HubStepDone>;
}

function ModuleLesson({ path, module, step, requestedActivityId, busyActivityId, onCompleteActivity, onReloadProgress, onStudyItem, showReference }) {
  const { t, locale } = useHubLocale();
  const activities = module.activities || [];
  const references = useMemo(() => assignedReferenceEntries(path, locale, t), [path, locale, t]);
  const [initialActivityId] = useState(() => (nextModuleActivity(module) || activities[0])?.id);
  const [finishedId, setFinishedId] = useState(null);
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
  if (!active) return <HubLessonLayout title={t(module.title)} step={step} items={[]}><p className="hub-empty-state">{t('No activities assigned')}</p></HubLessonLayout>;

  async function complete(activity, state) {
    const from = window.location.hash;
    const saved = await onCompleteActivity(activity, state);
    if (!saved || !continuesAfterSaving.has(hubActivityHandler(activity))) return saved;
    const index = activities.indexOf(activity);
    const following = [...activities.slice(index + 1), ...activities.slice(0, index)].find(item => !activityComplete(item));
    if (!following) setFinishedId(activity.id);
    else if (window.location.hash === from) window.location.hash = moduleHref(path, module, following.id);
    return saved;
  }

  const lab = isHubPracticeHandler(hubActivityHandler(active));
  const activeComplete = activityComplete(active);
  const pending = activeComplete && nextModuleActivity(module);
  const justFinished = module.completed && finishedId === activeId;
  const reference = showReference && <HubLearningReference entries={references} moduleId={module.id} activeId={activeId}/>;
  const items = activities.map(activity => {
    const handler = hubActivityHandler(activity);
    return {
      id: activity.id, active: activity === active, complete: activityComplete(activity),
      title: scopedContentText(locale, activity.title, activity.displayTranslation?.es, t),
      kind: t(kindLabels[handler] || (isHubPracticeHandler(handler) ? 'Practice' : 'Activity')),
      percentage: activityProgressPercentage(activity, activitySteps[activity.id]),
      href: moduleHref(path, module, activity.id), onSelect: () => setFinishedId(null),
    };
  });

  return <HubLessonLayout title={t(module.title)} step={step} items={items} wide={lab}>
    {requestedActivityId && !requested && <p className="hub-inline-notice" role="status">{t('That activity is unavailable. An assigned activity is shown below.')}</p>}
    <div hidden={justFinished}>
      {activities.map(activity => <ActivitySlot key={activity.id} activity={activity} active={active === activity} busy={busyActivityId === activity.id}
        onActivityProgress={recordActivityProgress}
        onCompleteActivity={complete} onReloadProgress={onReloadProgress} reference={lab && active === activity ? reference : null}/>)}
    </div>
    {pending && <p className="hub-lesson-next"><HubNextLink href={stepHref(path, module, pending)}>{t('Next: {0}', [scopedContentText(locale, pending.title, pending.displayTranslation?.es, t)])}</HubNextLink></p>}
    {module.completed && <ModuleDone path={path} module={module} focus={justFinished}/>}
    {!lab && !justFinished && reference}
  </HubLessonLayout>;
}

function LockedModule({ path, module, step }) {
  const { t } = useHubLocale();
  const requirement = useRequirement();
  const required = path.modules.find(item => !item.locked && !item.completed);
  return <HubLessonLayout title={t(module.title)} step={step} items={[]}>
    <section className="hub-activity-card" role="status">
      <h2>{t('This step is not open yet')}</h2>
      <p>{requirement(path, module)}</p>
      {required && <HubNextLink href={stepHref(path, required)}>{t('Go to {0}', [t(required.title)])}</HubNextLink>}
    </section>
  </HubLessonLayout>;
}

export default function HubLearningPath({ path, selectedModuleId, ...lesson }) {
  const { t } = useHubLocale();
  const module = path.modules.find(item => item.id === selectedModuleId) || path.modules[0];
  if (!module) return <><h1>{t('Learning workspace')}</h1><p className="hub-empty-state">{t('No learning modules are currently assigned.')}</p><HubBackLink href="#/home">{t('My course')}</HubBackLink></>;
  const step = t('Step {0} of {1}', [stepNumber(path, module), path.modules.length]);
  if (module.locked) return <LockedModule path={path} module={module} step={step}/>;
  return <ModuleLesson key={moduleHref(path, module)} path={path} module={module} step={step} {...lesson}/>;
}
