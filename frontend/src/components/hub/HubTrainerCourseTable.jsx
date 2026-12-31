import {useHubLocale} from '../../i18n/HubLocaleContext';
import {assignHref} from './trainerModel';

/** Every course in one list, whichever way it was made. */
export default function HubTrainerCourseTable({operatorCourses, studioCourses, busy, onView, onEdit, onDuplicate}) {
  const {t} = useHubLocale();
  return <section className="hub-list-card"><table className="hub-list-table"><thead><tr><th scope="col">{t('Course')}</th><th scope="col">{t('Status')}</th><th scope="col">{t('Contents')}</th><th scope="col">{t('Actions')}</th></tr></thead>
    <tbody>
      {operatorCourses.map(row => <tr key={row.id}><th scope="row">{t(row.title)}</th><td data-label={t('Status')}><span className="hub-is-live">{t('Live')}</span></td>
        <td data-label={t('Contents')}>{t(row.moduleCount === 1 ? '1 module' : '{0} modules', [row.moduleCount])}</td>
        <td data-label={t('Actions')}><div className="hub-row-actions">
          <button type="button" className="hub-secondary-button" aria-label={t('View lessons in {0}', [t(row.title)])} onClick={() => onView(row)}>{t('View lessons')}</button>
          <a className="hub-secondary-button" href={assignHref({course: row.id})} aria-label={t('Assign {0}', [t(row.title)])}>{t('Assign')}</a>
        </div></td></tr>)}
      {studioCourses.map(row => <tr key={row.id}><th scope="row">{row.title}</th>
        <td data-label={t('Status')}><span className={row.liveNumber ? 'hub-is-live' : undefined}>{row.liveNumber ? t('Live v{0}', [row.liveNumber]) : t(row.draftStatus === 'pending_review' ? 'In review' : 'Draft')}</span>{row.liveNumber && row.draftStatus && <small>{t(row.draftStatus === 'pending_review' ? 'In review' : 'Draft changes')}</small>}</td>
        <td data-label={t('Contents')}>{t(row.moduleCount === 1 ? '1 module' : '{0} modules', [row.moduleCount])}{row.minutes ? ` · ${t('{0} min', [row.minutes])}` : ''}<small>{t('{0} enrolled', [row.enrolled])}</small></td>
        <td data-label={t('Actions')}><div className="hub-row-actions">
          <button type="button" className="hub-secondary-button" disabled={busy} aria-label={t('Edit {0}', [row.title])} onClick={() => onEdit(row)}>{t(row.draftStatus === 'pending_review' ? 'Open review' : 'Edit')}</button>
          {row.liveNumber && <a className="hub-secondary-button" href={assignHref({course: row.id})} aria-label={t('Assign {0}', [row.title])}>{t('Assign')}</a>}
          <button type="button" className="hub-secondary-button" disabled={busy} aria-label={t('Duplicate {0}', [row.title])} onClick={() => onDuplicate(row)}>{t('Duplicate')}</button>
        </div></td></tr>)}
    </tbody></table></section>;
}
