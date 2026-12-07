import { HubError } from './HubError.js';
import { workspaceUuid } from './hubWorkspaceService.js';
import { hubMigrationCapability } from './hubMigrationCapability.js';

const emptyAudience = { mode: 'selected', learnerIds: [], cohortIds: [], futureMembers: false, allLearners: false };
const invalid = message => new HubError(400, 'HUB_STUDIO_INVALID', message || 'Check the course details and try again.');
const text = (value, max) => {
  if (typeof value !== 'string' || value.length > max) throw invalid();
  return value.trim();
};

function normalizeAudience(value = emptyAudience) {
  if (!['selected', 'newHires', 'optional'].includes(value.mode)) throw invalid();
  const ids = (list, limit) => {
    if (!Array.isArray(list) || list.length > limit) throw invalid();
    return [...new Set(list.map(id => workspaceUuid(id)))];
  };
  const dueOn = value.mode === 'selected' ? value.dueOn || null : null;
  if (dueOn && (typeof dueOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueOn) || !Number.isFinite(Date.parse(dueOn)) || new Date(dueOn).toISOString().slice(0,10) !== dueOn)) throw invalid();
  return {
    mode: value.mode,
    dueOn,
    learnerIds: ids(value.learnerIds, 100),
    cohortIds: ids(value.cohortIds, 10),
    futureMembers: value.futureMembers === true,
    allLearners: value.mode === 'optional' && value.allLearners === true,
  };
}

export function normalizeStudioDocument(value, { publish = false } = {}) {
  if (!value || !Array.isArray(value.modules) || value.modules.length > 20) throw invalid();
  const title = text(value.title, 200);
  const bilingual = value.bilingual === true;
  const titleEs = text(value.titleEs || '', 200);
  const usedIds = new Set();
  const toId = id => {
    id = workspaceUuid(id);
    if (usedIds.has(id)) throw invalid();
    usedIds.add(id);
    return id;
  };

  const modules = value.modules.map(module => {
    if (!module || !Array.isArray(module.lessons) || module.lessons.length > 20) throw invalid();
    return {
      id: toId(module.id),
      title: text(module.title, 200),
      titleEs: text(module.titleEs || '', 200),
      lessons: module.lessons.map(lesson => {
        if (!lesson || !Array.isArray(lesson.options) || lesson.options.length > 4 ||
          !Array.isArray(lesson.optionsEs) || lesson.optionsEs.length > 4) throw invalid();
        return {
          id: toId(lesson.id),
          title: text(lesson.title, 200), titleEs: text(lesson.titleEs || '', 200),
          body: text(lesson.body || '', 12000), bodyEs: text(lesson.bodyEs || '', 12000),
          assetId: workspaceUuid(lesson.assetId, true), required: lesson.required !== false,
          question: text(lesson.question || '', 500), questionEs: text(lesson.questionEs || '', 500),
          options: lesson.options.map(option => text(option, 200)),
          optionsEs: lesson.optionsEs.map(option => text(option, 200)),
          answer: Number.isInteger(lesson.answer) && lesson.answer >= 0 && lesson.answer <= 3 ? lesson.answer : null,
        };
      }),
    };
  });
  const description = text(value.description || '', 1000);
  const descriptionEs = text(value.descriptionEs || '', 1000);
  const minutes = value.minutes ?? null;
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 10000)) throw invalid();
  if (JSON.stringify(modules).length > 70000) throw invalid('This course is too large. Shorten its lesson text.');
  if (publish) {
    if (!title || !modules.length || modules.some(module => !module.title || !module.lessons.length ||
        module.lessons.some(lesson => !lesson.title || (!lesson.body && !lesson.assetId && !lesson.question)))) {
      throw invalid('Add a title and at least one complete lesson to each module.');
    }
    if (!modules.some(module => module.lessons.some(lesson => lesson.required))) {
      throw invalid('Mark at least one lesson as required.');
    }
    if (modules.some(module => module.lessons.some(lesson => lesson.question && (lesson.options.length < 2 ||
        lesson.options.some(option => !option) || lesson.answer === null || lesson.answer >= lesson.options.length)))) {
      throw invalid('Add at least two answers and choose the correct one for each knowledge check.');
    }
    if (bilingual && (!titleEs || (description && !descriptionEs) || modules.some(module => !module.titleEs ||
        module.lessons.some(lesson => !lesson.titleEs || (lesson.body && !lesson.bodyEs) ||
          (lesson.question && (!lesson.questionEs || lesson.options.length !== lesson.optionsEs.length ||
            lesson.optionsEs.some(option => !option))))))) {
      throw invalid('Complete the Spanish text before submitting a bilingual course.');
    }
  }
  return { title, titleEs, description, descriptionEs, bilingual, minutes, coverAssetId: workspaceUuid(value.coverAssetId,true), modules };
}

