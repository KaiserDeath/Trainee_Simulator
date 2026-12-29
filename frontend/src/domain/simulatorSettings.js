export const settingsDraft = settings => ({
  sessionTimeoutMinutes: String(settings.sessionTimeoutMinutes),
  minOpm: String(settings.minOpm),
  maxOpm: String(settings.maxOpm)
});

const number = value => String(value).trim() === '' ? NaN : Number(value);

// Mirrors the server rules, so a rejected value is explained beside its field.
export function validateSettings(draft) {
  const values = {
    sessionTimeoutMinutes: number(draft.sessionTimeoutMinutes),
    minOpm: number(draft.minOpm),
    maxOpm: number(draft.maxOpm)
  };
  const errors = {};
  if (!Number.isFinite(values.sessionTimeoutMinutes) || values.sessionTimeoutMinutes <= 0) errors.sessionTimeoutMinutes = 'Enter a session limit greater than zero.';
  if (!Number.isFinite(values.minOpm) || values.minOpm < 0) errors.minOpm = 'Enter zero or a higher number.';
  if (!Number.isFinite(values.maxOpm) || values.maxOpm < 0) errors.maxOpm = 'Enter zero or a higher number.';
  else if (!errors.minOpm && values.maxOpm < values.minOpm) errors.maxOpm = 'The maximum must be equal to or higher than the minimum.';
  return {values, errors, valid: Object.keys(errors).length === 0};
}

export const sameSettings = (draft, settings) => {
  const {values} = validateSettings(draft);
  return Object.keys(values).every(key => values[key] === Number(settings[key]));
};
