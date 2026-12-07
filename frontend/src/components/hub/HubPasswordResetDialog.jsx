import { useEffect, useRef, useState } from 'react';
import { Check, KeyRound } from 'lucide-react';
import { hubMessage, hubServerMessage } from '../../i18n/hubLocale';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { WorkspaceDialog } from '../layout/WorkspaceDialog';

export default function HubPasswordResetDialog({ account, onClose, resetPasswordForAccount, recoveryAvailable = true }) {
  const { t } = useHubLocale();
  const cancelButton = useRef(null);
  const confirmButton = useRef(null);
  const resultHeading = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(null);
  const [error, setError] = useState(null);
  const [copyNotice, setCopyNotice] = useState('');
  const isTemporaryPassword=Boolean(recovery?.initialPassword);
  const secret=recovery?.recoveryCode||recovery?.initialPassword;

  useEffect(() => {
    if (recovery) resultHeading.current?.focus();
    else if (error) confirmButton.current?.focus();
  }, [recovery, error]);

  const dismiss = () => {
    if (pending.current) return;
    onClose();
  };

  const resetPassword = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const { data } = await resetPasswordForAccount(account.id);
      const credential=data?.recoveryCode||data?.initialPassword;
      if (typeof credential !== 'string' || !credential) {
        setError(hubMessage('The recovery code was not received.'));
        return;
      }
      setRecovery(data);
    } catch (requestError) {
      const message = requestError?.response?.data?.error?.message;
      setError(message ? hubServerMessage(message, hubMessage('The password could not be reset.')) : hubMessage('The password reset could not be confirmed.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopyNotice(isTemporaryPassword?'Temporary password copied.':'Recovery code copied.');
    } catch {
      setCopyNotice(isTemporaryPassword?'Select and copy the temporary password above.':'Select and copy the recovery code above.');
    }
  };

  return (
    <WorkspaceDialog
      title={t(recovery?(isTemporaryPassword?'Temporary password ready':'Recovery code ready'):'Reset password')}
      icon={recovery ? <Check size={22} /> : <KeyRound size={22} />}
      tone={recovery ? 'success' : 'caution'}
      initialFocusRef={cancelButton}
      titleRef={resultHeading}
      busy={busy}
      onDismiss={dismiss}
      description={<>
        <p className="hub-account-reset-target"><strong>{account.displayName}</strong> <span>@{account.username}</span></p>
        <p>{t(recovery
          ? (isTemporaryPassword?'Share this temporary password securely. It is shown only in this dialog.':'Share this code securely. The user enters it under Trouble signing in? to set a new password.')
          : (recoveryAvailable?'This ends the user’s active sessions. They can sign in after setting a new password with the recovery code.':'The user must change this temporary password the next time they sign in.'))}</p>
      </>}
    >
      {recovery ? (
        <>
          <code className="hub-account-reset-secret">{secret}</code>
          {!isTemporaryPassword&&<p>{t('The code expires in 30 minutes and is shown only here.')}</p>}
          {copyNotice && <p className="hub-account-reset-feedback" role="status">{t(copyNotice)}</p>}
          <footer className="work-dialog-actions">
            <button type="button" className="work-button" onClick={dismiss}>{t('Close')}</button>
            <button type="button" className="work-button work-button-primary" onClick={copyCode}>{t(isTemporaryPassword?'Copy temporary password':'Copy recovery code')}</button>
          </footer>
        </>
      ) : (
        <>
          {error && <p className="work-dialog-error" role="alert">{t(error)}</p>}
          <footer className="work-dialog-actions">
            <button ref={cancelButton} type="button" className="work-button" disabled={busy} onClick={dismiss}>{t('Cancel')}</button>
            <button ref={confirmButton} type="button" className="work-button work-button-primary" disabled={busy} onClick={resetPassword}>
              {t(busy?'Working…':recoveryAvailable?'Create recovery code':'Create temporary password')}
            </button>
          </footer>
        </>
      )}
    </WorkspaceDialog>
  );
}
