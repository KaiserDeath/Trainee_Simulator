import { useHubLocale } from '../../i18n/HubLocaleContext';
import { formatProgressPercentage } from './hubLearningModel';

export default function HubProgressBar({ label, percentage, text }) {
  const { locale, t } = useHubLocale();
  const valueText = text ?? formatProgressPercentage(percentage, locale);

  return (
    <div className="hub-progress-block">
      <div className="hub-progress-label">
        <span>{t(label)}</span>
        <span>{valueText}</span>
      </div>
      <div
        className="hub-progress-track"
        role="progressbar"
        aria-label={t(label)}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={percentage}
        aria-valuetext={valueText}
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}
