// A linked account identifies a person. Without one, only the entered name is
// known, so those sessions never merge with an account of the same name.
export const sessionGroupKey = session => session.learner?.id
  ? `learner:${session.learner.id}`
  : `name:${session.trainee_name || 'Unknown Trainee'}`;

export const sessionPersonName = session => session.learner?.displayName || session.trainee_name || 'Unknown Trainee';
