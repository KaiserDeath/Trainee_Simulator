// Display projections of server-authorized records. Never infer permission or scoring.
export const courseKey = path => String(path.course?.id || path.enrolment?.id || 'assigned');
export function normaliseLearningPaths(data) {
  const direct = data?.learningPath || data?.path || ((data?.course || data?.modules) ? data : null);
  const sources = direct ? [direct] : (data?.enrolments || []).filter(row => row.status !== 'withdrawn');
  return sources.map(source => {
    const rawModules = source.modules || [];
    const byId = new Map(rawModules.map(module => [module.id, module]));
    const modules = rawModules.map(module => {
      const activities = (module.activities || []).map(activity => ({
        ...activity,
        completed: activity.completed || activity.status === 'completed',
        readOnly: activity.readOnly || (module.status === 'completed' && (module.activities || []).some(item => item.content?.executionKind === 'official_evaluation')),
      }));
      const completed = activities.filter(activity => activity.completed).length;
      return {
        ...module,
        order: module.order ?? module.position,
        locked: module.locked ?? module.available === false,
        completed: module.completed || module.status === 'completed',
        prerequisites: module.prerequisites || (module.prerequisiteModuleIds || []).map(id => ({id, title: byId.get(id)?.title || 'Assigned prerequisite', completed: byId.get(id)?.status === 'completed'})),
        progress: {completedActivities: completed, totalActivities: activities.length, percentage: activities.length ? Math.round(completed / activities.length * 100) : 0},
        activities,
      };
    });
    const activities = modules.flatMap(module => module.activities);
    const completed = activities.filter(activity => activity.completed).length;
    return {enrolment: direct ? source.enrolment : source, course: source.course || {}, modules, progress: {completedActivities: completed, totalActivities: activities.length, percentage: activities.length ? Math.round(completed / activities.length * 100) : 0}};
  });
}

