import { useHubLocale } from "../../i18n/HubLocaleContext";
import { BarChart3, Users, Settings2 } from 'lucide-react';

export default function DashboardSidebar({ dashboardSection, onNavigate }) {
  const { t } = useHubLocale();
  return <aside id="trainer-sidebar" className="trainer-navigation" aria-label={t("Trainer navigation and controls")}>
    <div className="trainer-brand"><span>T</span><div><h1>{t("Trez Trainer")}</h1><small>{t("Operator training")}</small></div></div>
    <nav aria-label={t("Trainer sections")}>{[
      ['trainees', 'Sessions & reports', Users],
      ['statistics', 'Statistics', BarChart3],
      ['settings', 'Settings', Settings2],
    ].map(([id, label, Icon]) => <button type="button" key={id} aria-current={dashboardSection === id ? 'page' : undefined} onClick={() => onNavigate(id)}><Icon size={19} aria-hidden="true" /><span>{t(label)}</span></button>)}</nav>
    <div className="trainer-navigation-note">{t("Training workspace")}<small>{t("Session evidence and simulator controls")}</small></div>
  </aside>;
}
