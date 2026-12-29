import {useEffect, useState} from 'react';
import {MonitorPlay} from 'lucide-react';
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
  return <section className="hub-home-card hub-simulator-card" aria-labelledby="hub-simulator-practice-title">
    <span className="hub-simulator-card-icon" aria-hidden="true"><MonitorPlay size={26}/></span>
    <div>
      <h2 id="hub-simulator-practice-title">{t('Operator simulator')}</h2>
      <p>{active
        ? t('You have a session in progress. Its timer keeps running while you are in the Training Hub.')
        : t('Handle live operation requests in a simulated back office and game platforms, at a real working pace.')}</p>
      <ul>
        {minutes && !active && <li>{t('{0} minutes per session', [minutes])}</li>}
        <li>{t('Your trainer can review completed sessions')}</li>
        <li>{t('Practice does not change an official evaluation result.')}</li>
      </ul>
      <a className="hub-primary-button" href="/simulator">{active ? t('Resume session') : t('Open free operator simulator')}</a>
    </div>
  </section>;
}
