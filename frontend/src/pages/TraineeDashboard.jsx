import { useHubLocale } from "../i18n/HubLocaleContext";
import { useCallback, useEffect, useRef, useState } from 'react';

import api, { submitSession } from '../api/client';
import MainLayout from '../components/layout/MainLayout';
import Sidebar from '../components/layout/Sidebar';
import Header from '../components/layout/Header';
import OperationsQueue from '../components/operations/OperationsQueue';
import PerformancePanel from '../components/performance/PerformancePanel';
import CustomerPanel from '../components/customers/CustomerPanel';
import GamesLauncher from '../components/games/GamesLauncher';


export default function TraineeDashboard({ session, hubHref, onSessionEnded }) {
  const { t } = useHubLocale();
  const [activeView, setActiveView] = useState('movements');
  const [sessionState, setSessionState] = useState(session);
  const [performance, setPerformance] = useState(null);
  const [performanceUnavailable, setPerformanceUnavailable] = useState(false);
  const performanceRequest = useRef(0);
  const [operationCounts, setOperationCounts] = useState({});

  // ── OPTIMIZED: MEMOIZED SELECTION CLEANUP UPON NAV VIEW NAVIGATION ──
  const handleViewChange = useCallback((newView) => {
    setActiveView(newView);
    try {
      if (window.getSelection) {
        window.getSelection().removeAllRanges();
      }
    } catch (err) {
      console.error('Failed to clear DOM text ranges safely:', err);
    }
  }, []);

  const handleMissingSession = useCallback(() => {
    onSessionEnded();
  }, [onSessionEnded]);

  const fetchSessionState = useCallback(async () => {
    try {
      const response = await api.get(
        `/sessions/${session.id}`
      );
      setSessionState(response.data);
    } catch (err) {
      if (err.response?.status === 404) {
        handleMissingSession();
        return;
      }

      console.error('Failed to refresh session state', err);
    }
  }, [handleMissingSession, session.id]);

  const fetchSessionPerformance = useCallback(async () => {
    const request = ++performanceRequest.current;
    try {
      const response = await api.get(
        `/sessions/${session.id}/performance`
      );
      if (request !== performanceRequest.current) return;
      setPerformance(response.data.performance);
      setPerformanceUnavailable(false);
    } catch (err) {
      if (request !== performanceRequest.current) return;
      setPerformanceUnavailable(true);
      console.error('Failed to load simulator performance', err);
    }
  }, [session.id]);

  useEffect(() => {
    function refresh() {
      void fetchSessionState();
      void fetchSessionPerformance();
    }

    refresh();
    const interval = setInterval(refresh, 5000);
    return () => {
      clearInterval(interval);
      performanceRequest.current += 1;
    };
  }, [fetchSessionState, fetchSessionPerformance]);

  const isSessionClosed =
    sessionState?.status !== 'active';

  const handleSubmitSession = async () => {
    try {
      await submitSession(sessionState.id);
    } catch (err) {
      console.error('Failed to submit session for evaluation', err);
      alert(t('Unable to submit session for evaluation. Please try again.'));
      return;
    }

    onSessionEnded('submitted');
  };

  return (
    <>
      <MainLayout
        sidebar={
          <Sidebar
            activeView={activeView}
            onViewChange={handleViewChange} // Safe, stable reference
            counts={operationCounts}
          />
        }
        header={
          <Header
            session={sessionState}
            traineeName={sessionState?.trainee_name}
            onSessionEnded={onSessionEnded}
            onRefreshSession={fetchSessionState}
          />
        }
      >
        {/* Stays mounted on every view so the sidebar counts keep updating. */}
        <div
          className={
            activeView === 'movements' || activeView === 'requests'
              ? 'grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_200px]'
              : 'hidden'
          }
        >
          <div className="min-w-0">
            <OperationsQueue
              session={sessionState}
              isSessionClosed={isSessionClosed}
              onSessionMissing={handleMissingSession}
              activeTab={activeView === 'requests' ? 'requests' : 'movements'}
              onCountsChange={setOperationCounts}
              onOperationProcessed={fetchSessionPerformance}
            />
          </div>
          {/* Beside the queue when there is room, above it on tablets, below it on phones. */}
          <div className="min-w-0 rounded-[14px] border border-[#e8eaf2] bg-white p-4 md:max-xl:order-first">
            <PerformancePanel
              stats={performance}
              unavailable={performanceUnavailable}
            />
          </div>
        </div>

        {activeView === 'customers' && (
          <CustomerPanel session={sessionState} />
        )}

        {activeView === 'games' && (
          <GamesLauncher session={sessionState} />
        )}

        {activeView === 'reports' && (
          <div className="bg-white rounded-2xl shadow p-5">
            <PerformancePanel
              stats={performance}
              unavailable={performanceUnavailable}
            />
          </div>
        )}
      </MainLayout>

      {isSessionClosed && (
        <SessionCompleteOverlay
          session={sessionState}
          performance={performance}
          performanceUnavailable={performanceUnavailable}
          onSubmit={handleSubmitSession}
          onRetry={onSessionEnded}
          hubHref={hubHref}
        />
      )}
    </>
  );
}

