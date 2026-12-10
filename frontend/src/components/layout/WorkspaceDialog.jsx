import { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import '../../styles/workspace.css';
import { useHubLocale } from '../../i18n/HubLocaleContext';

export function WorkspaceDialog({
  title, description, icon, tone = 'neutral', busy = false,
  initialFocusRef, titleRef, onDismiss, children, lang,
}) {
  const dialog = useRef(null);
  const id = useId();

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    (initialFocusRef?.current || element.querySelector('[data-dialog-initial-focus]'))?.focus();
    return () => {
      element.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [initialFocusRef]);

  return (
    <dialog
      ref={dialog}
      className="work-dialog"
      data-tone={tone}
      lang={lang}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      aria-busy={busy || undefined}
      onCancel={event => {
        event.preventDefault();
        if (!busy) onDismiss?.();
      }}
    >
      <div className="work-dialog-inner">
        <header className="work-dialog-header">
          {icon && <div className="work-dialog-icon" aria-hidden="true">{icon}</div>}
          <h2 id={`${id}-title`} ref={titleRef} tabIndex={-1}>{title}</h2>
        </header>
        {description && <div className="work-dialog-description" id={`${id}-description`}>{description}</div>}
        {children}
      </div>
    </dialog>
  );
}

export function WorkspaceConfirm({
  title, description, dismissLabel, confirmLabel, busyLabel,
  busy, onDismiss, onConfirm, error, lang, tone = 'caution', icon = <AlertTriangle size={21} />,
}) {
  const { t } = useHubLocale();
  return (
    <WorkspaceDialog title={title} description={description} icon={icon} tone={tone} busy={busy} onDismiss={onDismiss} lang={lang}>
      {error && <p className="work-dialog-error" role="alert">{error}</p>}
      <footer className="work-dialog-actions">
        <button type="button" className="work-button" data-dialog-initial-focus disabled={busy} onClick={onDismiss}>{dismissLabel ?? t("Cancel")}</button>
        {onConfirm && (
          <button type="button" className="work-button work-button-primary" disabled={busy} onClick={onConfirm}>
            {busy ? (busyLabel ?? t("Working…")) : confirmLabel}
          </button>
        )}
      </footer>
    </WorkspaceDialog>
  );
}
