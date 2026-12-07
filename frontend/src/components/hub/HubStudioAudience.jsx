import { useCallback, useEffect, useState } from 'react';
import { getHubStudioAudience, previewHubStudioAudience } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { useHubResource } from './useHubResource';


export default function HubStudioAudience({ value, onChange, assignOnly = false, disabled = false }) {
  const { t } = useHubLocale();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  const selection = [...value.learnerIds,...value.cohortIds].join(',');
  const load = useCallback(() => getHubStudioAudience(query,selection), [query,selection]);
  const options = useHubResource(query+selection, load);
  const loadPreview = useCallback(()=>previewHubStudioAudience(value),[value]);
  const preview = useHubResource(JSON.stringify(value),loadPreview,value.mode==='selected'&&Boolean(selection));

  function toggle(key, id) {
    onChange({ ...value, [key]: value[key].includes(id) ? value[key].filter(item => item !== id) : [...value[key], id] });
  }
  return <fieldset disabled={disabled} className="hub-studio-audience">
    {!assignOnly && <label>{t('Who gets this course?')}<select value={value.mode} onChange={event => onChange({ ...value, mode: event.target.value })}>
      <option value="selected">{t('Select people or groups')}</option>
      <option value="newHires">{t('Required for future new hires')}</option>
      <option value="optional">{t('Make available as optional')}</option>
    </select></label>}
    {!assignOnly && value.mode === 'newHires' && <p>{t('Eligible new hires receive this course when their accounts are activated.')}</p>}
    {!assignOnly && value.mode === 'optional' && <label className="hub-studio-checkbox"><input type="checkbox" checked={value.allLearners} onChange={event => onChange({ ...value, allLearners: event.target.checked })}/>{t('All signed-in learners')}</label>}
    {value.mode === 'selected' && <label>{t('Due date (optional)')}<input type="date" value={value.dueOn||''} onChange={event=>onChange({...value,dueOn:event.target.value||null})}/></label>}
    {value.mode !== 'newHires' && !(value.mode === 'optional' && value.allLearners) && <>
      <label>{t('Find people or groups')}<input type="search" value={search} onChange={event => setSearch(event.target.value)}/></label>
      <p role="status">{t('{0} people and {1} groups selected', [value.learnerIds.length, value.cohortIds.length])}{Number.isInteger(preview.data?.count)&&<><br/>{t('{0} eligible learners',[preview.data.count])}</>}</p>
      {options.error && <p role="alert">{t('Audience options could not be loaded.')} <button type="button" onClick={options.refresh}>{t('Retry')}</button></p>}
      <div className="hub-studio-recipient-list">
        {[[options.data?.people, 'learnerIds', 'People'], [options.data?.cohorts, 'cohortIds', 'Groups']].map(([items, key, label]) => <div key={key}>
          <h4>{t(label)}</h4>
          {(items || []).map(item => <button type="button" key={item.id} className="hub-secondary-button" aria-pressed={value[key].includes(item.id)} onClick={() => toggle(key, item.id)}>{item.label}</button>)}
        </div>)}
      </div>
      {!assignOnly && value.cohortIds.length > 0 && <label className="hub-studio-checkbox"><input type="checkbox" checked={value.futureMembers} onChange={event => onChange({ ...value, futureMembers: event.target.checked })}/>{t('Include future group members')}</label>}
    </>}
  </fieldset>;
}
