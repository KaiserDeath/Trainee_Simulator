import {useHubLocale} from '../../i18n/HubLocaleContext';
export default function HubDirectorySearch({search,onSearch,status,onStatus,busy,onSubmit,page,count,onMore,retrievedAt,pending}) {
  const {t,locale}=useHubLocale();
  return <><form className="hub-directory-toolbar" onSubmit={event=>{event.preventDefault();onSubmit();}}>
    <label>{t('Search Postulantes')}<input type="search" placeholder={t('Name or username')} value={search} onChange={event=>onSearch(event.target.value)}/></label>
    {onStatus&&<label>{t('Account status')}<select value={status} onChange={event=>onStatus(event.target.value)}><option value="active">{t('Active')}</option><option value="">{t('All statuses')}</option><option value="deactivated">{t('Deactivated')}</option></select></label>}
    <button disabled={busy}>{t('Search directory')}</button>
  </form>{pending&&<p role="status">{t('Search changes are not applied yet.')}</p>}
  {page&&<p className="hub-directory-count" role="status">{t('Loaded {0} of {1} matching accounts.',[count,page.total])}{retrievedAt&&<> · {t('Snapshot retrieved at {0}',[new Date(retrievedAt).toLocaleString(locale==='es'?'es-PE':'en-US')])}</>}</p>}
  {page?.nextCursor&&<button type="button" disabled={busy} onClick={onMore}>{t('Load more')}</button>}</>;
}
