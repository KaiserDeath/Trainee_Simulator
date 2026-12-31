import {useHubLocale} from '../../i18n/HubLocaleContext';

export default function HubMoreLearners({learners}) {
  const {t} = useHubLocale();
  if (!learners.hasMore) return null;
  return <div className="hub-more-learners">
    <p role="status">{t('Showing {0} of {1} learners.', [learners.rows.length, learners.total])}</p>
    <button type="button" className="hub-secondary-button" disabled={learners.moreState === 'busy'} onClick={learners.loadMore}>{t('Load more')}</button>
    {learners.moreState === 'error' && <p role="alert">{t('More learners could not be loaded. Try again.')}</p>}
  </div>;
}
