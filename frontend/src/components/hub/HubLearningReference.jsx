import { useId, useMemo, useState } from 'react';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import { findReferenceEntries } from './learningReferenceEntries';

const pageSize = 5;

export default function HubLearningReference({ entries, moduleId, activeId }) {
  const { t } = useHubLocale();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const results = useMemo(() => open ? findReferenceEntries(entries, query, moduleId) : [], [entries, query, moduleId, open]);
  if (!entries.length) return null;

  return (
    <details className="hub-player-outline hub-learning-reference" data-learning-reference onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{t('Course reference')}</summary>
      {open && <div className="hub-reference-content">
        <label htmlFor={inputId}>{t('Search lessons and key points')}</label>
        <input id={inputId} type="search" value={query} onChange={event => {
          setQuery(event.target.value);
          setLimit(pageSize);
        }}/>
        <p className="hub-meta-label" role="status">
          {results.length ? t('Showing {0} of {1} references', [Math.min(limit, results.length), results.length]) : t('No matching references. Try a different search.')}
        </p>
        {results.length > 0 && <ul className="hub-reference-results">
          {results.slice(0, limit).map(item => <li key={item.href}>
            <p className="hub-meta-label">{item.moduleTitle}</p>
            <a href={item.href} aria-current={item.id === activeId ? 'step' : undefined}>{item.title}</a>
            {item.excerpt && <p>{item.excerpt}</p>}
          </li>)}
        </ul>}
        {results.length > limit && <button type="button" className="hub-secondary-button" onClick={() => setLimit(limit + pageSize)}>{t('Show more references')}</button>}
      </div>}
    </details>
  );
}
