import {useCallback, useState} from 'react';
import {deactivateHubPostulante, getHubPostulanteAccounts, resetHubPostulantePassword, updateHubPostulante} from '../../api/client';
import {hubMessage, hubServerMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {WorkspaceConfirm} from '../layout/WorkspaceDialog';
import HubPasswordResetDialog from './HubPasswordResetDialog';
import {HubLoadProblem} from './HubTrainerPage';
import {useHubResource} from './useHubResource';

function NameForm({account, onSaved}) {
  const {t} = useHubLocale();
  const [name, setName] = useState({firstName: account.firstName || '', surname: account.surname || ''});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await updateHubPostulante(account.id, {firstName: name.firstName.trim(), surname: name.surname.trim()});
      setNotice(hubMessage('Postulante updated.'));
      onSaved();
    } catch (error) {
      const fallback = hubMessage('The Postulante could not be updated.');
      setNotice(hubServerMessage(error?.response?.data?.error?.message || fallback, fallback));
    } finally {setBusy(false);}
  }
  return <form className="hub-inline-form" onSubmit={save}>
    <label>{t('First name')}<input required maxLength={120} value={name.firstName} onChange={event => setName({...name, firstName: event.target.value})}/></label>
    <label>{t('First surname')}<input required maxLength={120} value={name.surname} onChange={event => setName({...name, surname: event.target.value})}/></label>
    <button className="hub-secondary-button" disabled={busy || !name.firstName.trim() || !name.surname.trim()}>{t('Save learner name')}</button>
    {notice && <p role="status">{t(notice)}</p>}
  </form>;
}

export default function HubLearnerAccount({learner, canResetPassword, onChanged, onDeactivated}) {
  const {t} = useHubLocale();
  const [resetOpen, setResetOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // The learner record has no separate name fields; the staff directory does.
  const load = useCallback(async () => {
    const response = await getHubPostulanteAccounts({search: learner.username || learner.displayName, status: 'active', limit: 100});
    return {...response, data: {account: (response.data.postulantes || []).find(row => row.id === learner.id) || null}};
  }, [learner.id, learner.username, learner.displayName]);
  const directory = useHubResource(learner.id, load);
  const account = directory.data?.account;
  async function deactivate() {
    setBusy(true);
    setError(null);
    try {
      await deactivateHubPostulante(learner.id);
      onDeactivated();
    } catch (requestError) {
      const fallback = hubMessage('The Postulante could not be deactivated.');
      setError(hubServerMessage(requestError?.response?.data?.error?.message || fallback, fallback));
      setBusy(false);
    }
  }
  return <section className="hub-list-card hub-account-card">
    <h2>{t('Account')}</h2>
    <p>{t('Username')}: <strong>{learner.username || t('Username not recorded')}</strong></p>
    <HubLoadProblem resource={directory}>{t('Accounts could not be loaded.')}</HubLoadProblem>
    {account && <NameForm key={account.id} account={account} onSaved={onChanged}/>}
    <div className="hub-account-actions">
      {canResetPassword && learner.username && learner.canResetPassword !== false && <button type="button" className="hub-secondary-button" onClick={() => setResetOpen(true)}>{t('Reset password')}</button>}
      <button type="button" className="hub-secondary-button hub-danger-button" onClick={() => {setError(null); setDeactivating(true);}}>{t('Deactivate account')}</button>
    </div>
    <details className="hub-technical-details"><summary>{t('Technical details')}</summary><p>{t('Account ID')}: {learner.id}</p></details>
    {resetOpen && <HubPasswordResetDialog account={{id: learner.id, username: learner.username, displayName: learner.displayName}} onClose={() => setResetOpen(false)} resetPasswordForAccount={resetHubPostulantePassword}/>}
    {deactivating && <WorkspaceConfirm title={t('Deactivate {0}?', [learner.displayName])} description={t('The learner will lose access to the Training Hub.')}
      dismissLabel={t('Cancel')} confirmLabel={t('Deactivate')} busyLabel={t('Working…')} busy={busy} error={error ? t(error) : undefined}
      onDismiss={() => setDeactivating(false)} onConfirm={deactivate}/>}
  </section>;
}
