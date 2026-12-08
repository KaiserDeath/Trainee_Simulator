import { useHubLocale } from '../../i18n/HubLocaleContext';

export default function HubLearningReceipt({ message }) {
  const { t } = useHubLocale();
  return <p className="hub-player-milestone" role="status"><strong>{t(message)}</strong></p>;
}
