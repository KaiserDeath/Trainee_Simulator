import {useHubLocale} from '../../i18n/HubLocaleContext';
import {checkpointsTruncated} from './trainerModel';

/** Sections of one trainer page. They are links, so Back and shared addresses keep working. */
export function HubTabs({tabs, current, label, hrefFor = id => `#hub-${id}`}) {
  const {t} = useHubLocale();
  return <nav className="hub-tabs" aria-label={label}>{tabs.map(([id, text]) =>
    <a key={id} href={hrefFor(id)} aria-current={current === id ? 'page' : undefined}>{t(text)}</a>)}</nav>;
}
export function HubTrainerHeader({title, children, actions}) {
  return <header className="hub-trainer-header"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{actions && <div className="hub-trainer-actions">{actions}</div>}</header>;
}
/** When the records were read, and one control to read them again. */
export function HubUpdated({resources, onRefresh}) {
  const {t, formatDate} = useHubLocale();
  const busy = resources.some(resource => resource.busy);
  const updated = resources.map(resource => resource.retrievedAt).filter(Boolean).sort()[0];
  return <p className="hub-updated">
    <button type="button" className="hub-secondary-button" disabled={busy} onClick={onRefresh || (() => resources.forEach(resource => void resource.refresh()))}>{busy ? t('Updating…') : t('Update')}</button>
    {updated && <span>{t('Last updated {0}', [formatDate(updated, {timeStyle: 'short'})])}</span>}
  </p>;
}
export function HubCheckpointLimit({policies}) {
  const {t} = useHubLocale();
  return checkpointsTruncated(policies) && <p role="status">{t('Only the 500 most recent checkpoint records are included.')}</p>;
}
export function HubLoadProblem({resource, children}) {
  const {t} = useHubLocale();
  if (!resource.error) return null;
  return <p className="hub-load-problem" role="alert">{children}{resource.data && <> {t('You are seeing the last loaded information.')}</>} <button type="button" disabled={resource.busy} onClick={resource.refresh}>{t('Retry')}</button></p>;
}
