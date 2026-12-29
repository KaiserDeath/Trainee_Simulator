import {useEffect, useRef, useState} from 'react';
import {reopenHubScoredEvaluation} from '../../api/client';
import {hubMessage, hubServerMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';

const failure = hubMessage('The scored evaluation could not be reopened.');

/** A closed checkpoint and the one action that opens it again, with a recorded reason. */
export default function HubReopenCheckpoint({result, onReopened}) {
  const {t} = useHubLocale();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const input = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {if (open) input.current?.focus();}, [open]);
  async function reopen(event) {
    event.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await reopenHubScoredEvaluation(result.evaluation.id, result.learnerId, reason.trim());
      onReopened(result);
    } catch (requestError) {
      setError(hubServerMessage(requestError?.response?.data?.error?.message || failure, failure));
      setBusy(false);
    }
  }
  return <section className="hub-reopen">
    <h2>{t('No attempts left on {0}', [t(result.evaluation.title)])}</h2>
    <p>{result.best !== null && <>{t('Best score {0}%.', [result.best])} </>}{t('A pass needs 100%. Earlier results stay on record if you reopen it.')}</p>
    {error && <p role="alert">{t(error)}</p>}
    {open ? <form onSubmit={reopen}>
      <label>{t('Reason')}<input ref={input} required maxLength={500} value={reason} disabled={busy} onChange={event => setReason(event.target.value)}/></label>
      <button type="submit" className="hub-primary-button" disabled={busy || !reason.trim()}>{t(busy ? 'Working…' : 'Give 3 new attempts')}</button>
      <button type="button" className="hub-secondary-button" disabled={busy} onClick={() => {setOpen(false); setError(null); requestAnimationFrame(() => trigger.current?.focus());}}>{t('Cancel')}</button>
    </form> : <button type="button" ref={trigger} className="hub-primary-button" onClick={() => setOpen(true)}>{t('Give 3 new attempts')}</button>}
  </section>;
}
