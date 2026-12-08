import { HubError } from './HubError.js';
import { workspaceUuid } from './hubWorkspaceService.js';

const activityComplete = activity => activity.status === 'completed' || activity.completed === true;
const resumableActivity = activity => !activityComplete(activity) && !activity.readOnly &&
  !(activity.type === 'quick_simulation' && activity.content?.policyStatus === 'required');

function parsePointer(body) {
  if (body?.kind === 'module') {
    return {kind: 'module', scopeId: workspaceUuid(body.courseId), moduleId: workspaceUuid(body.moduleId), itemId: workspaceUuid(body.activityId)};
  }
  if (body?.kind === 'studio') {
    return {kind: 'studio', scopeId: workspaceUuid(body.releaseId), moduleId: null, itemId: workspaceUuid(body.lessonId)};
  }
  throw new HubError(400, 'HUB_VALIDATION_ERROR', 'A learning activity or Studio lesson is required.');
}

export function createHubLearningResumeService(repository, studioService) {
  async function resolve(identity, pointer, locale, advance) {
    if (pointer.kind === 'module') {
      const {enrolments} = await repository.getLearningPath(identity, pointer.scopeId);
      const path = enrolments.find(item => item.course.id === pointer.scopeId && item.status !== 'withdrawn');
      const module = path?.modules.find(item => item.id === pointer.moduleId && item.available);
      const previous = module?.activities.find(item => item.id === pointer.itemId);
      if (!previous) return null;

      const eligible = item => item.available && item.status !== 'completed' && item.activities.some(resumableActivity);
      const index = path.modules.indexOf(module);
      const nextModule = eligible(module) ? module : advance &&
        ([...path.modules.slice(index + 1), ...path.modules.slice(0, index)].find(eligible));
      const activity = nextModule === module && resumableActivity(previous) ? previous
        : advance && nextModule?.activities.find(resumableActivity);
      return activity ? {kind: 'module', courseId: pointer.scopeId, moduleId: nextModule.id, activityId: activity.id} : null;
    }

    const result = await studioService?.learner(identity, locale, pointer.scopeId);
    const course = result?.courses.find(item => item.releaseId === pointer.scopeId && item.enrolmentId && !item.completedAt);
    if (!course) return null;
    const lessons = course.document.modules.flatMap(module => module.lessons);
    const previous = lessons.find(item => item.id === pointer.itemId);
    if (!previous) return null;
    const completed = new Set(course.completedLessons);
    const pending = item => !completed.has(item.id);
    const lesson = pending(previous) ? previous : advance && (lessons.find(item => item.required !== false && pending(item)) || lessons.find(pending));
    return lesson ? {kind: 'studio', releaseId: pointer.scopeId, lessonId: lesson.id, title: lesson.title} : null;
  }

  return {
    async read(identity, locale) {
      const pointers = await repository.listLearningResume(identity);
      for (const pointer of pointers) {
        const target = await resolve(identity, pointer, locale, true);
        if (target) return {target};
      }
      return {target: null};
    },
    async save(identity, body) {
      const pointer = parsePointer(body);
      const target = await resolve(identity, pointer, 'en', false);
      if (!target) throw new HubError(404, 'HUB_RESUME_UNAVAILABLE', 'This activity is unavailable for resuming.');
      await repository.saveLearningResume(identity, pointer);
    },
  };
}
