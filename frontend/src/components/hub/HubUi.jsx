import {useEffect,useRef} from 'react';
import {useHubLocale} from '../../i18n/HubLocaleContext';

export function HubPageHeader({title,children,actions}) {
  return <header className="hub-page-header"><div><h1>{title}</h1>{children}</div>{actions&&<div className="hub-page-actions">{actions}</div>}</header>;
}
export function HubButton({variant='secondary',className='',type='button',...props}) {
  return <button type={type} className={`hub-${variant}-button ${className}`} {...props}/>;
}
export function HubEmptyState({title,children,href,action}) {
  return <section className="hub-empty-panel"><h3>{title}</h3>{children&&<p>{children}</p>}{href&&<a className="hub-secondary-button" href={href}>{action}</a>}</section>;
}
export function HubSnapshot({resource}) {
  const {t,locale}=useHubLocale();
  const formatDate=value=>new Date(value).toLocaleString(locale==='es'?'es-PE':'en-US');
  return <div className="hub-snapshot" aria-live="polite">
    {resource.busy&&<p>{t(resource.data?'Updating snapshot…':'Loading…')}</p>}
    {resource.error&&<p className="hub-error-notice">{t(resource.data?'The snapshot could not be updated. Previously loaded records remain visible; retry Update.':'This section is unavailable. Use Update to retry.')}</p>}
    {resource.retrievedAt&&<p>{t('Snapshot retrieved at {0}',[formatDate(resource.retrievedAt)])}</p>}
  </div>;
}
export function HubFormError({error,prefix}) {
  const {t}=useHubLocale();const summary=useRef(null);
  useEffect(()=>{if(error)summary.current?.focus();},[error]);
  if(!error)return null;
  return <div className="hub-error-summary" role="alert" tabIndex={-1} ref={summary}>
    <h3>{t('Check the form')}</h3><p>{t(error.message)}</p>
    {Object.keys(error.fields).length>0&&<ul>{Object.entries(error.fields).map(([field,message])=><li key={field}><a href={`#${prefix}-${field}`} onClick={event=>{event.preventDefault();document.getElementById(`${prefix}-${field}`)?.focus();}}>{t(message)}</a></li>)}</ul>}
  </div>;
}
