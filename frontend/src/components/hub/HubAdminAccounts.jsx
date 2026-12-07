import {HubFormError} from './HubUi';
import {hubFormError} from './hubFormError';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useEffect, useRef, useState } from 'react';
import { KeyRound, Search, UserPlus } from 'lucide-react';
import { WorkspaceDialog } from '../layout/WorkspaceDialog';
import HubPasswordResetDialog from './HubPasswordResetDialog';

import {
  createHubAccount,
  getHubAdminAccounts,
  resetHubAccountPassword,
} from '../../api/client';

export default function HubAdminAccounts({ currentUsername, recoveryAvailable }) {
  const {t} = useHubLocale();
  const [creating,setCreating]=useState(false);
  const creationInput=useRef(null);
  const [search,setSearch]=useState('');
  const [status, setStatus] = useState('');
  const [revision, setRevision] = useState(0);
  const [directory, setDirectory] = useState(null);
  const [appending, setAppending] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [form, setForm] = useState({ firstName: '', surname: '', role: 'TRAINER', preferredLocale: 'en' });
  const [notice, setNotice] = useState('');
  const [formError,setFormError]=useState(null);
  const [busy, setBusy] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);

  const searchTerm = search.trim();
  const filterKey = JSON.stringify([searchTerm, status, revision]);
  const current = directory?.key === filterKey ? directory : null;
  const { accounts = [] } = current ?? directory ?? {};
  const { page, error: directoryError } = current ?? {};

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await getHubAdminAccounts({ search: searchTerm || undefined, status: status || undefined }, controller.signal);
        if (!controller.signal.aborted) setDirectory({ key: filterKey, accounts: data.accounts ?? [], page: data.page });
      } catch {
        if (!controller.signal.aborted) setDirectory({ key: filterKey, error: true });
      }
    }, searchTerm ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filterKey, searchTerm, status]);

  const loadMore = async () => {
    if (appending || !page?.nextCursor) return;
    setAppending(true);
    setPageError(false);
    try {
      const { data } = await getHubAdminAccounts({ search: searchTerm || undefined, status: status || undefined, cursor: page.nextCursor });
      setDirectory(previous => previous?.key === filterKey ? {
        key: filterKey,
        page: data.page,
        accounts: [...new Map([...previous.accounts, ...(data.accounts ?? [])].map(account => [account.id, account])).values()],
      } : previous);
    } catch {
      setPageError(filterKey);
    } finally {
      setAppending(false);
    }
  };

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const submit = async (event) => {
    event.preventDefault();setFormError(null);
    setBusy(true);
    setNotice('');
    try {
      const response = await createHubAccount({
        firstName: form.firstName,
        surname: form.surname,
        roles: [form.role.toLowerCase()],
        preferredLocale: form.preferredLocale,
      });
      const username = response.data.identity.username;
      setNotice(hubMessage("Account created. Username: {0}. Temporary password: {1}. Share it securely; it is shown only now.", [username, response.data.initialPassword]));
      setForm({ firstName: '', surname: '', role: 'TRAINER', preferredLocale: 'en' });
      setCreating(false);
      setRevision(value => value + 1);
    } catch (error) {
      setFormError(hubFormError(error,"The account could not be created."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="hub-admin-accounts hub-account-directory" aria-labelledby="hub-admin-accounts-title">
      <header className="hub-account-directory-header">
        <div>
          <h2 id="hub-admin-accounts-title">{t('User accounts')}</h2>
          <p>{t('Find accounts and manage access to the Training Hub.')}</p>
        </div>
        <button type="button" className="work-button work-button-primary" aria-haspopup="dialog" onClick={()=>{setFormError(null);setCreating(true);}}><UserPlus size={18} aria-hidden="true" />{t('Create staff account')}</button>
      </header>
      {creating && <WorkspaceDialog title={t('Create staff account')} icon={<UserPlus size={22} />} initialFocusRef={creationInput} busy={busy} onDismiss={() => setCreating(false)}>
        <form onSubmit={submit}>
          <HubFormError error={formError} prefix="staff-create" />
          <div className="work-dialog-grid">
            <label className="work-dialog-field">{t('First name')}<input ref={creationInput} id="staff-create-firstName" aria-label={t('First name')} aria-invalid={Boolean(formError?.fields.firstName)} aria-describedby={formError?.fields.firstName?'staff-create-firstName-error':undefined} required maxLength={120} value={form.firstName} onChange={update('firstName')} disabled={busy} />{formError?.fields.firstName&&<span className="hub-field-error" id="staff-create-firstName-error">{t(formError.fields.firstName)}</span>}</label>
            <label className="work-dialog-field">{t('First surname')}<input id="staff-create-surname" aria-label={t('First surname')} aria-invalid={Boolean(formError?.fields.surname)} aria-describedby={formError?.fields.surname?'staff-create-surname-error':undefined} required maxLength={120} value={form.surname} onChange={update('surname')} disabled={busy} />{formError?.fields.surname&&<span className="hub-field-error" id="staff-create-surname-error">{t(formError.fields.surname)}</span>}</label>
            <label className="work-dialog-field">{t('Role')}<input value={t('TRAINER')} readOnly /></label>
            <label className="work-dialog-field">{t('Language')}<select value={form.preferredLocale} onChange={update('preferredLocale')} disabled={busy}><option value="en">{t('English')}</option><option value="es">{t('Español')}</option></select></label>
          </div>
          <footer className="work-dialog-actions">
            <button type="button" className="work-button" onClick={() => setCreating(false)} disabled={busy}>{t('Cancel')}</button>
            <button type="submit" className="work-button work-button-primary" disabled={busy}>{t(busy ? 'Working…' : 'Create account')}</button>
          </footer>
        </form>
      </WorkspaceDialog>}
      {notice && <div className="hub-inline-notice hub-account-created"><span role="status">{t(notice)}</span><button type="button" className="work-button" onClick={() => setNotice('')}>{t('Dismiss')}</button></div>}
      <div className="hub-account-directory-filters">
        <label>{t('Search directory')}<span><Search size={17} aria-hidden="true" /><input type="search" placeholder={t('Name or username')} maxLength={120} value={search} onChange={event=>{setPageError(false);setSearch(event.target.value);}} /></span></label>
        <label>{t('Account status')}<select value={status} onChange={event=>{setPageError(false);setStatus(event.target.value);}}><option value="">{t('All statuses')}</option><option value="active">{t('Active')}</option><option value="deactivated">{t('Deactivated')}</option></select></label>
      </div>
      <div className="hub-account-directory-meta">
        {!current && <p role="status">{t('Loading accounts…')}</p>}
        {directoryError && <><p role="alert">{t('Accounts could not be loaded.')}</p><button type="button" className="work-button" onClick={() => setRevision(value => value + 1)}>{t('Try again')}</button></>}
        {page && <p role="status">{t('Loaded {0} of {1} matching accounts.', [accounts.length, page.total])}</p>}
        {current && !directoryError && accounts.length === 0 && <p>{t('No accounts match your filters.')}</p>}
      </div>
      {accounts.length > 0 && <div className="hub-account-table-wrap hub-mobile-directory" tabIndex={0} role="region" aria-busy={!current || undefined} aria-label={t("Table data")}>
        <table className="hub-trainer-table">
          <thead><tr><th scope="col">{t('User')}</th><th scope="col">{t('Role')}</th><th scope="col">{t('Status')}</th><th scope="col">{t('Actions')}</th></tr></thead>
          <tbody>
            {accounts.map((account) => {
              return <tr key={account.id}>
                <td className="hub-account-person" data-label={t('User')}><strong>{account.displayName}</strong><span>{account.username || t('Not migrated')}</span></td>
                <td data-label={t('Role')}><div className="hub-account-roles">{account.roles.map(role=><span key={role}>{t(role)}</span>)}</div></td>
                <td data-label={t('Status')}><span className="hub-account-state" data-active={account.status === 'active'}>{t(account.status)}</span></td>
                <td data-label={t('Actions')} className="hub-directory-actions">
                  {account.username && account.status === 'active' && account.username.toLowerCase() !== currentUsername?.toLowerCase() && (recoveryAvailable || !account.roles.some(role=>role.toUpperCase()==='POSTULANTE')) ? (
                    <button
                      type="button"
                      className="hub-account-reset-trigger"
                      aria-label={t('Reset password for {0}', [account.username])}
                      disabled={busy || !current}
                      onClick={() => setResetTarget(account)}
                    >
                      <KeyRound size={17} aria-hidden="true" /> {t('Reset password')}
                    </button>
                  ) : <span className="hub-account-reset-restriction">{t(account.username?.toLowerCase() === currentUsername?.toLowerCase() ? 'Change your own password in My account.' : account.status !== 'active' ? 'Account inactive' : account.username ? 'Learner password recovery is pending.' : 'This account does not have a Hub sign-in.')}</span>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
      {page?.nextCursor && <footer className="hub-account-directory-meta">
        {pageError === filterKey && <p role="alert">{t('Accounts could not be loaded.')}</p>}
        <button type="button" className="work-button" disabled={appending} onClick={loadMore}>{t(appending ? 'Loading accounts…' : 'Load more')}</button>
      </footer>}
      {resetTarget && (
        <HubPasswordResetDialog
          account={resetTarget}
          resetPasswordForAccount={resetHubAccountPassword}
          recoveryAvailable={recoveryAvailable}
          onClose={() => setResetTarget(null)}
        />
      )}
    </section>
  );
}
