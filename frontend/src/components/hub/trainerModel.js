import {stepProgressPercentage} from './hubLearningModel.js';

// Trainer views of server records. Never infer inactivity, permission or a score here.
export const trainerPages = [
  {id: 'home', label: 'Today', sections: ['home']},
  {id: 'management', label: 'Learners', sections: ['management', 'groups', 'detail']},
  {id: 'curriculum', label: 'Courses', sections: ['curriculum', 'assign', 'assignments', 'media']},
  {id: 'evaluations', label: 'Evaluations', sections: ['evaluations', 'reports']},
  {id: 'simulator', label: 'Simulator', sections: ['simulator', 'simulator-statistics', 'simulator-settings']},
];
export const learnerTabs = [['management', 'People'], ['groups', 'Groups']];
export const courseTabs = [['curriculum', 'Courses'], ['assignments', 'Assignments'], ['media', 'Assets']];
export const evaluationTabs = [['evaluations', 'Checkpoints'], ['reports', 'Results']];
export const simulatorTabs = [['simulator', 'Sessions'], ['simulator-statistics', 'Statistics'], ['simulator-settings', 'Settings']];

// Older addresses open the page that replaced them.
const moved = {progress: 'management', coaching: 'management'};
export const trainerSection = section => {
  const name = section.split('?')[0];
  return moved[name] || name;
};

export const assignHref = params => {
  const query = new URLSearchParams(params).toString();
  return `#hub-assign${query ? `?${query}` : ''}`;
};

/** The latest attempt set of each learner for each current checkpoint. */
export function checkpointResults(policies) {
  const evaluations = new Map((policies?.evaluations || []).map(row => [row.id, row]));
  const latest = new Map();
  for (const set of policies?.attemptSets || []) {
    if (!evaluations.has(set.evaluation_id)) continue;
    const key = `${set.evaluation_id}:${set.identity_id}`;
    if (!latest.has(key) || latest.get(key).set_number < set.set_number) latest.set(key, set);
  }
  return [...latest.values()].map(set => {
    const attempts = (policies.attempts || []).filter(row => row.evaluation_id === set.evaluation_id && row.identity_id === set.identity_id);
    const current = attempts.filter(row => row.attempt_set_id === set.id);
    const scores = attempts.filter(row => row.status !== 'in_progress' && row.score !== null && row.score !== undefined).map(row => Number(row.score)).filter(Number.isFinite);
    const passed = attempts.some(row => row.status === 'submitted' && row.result_status === 'successful');
    return {
      key: set.id,
      learnerId: set.identity_id,
      learnerName: set.postulante?.display_name || set.postulante?.username || '',
      evaluation: evaluations.get(set.evaluation_id),
      used: current.length,
      max: set.max_attempts || 3,
      best: scores.length ? Math.max(...scores) : null,
      state: passed ? 'passed' : set.status === 'closed' ? 'closed' : 'open',
    };
  });
}
// The server returns the newest 500 attempt sets.
export const checkpointsTruncated = policies => (policies?.attemptSets || []).length >= 500;
export const blockedCheckpoints = policies => checkpointResults(policies).filter(row => row.state === 'closed');

export const activeEnrolments = learner => (learner.enrolments || []).filter(row => row.status !== 'withdrawn');
/** The course a learner is on: the first unfinished one, otherwise the last finished one. */
export function currentCourse(learner) {
  const rows = activeEnrolments(learner);
  const enrolment = rows.find(row => row.status !== 'completed') || rows.at(-1);
  if (!enrolment) return null;
  const activities = (enrolment.modules || []).flatMap(module => module.activities || []);
  const completed = enrolment.completedActivities ?? activities.filter(row => row.status === 'completed').length;
  const total = enrolment.totalActivities ?? activities.length;
  return {title: enrolment.course?.title || 'Assigned course', others: rows.length - 1, percentage: stepProgressPercentage(completed, total), completed: enrolment.status === 'completed'};
}
export function learnerStatus(learner, blockedIds) {
  if (blockedIds.has(learner.id)) return {label: 'No attempts left', needsHelp: true};
  const course = currentCourse(learner);
  if (!course) return {label: 'Needs a course', needsHelp: true};
  if (course.completed) return {label: 'Completed', needsHelp: false};
  return {label: course.percentage > 0 ? 'In progress' : 'Not started', needsHelp: false};
}

/** Assignment rows carry names, not account IDs, so overdue work is grouped by course. */
export function overdueCourses(assignments) {
  const courses = new Map();
  for (const row of assignments || []) {
    if (row.status !== 'overdue') continue;
    const key = row.courseId || row.courseTitle;
    if (!courses.has(key)) courses.set(key, {key, title: row.courseTitle, learners: []});
    courses.get(key).learners.push(row.learnerName);
  }
  return [...courses.values()];
}
export const unpublishedCheckpoints = policies => (policies?.evaluations || []).filter(row => row.publication_status !== 'published' || row.is_provisional);

/** Distinct reasons recorded for the wrong answers of one attempt. */
export function attemptMistakes(attempt, itemResults) {
  const items = (itemResults || []).filter(row => row.attempt_id === attempt.id && row.is_correct === false);
  const operations = (attempt.operationResults || []).filter(row => row.is_correct === false);
  const reasons = [...items, ...operations].flatMap(row => row.failure_points?.length ? row.failure_points.map(String) : [(row.item_code || row.operation_type || '').replaceAll('_', ' ')]);
  return [...new Set(reasons.filter(Boolean))];
}
