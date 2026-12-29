import { useHubLocale } from "../../i18n/HubLocaleContext";
import { sameSettings, validateSettings } from '../../domain/simulatorSettings';

export default function TrainerSettings({ draft, saved, loadError, status, onChange, onDiscard, onReload, onSave }) {
  const { t, intlLocale } = useHubLocale();
  const heading = <header className="trainer-page-heading"><div><h2>{t("Simulator settings")}</h2><p>{t("Defaults for every learner's operator simulator session.")}</p></div></header>;

  // Never offer editable fallback numbers: saving them would replace the real settings.
  if (!saved) return <div className="trainer-settings-page">
    {heading}
    {loadError
      ? <div className="trainer-inline-error" role="alert"><p>{t("Simulator settings could not be loaded. Nothing has been changed.")}</p><button type="button" className="trainer-secondary-action" onClick={onReload}>{t("Retry")}</button></div>
      : <p role="status" className="trainer-data-state">{t("Loading…")}</p>}
  </div>;

  const { values, errors, valid } = validateSettings(draft);
  const changed = !sameSettings(draft, saved);
  const saving = status === 'saving';
  const format = value => Math.round(value).toLocaleString(intlLocale);

  return <div className="trainer-settings-page">
    {heading}
    <form className="trainer-surface trainer-settings-form" aria-label={t("Simulator generation settings")} noValidate onSubmit={event => { event.preventDefault(); if (valid && changed && !saving) onSave(values); }}>
      <fieldset disabled={saving}>
        <legend>{t("Session length")}</legend>
        <p>{t("The session limit is the default for new sessions. Existing sessions retain their assigned duration.")}</p>
        <NumberField id="sessionTimeoutMinutes" label={t("Session limit")} suffix={t("min")} min="1" value={draft.sessionTimeoutMinutes} error={errors.sessionTimeoutMinutes} onChange={onChange} />
      </fieldset>
      <fieldset disabled={saving}>
        <legend>{t("Workload")}</legend>
        <p>{t("The rate includes Add Credits, Withdraw Credits, Create Account, Reset Password, and Refresh Balance requests combined.")}</p>
        <div className="trainer-rate-fields">
          <NumberField id="minOpm" label={t("Min operations/min")} min="0" value={draft.minOpm} error={errors.minOpm} onChange={onChange} />
          <NumberField id="maxOpm" label={t("Max operations/min")} min="0" value={draft.maxOpm} error={errors.maxOpm} onChange={onChange} />
        </div>
      </fieldset>
      <div className="trainer-queue-note">
        <strong>{valid
          ? t("A {0}-minute session targets about {1}–{2} operations.", [format(values.sessionTimeoutMinutes), format(values.sessionTimeoutMinutes * values.minOpm), format(values.sessionTimeoutMinutes * values.maxOpm)])
          : t("Correct the highlighted values to see the expected workload.")}</strong>
        <span>{t("Generation pauses while a session has 20 pending operations and resumes as they are resolved. Rate changes apply on the next generation cycle, including active sessions.")}</span>
      </div>
      <footer className="trainer-settings-actions">
        <button type="submit" className="trainer-primary-action" disabled={!changed || !valid || saving}>{saving ? t("Saving…") : t("Save settings")}</button>
        <button type="button" className="trainer-secondary-action" disabled={!changed || saving} onClick={onDiscard}>{t("Discard changes")}</button>
        <p role="status" data-tone={status === 'error' ? 'error' : undefined}>{status === 'error' ? t("Settings could not be saved. Your changes are still here; try again.") : changed ? t("Unsaved changes") : status === 'saved' ? t("Settings saved.") : ''}</p>
      </footer>
    </form>
  </div>;
}

function NumberField({ id, label, min, suffix, value, error, onChange }) {
  const { t } = useHubLocale();
  return <label className="trainer-number-field" htmlFor={`simulator-${id}`}>
    <span>{label}</span>
    <span className="trainer-number-input">
      <input id={`simulator-${id}`} aria-label={label} type="number" inputMode="numeric" min={min} value={value} aria-invalid={Boolean(error)} aria-describedby={error ? `simulator-${id}-error` : undefined} onChange={event => onChange(id, event.target.value)} />
      {suffix && <span aria-hidden="true">{suffix}</span>}
    </span>
    {error && <span className="trainer-field-error" id={`simulator-${id}-error`}>{t(error)}</span>}
  </label>;
}