export function learnerRoute(hash) {
  const [pathname, query = ''] = (hash || '').replace(/^#/, '').split('?');
  const parameters = new URLSearchParams(query);
  if (['/practice','/results','/account'].includes(pathname)) return {kind:pathname.slice(1)};
  if (pathname === '/evaluations') {
    const checkpoint = parameters.get('checkpoint');
    return checkpoint ? {kind: 'evaluations', checkpoint} : {kind: 'evaluations'};
  }
  if (['/groups', 'hub-groups'].includes(pathname)) return {kind: 'groups'};
  if (['/learn', 'hub-learning'].includes(pathname)) return {kind: 'learn'};
  const studio = /^\/studio\/releases\/([^/]+)$/.exec(pathname);
  if (studio) {
    try {
      const release = decodeURIComponent(studio[1]);
      const lesson = parameters.get('lesson');
      return lesson ? {kind: 'studio', release, lesson} : {kind: 'studio', release};
    } catch {return {kind: 'missing'};}
  }
  const match = /^\/courses\/([^/]+)\/modules\/([^/]+)$/.exec(pathname);
  if (match) {
    try {
      const route = {kind: 'module', course: decodeURIComponent(match[1]), module: decodeURIComponent(match[2])};
      const activity = parameters.get('activity');
      return activity ? {...route, activity} : route;
    }
    catch {return {kind: 'missing'};}
  }
  // The catalog became the path on the learner home; its old links still open there.
  return {kind: ['', '/home', '/catalog', 'hub-main-content'].includes(pathname) ? 'home' : 'missing'};
}
export const moduleHref = (path, module, activityId) => {
  const href = `#/courses/${encodeURIComponent(courseKey(path))}/modules/${encodeURIComponent(module.id)}`;
  return activityId ? `${href}?${new URLSearchParams({activity: activityId})}` : href;
};
export const studioLessonHref = (release, lessonId) => {
  const href = `#/studio/releases/${encodeURIComponent(release)}`;
  return lessonId ? `${href}?${new URLSearchParams({lesson: lessonId})}` : href;
};
export const evaluationHref = code => code ? `#/evaluations?${new URLSearchParams({checkpoint: code})}` : '#/evaluations';
export function checkpointModuleLinks(paths) {
  const links = new Map();
  for (const path of paths) {
    for (const [index, module] of path.modules.entries()) {
      const activity = module.activities.find(item => item.content?.executionKind === 'official_evaluation');
      const code = activity?.content?.evaluationCode;
      if (!code || (links.has(code) && !links.get(code).locked)) continue;
      const prerequisite = module.prerequisites?.find(item => !item.completed);
      const following = path.modules.slice(index + 1).find(item => !item.locked && !item.completed);
      links.set(code, {
        path, module,
        locked: module.locked,
        prerequisite,
        nextModule: module.completed && following ? following : null,
      });
    }
  }
  return links;
}
export const activityComplete = activity => Boolean(activity.completed || activity.status === 'completed');

export function stepProgressPercentage(completed, total) {
  if (!Number.isFinite(completed) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(completed < total ? 99 : 100, Math.round(completed / total * 100)));
}

export function activityProgressPercentage(activity, steps) {
  if (activityComplete(activity)) return 100;
  return Math.min(99, stepProgressPercentage(steps?.completed, steps?.total));
}

export const formatProgressPercentage = (percentage, locale) =>
  new Intl.NumberFormat(locale, { style: 'percent' }).format(percentage / 100);

export const nextModuleActivity = module => (module.activities || []).find(activity => !activityComplete(activity));
export function readingMinutes(activity) {
  if (activity?.type !== 'article') return null;
  const content = activity.content || {};
  const sections = Array.isArray(content.sections) ? content.sections : [];
  const passages = [content.body, content.paragraphs, ...sections.map(section => section.paragraphs)]
    .flat().filter(value => typeof value === 'string' && value.trim());
  if (!passages.length) return null;
  // A planning estimate from authored reading text, with no inferred lab or video time.
  return Math.ceil(passages.join(' ').trim().split(/\s+/).length / 180);
}
export function nextLearningModule(paths) {
  let firstAvailable = null;
  for (const path of paths) {
    for (const module of path.modules) {
      if (module.locked || module.completed) continue;
      const candidate = {path, module};
      if (!firstAvailable) firstAvailable = candidate;
      if (module.status === 'in_progress' || (module.activities || []).some(activityComplete)) return candidate;
    }
  }
  return firstAvailable;
}

const officialEvaluation = module => (module.activities || []).find(activity => activity.content?.executionKind === 'official_evaluation');
export const isCheckpoint = module => Boolean(officialEvaluation(module));
/** "Checkpoint 1 — Game Platforms" gives a short name and the topic it covers. */
export function checkpointName(title) {
  const [short, topic = ''] = title.split(' — ');
  return {short, topic};
}
/** A checkpoint opens its evaluation; every other step opens the activity to do next. */
export function stepHref(path, module, activity = nextModuleActivity(module) || module.activities?.[0]) {
  return activity?.content?.executionKind === 'official_evaluation' ? evaluationHref(activity.content.evaluationCode) : moduleHref(path, module, activity?.id);
}
export const stepNumber = (path, module) => path.modules.indexOf(module) + 1;
export const missingPrerequisites = (path, module) => (module.prerequisites || []).filter(item => !item.completed)
  .map(({id, title}) => ({title, module: path.modules.find(item => item.id === id)}));
/** Each section of a course ends at a checkpoint. */
export function courseSections(path) {
  const sections = [];
  let modules = [];
  for (const module of path.modules) {
    modules.push(module);
    if (isCheckpoint(module)) {
      sections.push({checkpoint: module, modules});
      modules = [];
    }
  }
  if (modules.length) sections.push({checkpoint: null, modules});
  return sections;
}

export const evaluationStatusText = {
  passed: 'Passed',
  failed: 'Not passed',
  running: 'In progress',
  scored: 'Not yet submitted',
  unpublished: 'Not open yet',
  locked: 'Not open yet',
  closed: 'No attempts left',
  ready: 'Ready to start',
};
/** One reading of the server's evaluation record, shared by the checkpoint and results pages. */
export function evaluationState(evaluation, link) {
  const available = evaluation.publication_status === 'published' && !evaluation.is_provisional;
  const latest = evaluation.attempts?.[0];
  const running = latest?.status === 'in_progress';
  const submitted = latest?.status === 'submitted';
  const locked = Boolean(link?.locked);
  const canStart = available && !locked && !running && !submitted && evaluation.attemptSet?.status !== 'closed' && evaluation.attemptsRemaining > 0;
  const state = submitted ? (latest.result_status === 'successful' ? 'passed' : 'failed') : running ? 'running'
    : latest?.status === 'scored' ? 'scored' : !available ? 'unpublished' : locked ? 'locked' : canStart ? 'ready' : 'closed';
  return {state, available, latest, running, submitted, canStart, canSubmit: Boolean(evaluation.canSubmit && latest)};
}
export function bestScore(evaluation) {
  const scores = (evaluation.attempts || []).filter(attempt => attempt.status !== 'in_progress' && attempt.score !== null && attempt.score !== undefined).map(attempt => Number(attempt.score)).filter(Number.isFinite);
  return scores.length ? Math.max(...scores) : null;
}

/** The course to continue: the last one opened, then one already started, then the first assigned. */
export function nextStudioCourse(courses, resumeTarget) {
  const incomplete = courses.filter(course => course.enrolmentId && !course.completedAt);
  return incomplete.find(course => course.releaseId === resumeTarget?.releaseId) || incomplete.find(course => course.studiedAt) || incomplete[0];
}
