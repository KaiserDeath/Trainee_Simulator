import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptMistakes, blockedCheckpoints, checkpointResults, currentCourse, learnerStatus, overdueCourses, trainerSection} from '../src/components/hub/trainerModel.js';

const policies = {
  evaluations: [{id: 'cp1', title: 'Checkpoint 1'}],
  attemptSets: [
    {id: 'old', evaluation_id: 'cp1', identity_id: 'ada', set_number: 1, status: 'closed'}, {id: 'new', evaluation_id: 'cp1', identity_id: 'ada', set_number: 2, status: 'open'},
    {id: 'bo', evaluation_id: 'cp1', identity_id: 'bo', set_number: 1, status: 'closed'}, {id: 'cy', evaluation_id: 'cp1', identity_id: 'cy', set_number: 1, status: 'closed'},
    {id: 'gone', evaluation_id: 'archived', identity_id: 'bo', set_number: 1, status: 'closed'},
  ],
  attempts: [
    {id: 1, evaluation_id: 'cp1', identity_id: 'ada', attempt_set_id: 'old', status: 'scored', result_status: 'unsuccessful', score: 80},
    {id: 2, evaluation_id: 'cp1', identity_id: 'bo', attempt_set_id: 'bo', status: 'scored', result_status: 'unsuccessful', score: '90.00'},
    {id: 3, evaluation_id: 'cp1', identity_id: 'cy', attempt_set_id: 'cy', status: 'submitted', result_status: 'successful', score: 100},
  ],
};
test('only the latest closed set without a pass needs a trainer', () => {
  assert.deepEqual(blockedCheckpoints(policies).map(row => [row.learnerId, row.best, row.used]), [['bo', 90, 1]]);
  assert.deepEqual(checkpointResults(policies).map(row => [row.learnerId, row.state, row.best]), [['ada', 'open', 80], ['bo', 'closed', 90], ['cy', 'passed', 100]]);
  assert.deepEqual(blockedCheckpoints(null), []);
});
test('status uses assigned courses and never treats a withdrawn one as current', () => {
  const learner = {id: 'bo', enrolments: [{status: 'withdrawn', course: {title: 'Old'}}]};
  assert.equal(currentCourse(learner), null);
  assert.equal(learnerStatus(learner, new Set()).label, 'Needs a course');
  assert.equal(learnerStatus(learner, new Set(['bo'])).label, 'No attempts left');
  const active = {id: 'x', enrolments: [{status: 'completed', course: {title: 'A'}, totalActivities: 2, completedActivities: 2}, {status: 'in_progress', course: {title: 'B'}, totalActivities: 4, completedActivities: 1}]};
  assert.deepEqual(currentCourse(active), {title: 'B', others: 1, percentage: 25, completed: false});
  assert.equal(learnerStatus({id: 'y', enrolments: [{status: 'assigned', totalActivities: 4, completedActivities: 0}]}, new Set()).label, 'Not started');
});
test('overdue work groups by course, mistakes are distinct, and old addresses still open', () => {
  assert.deepEqual(overdueCourses([{status: 'overdue', courseTitle: 'A', learnerName: 'Ada'}, {status: 'completed', courseTitle: 'A', learnerName: 'Bo'}, {status: 'overdue', courseTitle: 'A', learnerName: 'Cy'}])[0].learners, ['Ada', 'Cy']);
  const items = [{attempt_id: 1, is_correct: false, failure_points: ['Wrong amount']}, {attempt_id: 1, is_correct: false, failure_points: ['Wrong amount']}, {attempt_id: 1, is_correct: false, failure_points: [], item_code: 'game_history'}, {attempt_id: 2, is_correct: false, failure_points: ['Other']}];
  assert.deepEqual(attemptMistakes({id: 1}, items), ['Wrong amount', 'game history']);
  assert.equal(trainerSection('coaching'), 'management');
  assert.equal(trainerSection('assign?learner=1'), 'assign');
});
