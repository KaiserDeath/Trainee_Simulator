import { useState } from 'react';
import { getHubRecoveryStatus, recoverHubPassword } from '../../api/client';
import { useHubResource } from './useHubResource';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { hubServerMessage } from '../../i18n/hubLocale';

export default function HubSignInRecovery({ username }) {
  const { t } = useHubLocale();
  const [open,setOpen] = useState(false);
  const availability=useHubResource('recovery-status',getHubRecoveryStatus,open);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);

  async function recover(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      await recoverHubPassword(fields.get('username'), fields.get('code'), fields.get('password'));
      form.reset();
      setComplete(true);
      document.getElementById('hub-sign-in-username')?.focus();
    } catch (failure) {
      setError(failure.response?.data?.error?.message || 'Password recovery is temporarily unavailable.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="hub-sign-in-help" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>{t('Trouble signing in?')}</summary>
    {open&&availability.busy&&!availability.data&&<p role="status">{t('Checking recovery options…')}</p>}
    {open&&!availability.busy&&!availability.data?.available&&<p>{t('Contact your Training Hub administrator for help signing in.')}</p>}
    {open && availability.data?.available && (complete ? <p role="status">{t('Your password has been changed. Sign in with your new password.')}</p> : <>
      <p>{t('Ask your trainer or HR for a recovery code if you need help signing in.')}</p>
      <form className="hub-auth-form" onSubmit={recover}>
        <label htmlFor="hub-recovery-user">{t('Username')}</label>
        <input id="hub-recovery-user" name="username" autoComplete="username" maxLength={64} defaultValue={username} required />
        <label htmlFor="hub-recovery-code">{t('Recovery code')}</label>
        <input id="hub-recovery-code" name="code" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} maxLength={32} required />
        <label htmlFor="hub-recovery-password">{t('New password')}</label>
        <input id="hub-recovery-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
        <button type="submit" className="hub-primary-button" disabled={busy}>{t(busy ? 'Working…' : 'Set new password')}</button>
        {error && <p role="alert">{t(hubServerMessage(error))}</p>}
      </form>
    </>)}
  </details>;
}
