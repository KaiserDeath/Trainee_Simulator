import { BarChart3, Users, Settings2 } from 'lucide-react';

export default function DashboardSidebar({ dashboardSection, onNavigate }) {
  return <aside id="trainer-sidebar" className="trainer-navigation" aria-label="Trainer navigation and controls">
    <div className="trainer-brand"><span>T</span><div><h1>Trez Trainer</h1><small>Operator training</small></div></div>
    <nav aria-label="Trainer sections">{[
      ['trainees', 'Sessions & reports', Users],
      ['statistics', 'Statistics', BarChart3],
      ['settings', 'Settings', Settings2],
    ].map(([id, label, Icon]) => <button type="button" key={id} aria-current={dashboardSection === id ? 'page' : undefined} onClick={() => onNavigate(id)}><Icon size={19} aria-hidden="true" /><span>{label}</span></button>)}</nav>
    <div className="trainer-navigation-note">Training workspace<small>Session evidence and simulator controls</small></div>
  </aside>;
}
