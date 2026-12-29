import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {useState} from 'react';
import {updateHubAssessmentSettings} from '../../api/client';
import {OPERATION_TYPES} from './assessmentOptions';

export default function HubAssessmentLimits({settings:saved,onSaved,canEdit}) {
  const {t} = useHubLocale();
  const [settings,setSettings]=useState(saved);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const saveSettings = async (event) => {
    event.preventDefault(); setBusy(true); setNotice('');
    try {
      const response = await updateHubAssessmentSettings({
        durationMinutes: Number(settings.duration_minutes), minimumOperations: Number(settings.minimum_operations), maximumOperations: Number(settings.maximum_operations),
        operationTypes: settings.operation_types, advancedEnabled: settings.advanced_enabled,
      });
      setSettings(response.data.settings); onSaved?.(response.data.settings); setNotice(hubMessage("Assessment settings saved. New attempts will use this configuration."));
    } catch (error) { setNotice(hubServerMessage(error?.response?.data?.error?.message || hubMessage("Assessment settings could not be saved."), hubMessage("Assessment settings could not be saved."))); }
    finally { setBusy(false); }
  };

  const toggleType = (type) => setSettings((current) => ({ ...current, operation_types: current.operation_types.includes(type) ? current.operation_types.filter((item) => item !== type) : [...current.operation_types, type] }));
  return <section className="hub-admin-accounts" aria-labelledby="assessment-settings-title"><p className="hub-eyebrow">{t("Assessment")}</p><h2 id="assessment-settings-title">{t("Final assessment settings")}</h2><p className="hub-readonly-note">{t("These limits set the total operations in each assessment attempt. Simulator operations per minute are configured in the simulator dashboard.")}</p><form className="hub-account-form" onSubmit={saveSettings}>
      <label>{t("Duration (minutes)")}<input type="number" min="1" disabled={!canEdit} value={settings.duration_minutes} onChange={(event) => setSettings((value) => ({ ...value, duration_minutes: event.target.value }))} /></label>
      <label>{t("Minimum operations")}<input type="number" min="1" disabled={!canEdit} value={settings.minimum_operations} onChange={(event) => setSettings((value) => ({ ...value, minimum_operations: event.target.value }))} /></label>
      <label>{t("Maximum operations")}<input type="number" min="1" disabled={!canEdit} value={settings.maximum_operations} onChange={(event) => setSettings((value) => ({ ...value, maximum_operations: event.target.value }))} /></label>
      <label><input type="checkbox" disabled={!canEdit} checked={settings.advanced_enabled} onChange={(event) => setSettings((value) => ({ ...value, advanced_enabled: event.target.checked }))} />{t(" Advanced Settings")}</label>
      {settings.advanced_enabled && <fieldset className="hub-checklist" disabled={!canEdit}><legend>{t("Eligible operation types")}</legend>{OPERATION_TYPES.map((type) => <label key={type}><input type="checkbox" checked={settings.operation_types.includes(type)} onChange={() => toggleType(type)} /><span>{t(type)}</span></label>)}</fieldset>}
      {canEdit && <button className="hub-primary-button" disabled={busy}>{t("Save settings")}</button>}
    </form>{notice&&<p role="status">{t(notice)}</p>}<p className="hub-readonly-note">{t("Defaults are 30 minutes and 2–6 randomly generated operations. Configuration revision ")}{settings.revision}{t("; each attempt retains its exact snapshot.")}</p></section>;
}
