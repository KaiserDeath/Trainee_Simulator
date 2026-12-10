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
  const filters = {query: parameters.get('q') || '', course: parameters.get('course') || '', state: parameters.get('state') || ''};
  if (pathname === '/catalog') return {kind: 'catalog', ...filters};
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
  return {kind: ['', '/home', 'hub-main-content'].includes(pathname) ? 'home' : 'missing'};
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
      const prerequisiteModule = path.modules.find(item => item.id === prerequisite?.id);
      const following = path.modules.slice(index + 1).find(item => !item.locked && !item.completed);
      links.set(code, {
        title: module.title,
        locked: module.locked,
        href: moduleHref(path, module, activity.id),
        prerequisite,
        prerequisiteHref: prerequisiteModule && moduleHref(path, prerequisiteModule, nextModuleActivity(prerequisiteModule)?.id),
        nextHref: module.completed && following ? moduleHref(path, following, nextModuleActivity(following)?.id) : null,
      });
    }
  }
  return links;
}
export const moduleState = module => module.locked ? 'locked' : module.completed ? 'completed' : 'available';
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
export function moduleReadingMinutes(module) {
  if (module.locked) return null;
  return (module.activities || []).reduce((total, activity) => total + (readingMinutes(activity) || 0), 0) || null;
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
