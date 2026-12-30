import { useHubLocale } from "../../i18n/HubLocaleContext";
import { useState } from 'react';

const OPERATION_VIEWS = ['movements', 'requests'];

const icons = {
  operations: (
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" />
  ),
  customers: (
    <path d="M9 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a6 6 0 0 0-4-5.6" />
  ),
  games: (
    <path d="M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.2 2.1L9 15h6l1.8 2.1A3 3 0 0 0 22 15l-.7-6.4a4 4 0 0 0-4-3.6" />
  ),
  reports: (
    <path d="M3 3v18h18M8 17v-5M13 17V8M18 17v-9" />
  ),
  chevron: <path d="M6 9l6 6 6-6" />
};

function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  );
}

function Badge({ count }) {
  if (!count) return null;

  return (
    <span className="ml-auto rounded-full bg-[#3a4272] px-2 py-0.5 text-[11px] text-[#cfd6ff]">
      {count}
    </span>
  );
}

export default function Sidebar({
  activeView,
  onViewChange,
  counts = {}
}) {
  const { t } = useHubLocale();
  const [operationsOpen, setOperationsOpen] = useState(true);

  const itemClass = view =>
    `flex items-center gap-2 rounded-[10px] px-2.5 text-left text-[14px] transition select-none max-lg:min-h-11 max-lg:border lg:w-full lg:gap-3 lg:px-3 lg:py-3 lg:text-[15px] ${
      activeView === view
        ? 'max-lg:border-white max-lg:bg-[#264a5e] max-lg:text-white lg:font-semibold lg:bg-gradient-to-r lg:from-[#4b8dff] lg:to-[#13e0f5] lg:text-[#0b1226]'
        : 'text-[#c9cee0] hover:bg-[#252b45] max-lg:border-transparent'
    }`;

  const subItemClass = view =>
    `flex items-center gap-2 rounded-[10px] px-2.5 text-left text-[14px] transition select-none max-lg:min-h-11 border lg:w-full lg:px-2.5 lg:py-2 lg:text-[13.5px] ${
      activeView === view
        ? 'border-white bg-[#264a5e] text-white lg:font-semibold'
        : 'border-transparent text-[#b5bbd3] hover:bg-[#252b45]'
    }`;

  return (
    <nav className="flex flex-wrap gap-1.5 px-3 py-2 sm:px-5 lg:block lg:space-y-1.5 lg:px-[18px] lg:pt-0 lg:pb-5">
      <button
        type="button"
        onClick={() => setOperationsOpen(open => !open)}
        aria-expanded={operationsOpen}
        className={`hidden w-full items-center gap-3 rounded-[10px] px-3 py-3 text-left text-[15px] transition select-none hover:bg-[#252b45] lg:flex ${
          OPERATION_VIEWS.includes(activeView) ? 'text-white' : 'text-[#c9cee0]'
        }`}
      >
        <Icon name="operations" />
        {t("Operations")}
        <span className={`ml-auto transition-transform ${operationsOpen ? 'rotate-180' : ''}`}>
          <Icon name="chevron" className="h-3.5 w-3.5" />
        </span>
      </button>

      {/* Small screens have no Operations toggle, so its two views always show there. */}
      <div className={`max-lg:contents lg:mb-1.5 lg:ml-[22px] lg:space-y-1 lg:border-l lg:border-[#39405f] lg:pl-3.5 ${operationsOpen ? '' : 'lg:hidden'}`}>
          <button
            type="button"
            onClick={() => onViewChange('movements')}
            className={subItemClass('movements')}
          >
            {activeView === 'movements' && (
              <span className="hidden h-1.5 w-1.5 rounded-full bg-[#13e0f5] lg:block" />
            )}
            {t("New Movements")}
            <Badge count={counts.movements} />
          </button>
          <button
            type="button"
            onClick={() => onViewChange('requests')}
            className={subItemClass('requests')}
          >
            {activeView === 'requests' && (
              <span className="hidden h-1.5 w-1.5 rounded-full bg-[#13e0f5] lg:block" />
            )}
            {t("Games Requests")}
            <Badge count={counts.requests} />
          </button>
      </div>

      <button
        type="button"
        onClick={() => onViewChange('customers')}
        className={itemClass('customers')}
      >
        <Icon name="customers" className="hidden h-5 w-5 lg:block" />
        {t("Customers")}
      </button>

      <button
        type="button"
        onClick={() => onViewChange('games')}
        className={itemClass('games')}
      >
        <Icon name="games" className="hidden h-5 w-5 lg:block" />
        {t("Games")}
      </button>

      <button
        type="button"
        onClick={() => onViewChange('reports')}
        className={itemClass('reports')}
      >
        <Icon name="reports" className="hidden h-5 w-5 lg:block" />
        {t("Reports")}
      </button>
    </nav>
  );
}
