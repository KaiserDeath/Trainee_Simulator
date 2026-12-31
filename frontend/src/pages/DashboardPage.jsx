import { hubMessage } from '../i18n/hubLocale';
import { useHubLocale } from "../i18n/HubLocaleContext";
import { useState, useEffect, useCallback, useMemo } from 'react';
import api, {
  deleteSession as deleteSessionApi,
  getOperationTimeStats,
  getSimulatorSettings,
  updateSimulatorSettings
} from '../api/client';
import AuditLogPanel from '../components/audit/AuditLogPanel';
import CompletedSessionReport from '../components/dashboard/CompletedSessionReport';
import DashboardSidebar from '../components/dashboard/DashboardSidebar';
import TrainerSettings from '../components/dashboard/TrainerSettings';
import GlobalOperationStatistics from '../components/dashboard/GlobalOperationStatistics';
import LiveSessionView from '../components/dashboard/LiveSessionView';
import SessionStatisticsView from '../components/dashboard/SessionStatisticsView';
import TraineesDirectory from '../components/dashboard/TraineesDirectory';
import { RefreshCw } from 'lucide-react';
import { WorkspaceConfirm } from '../components/layout/WorkspaceDialog';
import { settingsDraft } from '../domain/simulatorSettings';
import { sessionGroupKey, sessionPersonName } from '../domain/trainerSessions';
import { learnerHref } from '../components/hub/simulatorRoute';
import '../styles/trainer-console.css';

