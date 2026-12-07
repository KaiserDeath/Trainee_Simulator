import {createContext, useContext, useSyncExternalStore} from 'react';
export const CoachingSessionContext = createContext(null);
export function useCoachingSession() {
  const runtime = useContext(CoachingSessionContext);
  const draft = useSyncExternalStore(runtime.session.subscribe, runtime.session.getSnapshot);
  return {...runtime, draft};
}