function SessionCompleteOverlay({
  session,
  performance,
  performanceUnavailable,
  onSubmit,
  onRetry,
  hubHref
}) {
  const { t } = useHubLocale();
  const minutes =
    session?.started_at && session?.ended_at
      ? Math.max(
          1,
          Math.round(
            (new Date(session.ended_at).getTime() -
              new Date(session.started_at).getTime()) /
              60000
          )
        )
      : 0;

  const accuracy = performance ? `${performance.accuracy}%` : '—';
  const completed = performance?.completedOperations ?? '—';
  const pending = performance?.pendingOperations ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-slate-950/80 backdrop-blur-sm px-4 py-8">
      <div className="m-auto w-full max-w-3xl overflow-hidden rounded-4xl border border-white/10 bg-white/10 p-5 sm:p-8 shadow-2xl backdrop-blur-3xl text-white ring-1 ring-white/10 transition-transform duration-500">
        <div className="mb-6 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-cyan-500/20 text-cyan-300 text-3xl">
            ✓
          </div>
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-cyan-200/80">
              {t("Session Complete")}
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-white">
              {t("Great work! You finished the module.")}
            </h2>
          </div>
        </div>

        <p className="mb-8 max-w-2xl text-slate-200">
          {t("Your session is now complete. Review the summary below, then submit your results or retry the simulator.")}
        </p>

        <div className="grid gap-2 sm:grid-cols-3 sm:gap-4 mb-8">
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 sm:block sm:rounded-3xl sm:p-5">
            <p className="text-sm text-slate-300">{t("Accuracy")}</p>
            <p className="text-xl sm:mt-3 sm:text-3xl font-semibold text-white">
              {accuracy}
            </p>
          </div>
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 sm:block sm:rounded-3xl sm:p-5">
            <p className="text-sm text-slate-300">{t("Time Logged")}</p>
            <p className="text-xl sm:mt-3 sm:text-3xl font-semibold text-white">
              {minutes} {t("min")}
            </p>
          </div>
          <div className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 sm:block sm:rounded-3xl sm:p-5">
            <p className="text-sm text-slate-300">{t("Resolved")}</p>
            <p className="text-xl sm:mt-3 sm:text-3xl font-semibold text-white">
              {completed}
            </p>
          </div>
        </div>

        {performanceUnavailable && <p role="status" className="mb-4 text-sm text-slate-300">{t("Unable to refresh the score. Retrying…")}</p>}

        <div className="mb-6 rounded-3xl border border-white/10 bg-slate-900/70 p-4 text-slate-300">
          <p className="text-sm">
            {t("Pending operations have been frozen. You may now submit your final results or try the simulation again.")}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {pending > 0 && t("Note: {0} pending items were locked when the session closed.", [pending])}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onSubmit}
              className="w-full rounded-2xl bg-cyan-500 px-6 py-3 text-base font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400 sm:w-auto"
            >
              {t("Submit for evaluation")}
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="w-full rounded-2xl border border-slate-600 bg-slate-900/80 px-6 py-3 text-base font-semibold text-white transition hover:border-slate-400 sm:w-auto"
            >
              {t("Retry Session")}
            </button>
          </div>
          <div className="space-y-2 text-sm text-slate-300">
            <p>{t("Review detailed metrics in the reports tab anytime.")}</p>
            {hubHref && <p><a className="font-semibold text-cyan-200 underline" href={hubHref}>{t("Back to Training Hub")}</a></p>}
          </div>
        </div>
      </div>
    </div>
  );
}
