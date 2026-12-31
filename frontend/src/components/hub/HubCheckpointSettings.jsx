import {useState} from 'react';
import {updateHubScoredEvaluationPolicy} from '../../api/client';
import {hubMessage, hubServerMessage, hubText} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubEvaluationPolicyEditor from './HubEvaluationPolicyEditor';

const numbers = [['duration_minutes', 'Minutes', 1], ['theory_weight', 'Theory %', 0, 100], ['practical_weight', 'Practical %', 0, 100], ['history_review_days', 'History window (days)', 1]];

function DraftSettings({evaluation, families, onSaved, onChange}) {
  const {t} = useHubLocale();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const selected = evaluation.selected_game_family_keys || [];
  const all = evaluation.game_family_selection_mode === 'all_verified';
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const limit = evaluation.history_record_limit;
      const response = await updateHubScoredEvaluationPolicy(evaluation.id, {
        expectedRevision: Number(evaluation.revision),
        durationMinutes: Number(evaluation.duration_minutes),
        theoryWeight: Number(evaluation.theory_weight),
        practicalWeight: Number(evaluation.practical_weight),
        includeAllVerifiedFamilies: all,
        gameFamilyKeys: selected,
        historyReviewDays: Number(evaluation.history_review_days),
        historyRecordLimit: limit === null || limit === undefined || limit === '' ? null : Number(limit),
      });
      onSaved(response.data.evaluation);
      setNotice(hubMessage('{0} settings saved. New attempts will retain this revision.', [hubText(evaluation.title)]));
    } catch (error) {
      const fallback = hubMessage('The scored evaluation settings could not be saved.');
      setNotice(hubServerMessage(error?.response?.data?.error?.message || fallback, fallback));
    } finally {setBusy(false);}
  }
  return <form onSubmit={save}>
    <div className="hub-number-fields">
      {numbers.map(([key, label, min, max]) => <label key={key}>{t(label)}<input type="number" required min={min} max={max} value={evaluation[key] ?? ''} onChange={event => onChange({[key]: event.target.value})}/></label>)}
      <label>{t('Optional recent-record limit')}<input type="number" min="1" value={evaluation.history_record_limit ?? ''} placeholder={t('All in window')} onChange={event => onChange({history_record_limit: event.target.value})}/></label>
    </div>
    <fieldset className="hub-choice-list"><legend>{t('Games')}</legend>
      <label className="hub-choice"><input type="checkbox" checked={all} onChange={event => onChange({game_family_selection_mode: event.target.checked ? 'all_verified' : 'selected_verified'})}/><span>{t('Use every verified game')}</span></label>
      {!all && families.map(family => <label className="hub-choice" key={family.stable_key}><input type="checkbox" disabled={family.adapter_status !== 'verified'} checked={selected.includes(family.stable_key)}
        onChange={() => onChange({selected_game_family_keys: selected.includes(family.stable_key) ? selected.filter(key => key !== family.stable_key) : [...selected, family.stable_key]})}/><span>{family.display_name}</span>{family.adapter_status !== 'verified' && <small>{t(family.adapter_status)}</small>}</label>)}
    </fieldset>
    <button className="hub-secondary-button" disabled={busy}>{t(busy ? 'Saving…' : 'Save draft settings')}</button>
    {notice && <p role="status">{t(notice)}</p>}
  </form>;
}

/** One checkpoint. Published rules are facts to read; a new version replaces them. */
export default function HubCheckpointSettings({evaluation: saved, families, taken, onSaved}) {
  const {t} = useHubLocale();
  const [edits, setEdits] = useState({revision: saved.revision, values: {}});
  const [open, setOpen] = useState(false);
  const evaluation = edits.revision === saved.revision ? {...saved, ...edits.values} : saved;
  const draft = saved.publication_status === 'draft';
  const published = saved.publication_status === 'published' && !saved.is_provisional;
  const panel = `hub-checkpoint-${saved.id}`;
  return <section className="hub-list-card hub-checkpoint-card" aria-labelledby={`${panel}-title`}>
    <header><div><h2 id={`${panel}-title`}>{t(saved.title)}</h2><p>{t(taken === 0 ? 'Nobody has taken it yet' : taken === 1 ? 'Taken by 1 learner' : 'Taken by {0} learners', [taken])}</p></div>
      <span className={published ? 'hub-is-live' : 'hub-needs-help'}>{t(published ? 'Published' : 'Not published')}</span>
      <button type="button" className="hub-secondary-button" aria-expanded={open} aria-controls={panel} aria-label={t(open ? 'Close settings for {0}' : 'Settings for {0}', [t(saved.title)])} onClick={() => setOpen(value => !value)}>{t(open ? 'Close' : 'Settings')}</button></header>
    <div id={panel} hidden={!open}>{open && <>
      {draft ? <DraftSettings evaluation={evaluation} families={families} onSaved={onSaved} onChange={patch => setEdits(current => ({revision: saved.revision, values: {...(current.revision === saved.revision ? current.values : {}), ...patch}}))}/>
        : <><p>{t('{0} minutes. Theory {1}%, practical {2}%.', [saved.duration_minutes, saved.theory_weight, saved.practical_weight])}</p><p>{t('These settings are locked. Publish a new version to change them for future attempts.')}</p></>}
      {evaluation.required_action_codes?.length > 0 && <details><summary>{t('Steps learners must do, in order')}</summary><ol>{evaluation.required_action_codes.map(code => <li key={code}>{t(code)}</li>)}</ol></details>}
      <HubEvaluationPolicyEditor evaluation={evaluation} openLabel={published ? 'Publish a new version' : 'Publish checkpoint'} onPublished={onSaved}/>
    </>}</div>
  </section>;
}