// Standalone at /trainer for the local prototype. Inside the Training Hub the
// Hub owns navigation: `route` selects the view and `onNavigate` requests one.
export default function DashboardPage({ route = null, onNavigate }) {
  const embedded = Boolean(route);
  const { t, intlLocale } = useHubLocale();
  const [sessions, setSessions] = useState([]);
  const [localRoute, setLocalRoute] = useState({ section: 'trainees', sessionId: null });
  const { section: dashboardSection, sessionId: selectedSessionId } = route || localRoute;
  const selectedSession = sessions.find((session) => session.id === selectedSessionId) || null;
  const openView = (section, sessionId = null) => {
    if (embedded) onNavigate(section, sessionId);
    else setLocalRoute({ section, sessionId });
  };
  const setSelectedSession = (session) => openView('trainees', session?.id || null);
  const [selectedSessionIds, setSelectedSessionIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('live'); // 'live', 'report', 'audit'
  const [traineeSearch, setTraineeSearch] = useState('');
  const [operationTimeStats, setOperationTimeStats] = useState(null);
  const [statsError, setStatsError] = useState('');
  const [statsRefreshing, setStatsRefreshing] = useState(false);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const [viewRefreshKey, setViewRefreshKey] = useState(0);
  const [sessionsRefreshing, setSessionsRefreshing] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  const [savedSettings, setSavedSettings] = useState(null);
  const [draftSettings, setDraftSettings] = useState(null);
  const [settingsError, setSettingsError] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle', 'saving', 'saved', 'error'
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sessionStatus, setSessionStatus] = useState('');
  const [sortOrder, setSortOrder] = useState('recent');
  const [expandedNames, setExpandedNames] = useState(() => new Set());
  const [sessionAction, setSessionAction] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const loadSettings = useCallback(async () => {
    setSettingsError(false);
    try {
      const { data } = await getSimulatorSettings();
      const loaded = { sessionTimeoutMinutes: 30, minOpm: 2, maxOpm: 4, ...data };
      setSavedSettings(loaded);
      setDraftSettings(settingsDraft(loaded));
    } catch (err) {
      setSettingsError(true);
      console.error('Failed to load simulator settings from backend', err);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadSettings);
  }, [loadSettings]);

  const saveSettings = async (values) => {
    setSaveStatus('saving');
    try {
      await updateSimulatorSettings(values);
      setSavedSettings(values);
      setDraftSettings(settingsDraft(values));
      setSaveStatus('saved');
    } catch (err) {
      console.error('Failed to save settings to backend', err);
      setSaveStatus('error');
    }
  };

  const fetchSessions = useCallback(async () => {
    setSessionsRefreshing(true);
    try {
      const response = await api.get('/trainer/sessions');
      const sessionList = response.data || [];
      setSessions(sessionList);
      setSessionsError('');
      setSelectedSessionIds((current) => {
        const validIds = sessionList
          .filter((session) => current.has(session.id))
          .map((session) => session.id);
        return new Set(validIds);
      });
    } catch (err) {
      setSessionsError('Sessions could not be updated. Previously loaded data may be stale.');
      console.error('Failed to fetch sessions', err);
    } finally {
      setLoading(false);
      setSessionsRefreshing(false);
    }
  }, []);

  const filteredSessions = useMemo(() => {
    const search = traineeSearch.trim().toLowerCase();
    return sessions.filter((session) => {
      const traineeName = (session.trainee_name || '').toLowerCase();
      return (!sessionStatus || session.status === sessionStatus) && (
        traineeName.includes(search) ||
        sessionPersonName(session).toLowerCase().includes(search) ||
        session.id.toLowerCase().includes(search)
      );
    });
  }, [sessions, traineeSearch, sessionStatus]);

  const allSelected =
    filteredSessions.length > 0 &&
    filteredSessions.every((session) =>
      selectedSessionIds.has(session.id)
    );

  const effectiveViewMode =
    selectedSession?.status !== 'active' && viewMode === 'live'
      ? 'report'
      : viewMode;

  const relatedSessions = selectedSession
    ? sessions.filter((session) => sessionGroupKey(session) === sessionGroupKey(selectedSession))
      .sort((a, b) => new Date(b.started_at || 0) - new Date(a.started_at || 0))
    : [];

  const activeSessionCount =
    sessions.filter(session =>
      session.status === 'active'
    ).length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedSessionIds(new Set());
    } else {
      setSelectedSessionIds(
        new Set(filteredSessions.map((session) => session.id))
      );
    }
  };

  const toggleSessionSelection = (sessionId) => {
    setSelectedSessionIds((current) => {
      const next = new Set(current);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  };

  const requestSessionAction = action => {
    setActionError('');
    setSessionAction(action);
  };

  const performSessionAction = async () => {
    if (!sessionAction || actionBusy) return;
    setActionBusy(true);
    setActionError('');
    try {
      if (sessionAction.kind === 'stop') {
        await api.post(`/sessions/${sessionAction.session.id}/stop`);
        setSessionAction(null);
        await fetchSessions();
        return;
      }

      const ids = sessionAction.ids;
      const results = await Promise.allSettled(ids.map(deleteSessionApi));
      const failed = ids.filter((_, index) => results[index].status === 'rejected');
      const deleted = ids.filter(id => !failed.includes(id));
      if (selectedSession && deleted.includes(selectedSession.id)) setSelectedSession(null);
      setSelectedSessionIds(current => new Set([...current].filter(id => !deleted.includes(id))));
      if (failed.length) {
        setSessionAction({ ...sessionAction, ids: failed });
        setActionError(failed.length === 1
          ? hubMessage("1 session could not be deleted. Try again.")
          : hubMessage("{0} sessions could not be deleted. Try again.", [failed.length]));
      } else {
        setSessionAction(null);
      }
      await fetchSessions();
    } catch (err) {
      console.error('Failed to update training sessions', err);
      setActionError('The session could not be stopped. Try again.');
    } finally {
      setActionBusy(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(fetchSessions);
  }, [fetchSessions]);

  useEffect(() => {
    if (dashboardSection !== 'statistics') return;
    let mounted = true;

    const fetchOperationStats = async () => {
      if (mounted) setStatsRefreshing(true);
      try {
        const response =
          await getOperationTimeStats();

        if (mounted) {
          setOperationTimeStats(response.data);
          setStatsError('');
        }
      } catch (err) {
        if (mounted) setStatsError('Statistics could not be refreshed.');
        console.error(
          'Failed to fetch operation time stats',
          err
        );
      } finally {
        if (mounted) setStatsRefreshing(false);
      }
    };

    fetchOperationStats();

    return () => {
      mounted = false;
      setStatsRefreshing(false);
    };
  }, [statsRefreshKey, dashboardSection]);

  // The Hub already provides the page's main landmark.
  const Main = embedded ? 'div' : 'main';

  return (
    <div className="trainer-console" data-embedded={embedded || undefined} data-sidebar-open={sidebarOpen}>
      {sessionAction && <WorkspaceConfirm
        title={sessionAction.kind === 'stop' ? t("Stop session?") : sessionAction.ids.length === 1 ? t("Delete 1 session?") : t("Delete {0} sessions?", [sessionAction.ids.length])}
        description={sessionAction.kind === 'stop'
          ? t("This ends the active session for {0}. The completed session will be available for review.", [sessionAction.session.trainee_name])
          : t("The selected sessions will be permanently removed from training history.")}
        confirmLabel={sessionAction.kind === 'stop' ? t("Stop Session") : sessionAction.ids.length === 1 ? t("Delete Session") : t("Delete Sessions")}
        tone={sessionAction.kind === 'stop' ? 'caution' : 'danger'}
        busy={actionBusy} error={t(actionError)} onDismiss={() => setSessionAction(null)} onConfirm={performSessionAction}
      />}
      {!embedded && <><header className="trainer-console-topbar">
        <div><strong>{t("Trainer workspace")}</strong><span>{t("Simulator controls · Sessions · Reports")}</span></div>
        <button type="button" className="trainer-menu-toggle" aria-expanded={sidebarOpen} aria-controls="trainer-sidebar" onClick={() => setSidebarOpen((open) => !open)}>{sidebarOpen ? t("Close controls") : t("Menu & controls")}</button>
        <span className="trainer-console-context">{dashboardSection === 'statistics' ? t("Statistics / All recorded sessions") : dashboardSection === 'settings' ? t("Settings / Simulator") : selectedSession ? t("Sessions / Report") : t("Sessions / Directory")}</span>
      </header>
      <DashboardSidebar dashboardSection={dashboardSection} onNavigate={(section) => { openView(section); setSidebarOpen(false); }} /></>}

      {/* MAIN CONTENT */}
      <Main className="trainer-console-main">
        {!(embedded && dashboardSection === 'settings') && <div className="trainer-snapshot-toolbar">
          <button type="button" disabled={sessionsRefreshing || statsRefreshing} onClick={() => {
            void fetchSessions();
            setStatsRefreshKey((key) => key + 1);
            setViewRefreshKey((key) => key + 1);
          }} className="trainer-secondary-action"><RefreshCw size={16} aria-hidden="true" />{sessionsRefreshing || statsRefreshing ? t("Updating…") : t("Update")}</button>
          <span className="text-sm text-slate-400">{t("Snapshot view. Use Update to load current data.")}</span>
          {sessionsError && <p role="alert">{t(sessionsError)}</p>}
          {selectedSessionId && !selectedSession && !loading && !sessionsError && <p role="alert">{t("That session is no longer available. Showing all sessions.")}</p>}
        </div>}
        
        {dashboardSection === 'statistics' ? (
          <div className="flex-1 overflow-y-auto p-8 relative z-10">
            <GlobalOperationStatistics stats={operationTimeStats} error={t(statsError)} refreshing={statsRefreshing} onRefresh={() => setStatsRefreshKey((key) => key + 1)} sessions={sessions} activeSessionCount={activeSessionCount} onSelectSession={(session) => { setViewMode('report'); setSelectedSession(session); }} onShowSessions={() => setSelectedSession(null)} />
          </div>
        ) : dashboardSection === 'settings' ? (
          <div className="flex-1 overflow-y-auto"><TrainerSettings
            draft={draftSettings} saved={savedSettings} loadError={settingsError} status={saveStatus}
            onChange={(field, value) => { setSaveStatus('idle'); setDraftSettings(current => ({ ...current, [field]: value })); }}
            onDiscard={() => { setSaveStatus('idle'); setDraftSettings(settingsDraft(savedSettings)); }}
            onReload={loadSettings} onSave={saveSettings}
          /></div>
        ) : selectedSession ? (
          <div className="flex-1 overflow-y-auto p-8 relative z-10">
            <div className="mb-5 rounded border border-slate-700 bg-slate-900 p-4">
              <label className="grid gap-2 text-sm text-slate-200">{selectedSession.learner ? t("Session history for this learner") : t("Session history for this entered name")}
                <select className="min-h-11 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100" value={selectedSession.id} onChange={(event) => {
                  const next = relatedSessions.find((session) => session.id === event.target.value);
                  if (next) setSelectedSession(next);
                }}>
                  {relatedSessions.map((session) => <option key={session.id} value={session.id}>{session.started_at ? new Date(session.started_at).toLocaleString(intlLocale) : t("Date not recorded")} · {t(session.status)} · {session.id.slice(0, 8)}</option>)}
                </select>
              </label>
              <p className="mt-2 text-xs text-slate-400">{relatedSessions.length} {selectedSession.learner ? t("sessions, newest first. Linked to a verified Training Hub account.") : t("sessions, newest first. Legacy sessions are grouped by entered name, which is not a verified account identity.")}</p>
            </div>
            <header className="mb-8 flex flex-wrap gap-4 justify-between items-end border-b border-slate-800/50 pb-6">
              <div>
                <button
                  type="button"
                  onClick={() => setSelectedSession(null)}
                  className="mb-4 inline-flex items-center rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:bg-slate-800"
                >
                  {t("All Trainees")}
                </button>
                <h2 className="text-3xl font-bold text-white tracking-tight mb-2">
                  {t("{0}'s Session", [sessionPersonName(selectedSession)])}
                </h2>
                <p className="text-slate-400 font-mono text-sm">
                  {t("ID:")} {selectedSession.id}
                </p>
                {selectedSession.status === 'submitted' && (
                  <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-violet-500/10 px-3 py-1 text-xs text-violet-200 border border-violet-500/20">
                    <span className="h-2.5 w-2.5 rounded-full bg-violet-300" />
                    {t("Submitted for evaluation")}
                  </p>
                )}
                {selectedSession.status === 'completed' && (
                  <p className="mt-2 text-xs text-slate-400">
                    {t("This completed session is available for evaluation submission.")}
                  </p>
                )}
              </div>
              
              <div className="flex flex-wrap gap-3">
                {embedded && selectedSession.learner && <a className="trainer-secondary-action" href={learnerHref(selectedSession.learner.id, 'overview')}>{t("Open learner record")}</a>}
                {selectedSession.status === 'active' && (
                  <button
                    onClick={() => requestSessionAction({ kind: 'stop', session: selectedSession })}
                    className="bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500 hover:text-white transition-all duration-300 px-6 py-2.5 rounded-lg font-semibold shadow-[0_0_20px_rgba(239,68,68,0.1)] hover:shadow-[0_0_20px_rgba(239,68,68,0.4)]"
                  >
                    {t("Stop Session")}
                  </button>
                )}

                <button
                  onClick={() => requestSessionAction({ kind: 'delete', ids: [selectedSession.id] })}
                  className="bg-slate-700 text-slate-100 border border-slate-600 hover:bg-slate-600 transition-all duration-300 px-6 py-2.5 rounded-lg font-semibold shadow-[0_0_20px_rgba(15,23,42,0.35)] hover:shadow-[0_0_20px_rgba(15,23,42,0.55)]"
                >
                  {t("Delete Session")}
                </button>
              </div>
            </header>

            {/* VIEW MODE TABS */}
            <div className="trainer-session-tabs flex flex-wrap gap-3 mb-6 border-b border-slate-800/50 pb-4" role="group" aria-label={t("Session report views")}>
              {selectedSession?.status === 'active' && (
              <button
                aria-pressed={effectiveViewMode === 'live'}
                onClick={() => setViewMode('live')}
                className={`px-4 py-2 rounded-lg font-semibold transition-all ${
                  viewMode === 'live'
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {t("Operations")}
              </button>
            )}
            <button
                aria-pressed={effectiveViewMode === 'report'}
                onClick={() => setViewMode('report')}
                className={`px-4 py-2 rounded-lg font-semibold transition-all ${
                  viewMode === 'report'
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {t("Report")}
              </button>
              <button
                aria-pressed={effectiveViewMode === 'session-statistics'}
                onClick={() => setViewMode('session-statistics')}
                className={`px-4 py-2 rounded-lg font-semibold transition-all ${
                  viewMode === 'session-statistics'
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {t("Session Statistics")}
              </button>
              <button
                aria-pressed={effectiveViewMode === 'audit'}
                onClick={() => setViewMode('audit')}
                className={`px-4 py-2 rounded-lg font-semibold transition-all ${
                  viewMode === 'audit'
                    ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                }`}
              >
                {t("Audit Log")}
              </button>
            </div>

            {selectedSession.status === 'active' && effectiveViewMode === 'live' ? (
              <LiveSessionView key={`${selectedSession.id}:${viewRefreshKey}`} refreshKey={viewRefreshKey} sessionId={selectedSession.id} />
            ) : effectiveViewMode === 'audit' ? (
              <AuditLogPanel key={`${selectedSession.id}:${viewRefreshKey}`} refreshKey={viewRefreshKey} sessionId={selectedSession.id} />
            ) : effectiveViewMode === 'session-statistics' ? (
              <SessionStatisticsView key={`${selectedSession.id}:${viewRefreshKey}`} refreshKey={viewRefreshKey} sessionId={selectedSession.id} />
            ) : (
              <CompletedSessionReport coachingHref={!embedded ? '/hub' : selectedSession.learner ? learnerHref(selectedSession.learner.id, 'coaching') : '#hub-coaching'} key={`${selectedSession.id}:${viewRefreshKey}`} refreshKey={viewRefreshKey} sessionId={selectedSession.id} />
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-8 relative z-10">
            <TraineesDirectory
              linkLearners={embedded}
              allSelected={allSelected}
              deleteSelectedSessions={() => requestSessionAction({ kind: 'delete', ids: [...selectedSessionIds] })}
              filteredSessions={filteredSessions}
              loading={loading}
              selectedSessionIds={selectedSessionIds}
              setSelectedSession={setSelectedSession}
              toggleSelectAll={toggleSelectAll}
              toggleSessionSelection={toggleSessionSelection}
              traineeSearch={traineeSearch}
              setTraineeSearch={setTraineeSearch}
              sessionStatus={sessionStatus}
              setSessionStatus={setSessionStatus}
              sortOrder={sortOrder}
              setSortOrder={setSortOrder}
              expandedNames={expandedNames}
              setExpandedNames={setExpandedNames}
            />
          </div>
        )}
      </Main>
    </div>
  );
}

