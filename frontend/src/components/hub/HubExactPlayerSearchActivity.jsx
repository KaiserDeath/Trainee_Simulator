import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useEffect, useRef, useState } from 'react';

const usableTarget = (content = {}) => {
  const target = content.target;
  return content.artifactStatus === 'available'
    && target
    && String(target.identifier || '').trim()
    && String(target.sourceArtifactId || '').trim()
    ? target
    : null;
};

export default function HubExactPlayerSearchActivity({ activity, disabled, onComplete, onProgress }) {
  const {t} = useHubLocale();
  const target = usableTarget(activity.content);
  const inputRef = useRef(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pasteObserved, setPasteObserved] = useState(false);
  const [query, setQuery] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const exactMatch = Boolean(target && query === target.identifier);
  const foundPlayer = searchOpen && pasteObserved && exactMatch;
  const ready = foundPlayer && confirmed;
  const stepsCompleted = target ? Number(searchOpen) + Number(foundPlayer) + Number(ready) : 0;
  useEffect(() => {
    onProgress(stepsCompleted, 4);
  }, [stepsCompleted, onProgress]);

  if (!target) {
    return (
      <div className="hub-policy-block" role="status">
        <strong>{t("Module 3 account artifact required")}</strong>
        <p>{activity.content?.blockedReason || t("The server has not supplied a created-account artifact for this attempt.")}</p>
      </div>
    );
  }

  const observeShortcut = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      setSearchOpen(true);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const finish = () => onComplete({
    sourceArtifactId: target.sourceArtifactId,
    targetGame: target.game || null,
    targetLicense: target.license || null,
    searchProcedure: {
      ctrlFObserved: searchOpen,
      ctrlVObserved: pasteObserved,
      exactQuery: query,
      matchedIdentifier: target.identifier,
      exactMatch,
      confirmed,
    },
  });

  return (
    <div className="hub-search-practice" tabIndex={disabled ? -1 : 0} onKeyDown={observeShortcut}>
      <p className="hub-activity-intro">{t("Focus this exercise and press ")}<kbd>{t("Ctrl")}</kbd>+<kbd>{t("F")}</kbd>{t(". Paste the copied Module 3 identifier with ")}<kbd>{t("Ctrl")}</kbd>+<kbd>{t("V")}</kbd>.</p>
      <dl>
        <div><dt>{t("Module 3 identifier")}</dt><dd>{target.identifier}</dd></div>
        {target.game && <div><dt>{t("Game")}</dt><dd>{target.game}</dd></div>}
        {target.license && <div><dt>{t("License")}</dt><dd>{target.license}</dd></div>}
      </dl>
      {!searchOpen && <p className="hub-inline-notice" role="status">{t("Waiting for the application-controlled Ctrl+F shortcut.")}</p>}
      {searchOpen && (
        <label>{t("Player search")}<input
            ref={inputRef}
            value={query}
            disabled={disabled}
            onChange={(event) => { setQuery(event.target.value); setConfirmed(false); }}
            onPaste={() => setPasteObserved(true)}
          />
        </label>
      )}
      {searchOpen && query && <p role="status">{exactMatch ? t("Exact player identifier found.") : t("No exact match for this identifier.")}</p>}
      {exactMatch && pasteObserved && (
        <label className="hub-acknowledgement">
          <input type="checkbox" checked={confirmed} disabled={disabled} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>{t("I positively confirmed the exact player without changing account or balance data.")}</span>
        </label>
      )}
      <button className="hub-primary-button" type="button" disabled={disabled || !ready} onClick={finish}>{t("Complete exact-player search")}</button>
    </div>
  );
}
