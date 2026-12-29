import {useCallback, useEffect, useState} from 'react';
import {getHubTrainerLearners} from '../../api/client';
import {useHubResource} from './useHubResource';

/** One directory page at a time; the caller says when more people are not shown. */
export function useTrainerLearners(active, search = '') {
  const load = useCallback(() => getHubTrainerLearners({search, limit: 100}), [search]);
  const resource = useHubResource('trainer-learners', load, active);
  const [more, setMore] = useState({base: null, rows: [], cursor: null});
  const [moreState, setMoreState] = useState('idle');
  const extra = more.base === resource.data ? more : {rows: [], cursor: resource.data?.page?.nextCursor};
  const rows = [...new Map([...(resource.data?.postulantes || []), ...extra.rows].map(row => [row.id, row])).values()];
  async function loadMore() {
    const base = resource.data;
    setMoreState('busy');
    try {
      const {data} = await getHubTrainerLearners({search, limit: 100, cursor: extra.cursor});
      setMore({base, rows: [...extra.rows, ...(data.postulantes || [])], cursor: data.page?.nextCursor});
      setMoreState('idle');
    } catch {setMoreState('error');}
  }
  return {...resource, rows, total: resource.data?.page?.total ?? rows.length, hasMore: Boolean(extra.cursor), loadMore, moreState};
}

export function useDebounced(value, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}
