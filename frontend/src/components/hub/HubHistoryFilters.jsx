import {useState} from 'react';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {HubButton} from './HubUi';

export default function HubHistoryFilters({dates,busy,onApply}) {
  const {t}=useHubLocale();const [draft,setDraft]=useState(dates);
  return <form className="hub-directory-toolbar" onSubmit={event=>{event.preventDefault();onApply(draft);}}>
    <label>{t('From')}<input name="from" type="date" value={draft.from} onChange={event=>setDraft({...draft,from:event.target.value})}/></label>
    <label>{t('To')}<input name="to" type="date" min={draft.from||undefined} value={draft.to} onChange={event=>setDraft({...draft,to:event.target.value})}/></label>
    <HubButton type="submit" disabled={busy}>{t('Apply filters')}</HubButton>
  </form>;
}
