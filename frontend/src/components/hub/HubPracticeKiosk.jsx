import { useId, useState } from 'react';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { practiceKioskFor } from './hubKioskIdentifiers';

export function HubKioskReference({ id, kiosk, showLabel = true }) {
  const { t } = useHubLocale();
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(kiosk);
      setMessage('Kiosk copied.');
    } catch {
      setMessage('Select and copy the kiosk shown in account details.');
    }
  }

  return (
    <div className="hub-kiosk-reference">
      {showLabel && <span>{t('Kiosk on this request')}</span>}
      <div className="hub-kiosk-copy">
        <strong id={id}>{kiosk}</strong>
        <button className="hub-secondary-button" type="button" onClick={copy}>{t('Copy kiosk')}</button>
      </div>
      <small className="hub-kiosk-status" role="status">{message && t(message)}</small>
    </div>
  );
}

export function HubKioskField({ game, value, onChange, required = false, sourceId }) {
  const { t } = useHubLocale();
  const id = useId();
  const kiosk = practiceKioskFor(game);
  const referenceId = sourceId || `${id}-source`;

  return (
    <div className="hub-practice-kiosk">
      <label htmlFor={id}>{t('Kiosk')}</label>
      <input
        id={id}
        aria-describedby={kiosk ? referenceId : undefined}
        required={required}
        autoCapitalize="off"
        spellCheck={false}
        maxLength={200}
        value={value}
        onChange={onChange}
      />
      {kiosk && !sourceId && <HubKioskReference id={referenceId} kiosk={kiosk}/>}
    </div>
  );
}
