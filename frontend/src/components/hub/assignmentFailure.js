import {hubMessage, hubServerMessage} from '../../i18n/hubLocale.js';

export const unconfirmedAssignment = 'The course assignment could not be confirmed. Try again.';
// Trying again cannot fix these.
const settled = ['HUB_OBJECT_NOT_FOUND', 'HUB_COURSE_ENROLMENT_WITHDRAWN'];

/** Why an operator course was not assigned, and whether trying again can help. */
export function assignmentFailure(requestError) {
  const {code, message} = requestError?.response?.data?.error || {};
  return {
    reason: code === 'HUB_OBJECT_NOT_FOUND'
      ? 'The learner or course is unavailable for this assignment. Ask a training administrator to check your access.'
      : hubServerMessage(message, hubMessage('The course could not be assigned. Try again.')),
    retry: !settled.includes(code),
  };
}
