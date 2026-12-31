import { useState } from 'react';
import { getHubStudioAssignments } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { useHubResource } from './useHubResource';

const statusLabel = row => row.status==='assigned'?'Not started':row.status==='in_progress'?'In progress':row.status==='overdue'?'Overdue':'Completed';

export default function HubStudioAssignments({ header }) {
  const { t, formatDate } = useHubLocale();
  const items = useHubResource('hub-studio-assignments', getHubStudioAssignments);
  const [additional, setAdditional] = useState(null);
  const [moreError,setMoreError] = useState(false);
  const [moreBusy,setMoreBusy] = useState(false);
  const [query,setQuery] = useState('');
  const base = items.data?.assignments || [];
  const results = base.concat(additional?.rows || []).filter(row => (row.courseTitle+' '+row.learnerName).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const cursor = additional ? additional.cursor : items.data?.nextCursor;
  async function loadMore() {
    setMoreBusy(true);
    setMoreError(false);
    try {
      const { data } = await getHubStudioAssignments(cursor);
      setAdditional({ rows: [...(additional?.rows || []), ...data.assignments], cursor: data.nextCursor });
    } catch {
      setMoreError(true);
    } finally {
      setMoreBusy(false);
    }
  }
  return <section className={header ? 'hub-studio hub-trainer-page' : 'hub-studio'}>
    {header || <h1>{t('Assignments')}</h1>}
    {items.busy&&<p role="status">{t('Loading assignments…')}</p>}
    {items.error&&<p role="alert">{t('Assignments could not be loaded.')} <button type="button" onClick={items.refresh}>{t('Retry')}</button></p>}
    {items.data&&<>
      <label className={header?'hub-choice-search':undefined}>{t('Search assignments')}<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      {items.data.excluded?.length>0&&<div className="hub-inline-notice"><p>{t('Some assignments need an updated audience. Open the course and select eligible recipients again.')}</p><ul>{[...new Set(items.data.excluded.map(item=>item.courseTitle))].map(title=><li key={title}>{title}</li>)}</ul></div>}
      {results.length>0?header?<section className="hub-list-card"><table className="hub-list-table"><thead><tr><th scope="col">{t('Learner')}</th><th scope="col">{t('Course')}</th><th scope="col">{t('Status')}</th><th scope="col">{t('Due date')}</th></tr></thead><tbody>
        {results.map(row=><tr key={row.id}><th scope="row">{row.learnerName}</th><td data-label={t('Course')}>{row.courseTitle}</td><td data-label={t('Status')}><span className={row.status==='overdue'?'hub-needs-help':undefined}>{t(statusLabel(row))}</span></td>
          <td data-label={t('Due date')}>{row.dueOn?formatDate(`${row.dueOn}T00:00:00Z`,{dateStyle:'medium',timeZone:'UTC'}):'—'}</td></tr>)}
      </tbody></table></section>:<div className="hub-studio-table"><table><thead><tr><th scope="col">{t('Course')}</th><th scope="col">{t('Learner')}</th><th scope="col">{t('Status')}</th></tr></thead><tbody>
        {results.map(row=><tr key={row.id}><td>{row.courseTitle} {t("· v")}{row.version}</td><td>{row.learnerName}</td><td>{t(statusLabel(row))}</td></tr>)}
      </tbody></table></div>:<p>{t('No course assignments found.')}</p>}
      {moreError&&<p role="alert">{t('Assignments could not be loaded.')}</p>}
      {cursor&&<button type="button" className="hub-secondary-button" disabled={moreBusy} onClick={loadMore}>{t('Load more')}</button>}
    </>}
  </section>;
}