function learnerCourse(entry, locale) {
  const spanish = locale === 'es' && entry.bilingual;
  const translate = (row, property) => (spanish ? row[property + 'Es'] : row[property]) || '';
  const document = entry.document;
  return {
    ...entry,
    document: {
      title: translate(document, 'title'),
      description: translate(document, 'description'),
      minutes: document.minutes,
      modules: document.modules?.map(module => ({
        id: module.id, title: translate(module, 'title'),
        lessons: module.lessons.map(lesson => ({
          id: lesson.id, title: translate(lesson, 'title'), body: translate(lesson, 'body'),
          assetId: lesson.assetId, required: lesson.required, question: translate(lesson, 'question'),
          options: translate(lesson, 'options'),
        })),
      })) || [],
    },
  };
}

export function createHubStudioService({ client, enabled }) {
  const isAvailable = hubMigrationCapability(client, 'studio_new_hire');
  async function rpc(name, params) {
    const { data, error } = await client.rpc(name, params);
    if (!error) return data;
    const errors = [
      ['HUB_ACCESS_DENIED', 404, 'This item is outside your workspace.'],
      ['HUB_OBJECT_NOT_FOUND', 404, 'This course or lesson could not be found.'],
      ['HUB_STUDIO_EMPTY', 400, 'Add at least one lesson before submitting.'],
      ['HUB_STUDIO_ASSET_UNAVAILABLE', 400, 'Choose a published asset before submitting this course.'],
      ['HUB_INVALID_INPUT', 400, 'Check the course details and try again.'],
      ['HUB_SEPARATE_APPROVER_REQUIRED', 409, 'An administrator who did not edit this release must approve it.'],
      ['HUB_REVISION_CONFLICT', 409, 'This draft changed elsewhere. Review the latest draft before saving.'],
      ['HUB_TRANSLATION_INVALID', 409, 'The translation must match the English course.'],
    ];
    const found = errors.find(([code]) => error.message?.includes(code));
    if (found) throw new HubError(found[1], found[0], found[2]);
    throw new HubError(503, 'HUB_STUDIO_UNAVAILABLE', 'The course workspace could not be loaded. Try again.');
  }

  const featureOff = () => new HubError(503, 'HUB_STUDIO_PAUSED', 'Course authoring is paused.');
  return Object.freeze({
    isAvailable,
    async staff(identity, course) {
      if ((!enabled && !course) || !await isAvailable()) return { enabled: false, courses: [], notifications: [] };
      const result = await rpc('hub_studio_staff', { p_subject: identity.subjectId, p_course: workspaceUuid(course, true) });
      return { enabled, ...result };
    },
    async audience(identity, search = '', selected = '') {
      if (!await isAvailable()) return { people: [], cohorts: [], reviewers: [] };
      const ids = text(selected, 4100).split(',').filter(Boolean).map(id => workspaceUuid(id));
      return rpc('hub_studio_audience_options', { p_subject: identity.subjectId, p_search: text(search, 120), p_selected: ids });
    },
    audiencePreview(identity, audience) {
      return rpc('hub_studio_audience_preview', { p_subject: identity.subjectId, p_configuration: normalizeAudience(audience) });
    },
    async report(identity, cursor) {
      if (!await isAvailable()) return { assignments: [], excluded: [] };
      return rpc('hub_studio_assignment_report', { p_subject: identity.subjectId, p_after: workspaceUuid(cursor, true) });
    },
    async command(identity, course, body) {
      if (!enabled || !await isAvailable()) throw featureOff();
      const { command } = body;
      if (!['create', 'edit', 'save', 'submit', 'approve', 'changes', 'assign'].includes(command)) throw invalid();
      const hasDocument = ['create', 'save', 'submit'].includes(command);
      const document = hasDocument ? normalizeStudioDocument(body.document, { publish: command === 'submit' }) : null;
      if (command === 'create' && !document.title) throw invalid('Enter a course title.');
      const audience = ['assign', 'save'].includes(command) ? normalizeAudience(body.audience) : null;
      return rpc('hub_studio_command', {
        p_subject: identity.subjectId, p_command: command, p_course: workspaceUuid(course),
        p_release: workspaceUuid(body.releaseId, true), p_revision: Number.isInteger(body.revision) ? body.revision : null,
        p_document: document, p_audience: audience, p_note: text(body.note || '', 2000),
        p_reviewer: workspaceUuid(body.reviewerId, true),
      });
    },
    async learner(identity, locale, release) {
      if (!await isAvailable()) return { courses: [] };
      const entries = await rpc('hub_studio_learner', { p_subject: identity.subjectId, p_release: workspaceUuid(release, true) });
      return { courses: entries.map(entry => learnerCourse(entry, locale)) };
    },
    learn(identity, release, body) {
      if (!['start', 'complete'].includes(body.command)) throw invalid();
      return rpc('hub_studio_learning_command', {
        p_subject: identity.subjectId, p_release: workspaceUuid(release),
        p_lesson: workspaceUuid(body.lessonId, true), p_choice: Number.isInteger(body.choice) ? body.choice : null,
        p_command: body.command,
      });
    },
  });
}
