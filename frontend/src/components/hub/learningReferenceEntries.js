import { scopedContentText } from '../../i18n/hubContent';
import { moduleHref, studioLessonHref } from './hubLearningModel';
import { hubActivityHandler } from './hubModuleContract';

const excludedHandlers = new Set(['official', 'policyBlocked', 'unsupported']);
const searchable = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

function textList(values) {
  return [...new Set(values.flat().filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))];
}

function preview(note, terms) {
  if (!note) return '';
  const words = note.split(/\s+/);
  if (words.length <= 32) return note;
  const match = words.findIndex(word => terms.some(term => searchable(word).includes(term)));
  const start = Math.max(0, match - 8);
  const end = start + 32;
  return `${start ? '… ' : ''}${words.slice(start, end).join(' ')}${end < words.length ? ' …' : ''}`;
}

export function assignedReferenceEntries(path, locale, t) {
  return path.modules.filter(module => !module.locked).flatMap(module => (module.activities || [])
    .filter(activity => !excludedHandlers.has(hubActivityHandler(activity)))
    .map(activity => {
      const ct = source => scopedContentText(locale, source, activity.displayTranslation?.es, t);
      const content = activity.content || {};
      const sections = Array.isArray(content.sections) ? content.sections : [];
      const notes = textList([
        activity.summary, content.summary, content.learningObjectives, content.keyPoints, content.topics,
        content.introduction, content.instructions, content.steps, content.paragraphs, content.body,
        ...sections.flatMap(section => [section?.title, section?.paragraphs]),
      ]).map(ct);
      return {id: activity.id, moduleId: module.id, moduleTitle: t(module.title), title: ct(activity.title), href: moduleHref(path, module, activity.id), notes};
    }));
}

export function studioReferenceEntries(release, modules) {
  return modules.flatMap(module => module.lessons.map(lesson => ({
    id: lesson.id,
    moduleId: module.id,
    moduleTitle: module.title,
    title: lesson.title,
    href: studioLessonHref(release, lesson.id),
    notes: textList((lesson.body || '').split(/\r?\n/).map(line => line.replace(/^\s*(?:#{1,3}|[-*])\s+/, '').replace(/\*\*([^*]+)\*\*/g, '$1'))),
  })));
}

export function findReferenceEntries(entries, query, activeModuleId) {
  const terms = searchable(query).split(' ').filter(Boolean);
  const ordered = [...entries.filter(entry => entry.moduleId === activeModuleId), ...entries.filter(entry => entry.moduleId !== activeModuleId)];
  return ordered.flatMap(entry => {
    const completeText = searchable([entry.title, entry.moduleTitle, ...entry.notes].join(' '));
    if (!terms.every(term => completeText.includes(term))) return [];
    const matchingNote = terms.length && entry.notes.find(note => terms.some(term => searchable(note).includes(term)));
    return [{...entry, excerpt: preview(matchingNote || entry.notes[0], terms)}];
  });
}
