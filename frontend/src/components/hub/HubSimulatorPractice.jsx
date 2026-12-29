import {useEffect, useState} from 'react';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {getSessionById, getSimulatorSettings} from '../../api/client';
import {savedSimulatorSession} from '../../domain/simulatorSession';

export default function HubSimulatorPractice() {
  const {t} = useHubLocale();
  const [minutes, setMinutes] = useState(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    let current = true;
    getSimulatorSettings().then(({data}) => {
      const value = Number(data?.sessionTimeoutMinutes);
      if (current && value > 0) setMinutes(value);
    }, () => { /* The start screen repeats the duration; the card still works without it. */ });
    const saved = savedSimulatorSession();
    // The server rejects a session that belongs to another account on this browser.
    if (saved) getSessionById(saved.id).then(({data}) => {if (current) setActive(data?.status === 'active');}, () => {});
    return () => {current = false;};
  }, []);
  return <section className="hub-continue" aria-labelledby="hub-simulator-practice-title">
    <div>
      <h2 id="hub-simulator-practice-title">{t('Operator simulator')}</h2>
      <p>{active
        ? t('You have a session in progress. Its timer keeps running while you are in the Training Hub.')
        : minutes ? t('Handle live requests for {0} minutes.', [minutes]) : t('Handle live requests at a real working pace.')}</p>
      <p>{t('It never changes your checkpoint results. Your trainer can review finished sessions.')}</p>
    </div>
    <a className="hub-primary-button hub-next-button" href="/simulator">{active ? t('Resume session') : t('Open simulator')}</a>
  </section>;
}
