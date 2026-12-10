import { useHubLocale } from '../i18n/HubLocaleContext';
import { useState, useEffect, useCallback, useMemo } from 'react';
import api, {
  deleteSession as deleteSessionApi,
  getOperationTimeStats,
  getSimulatorSettings,
  updateSimulatorSettings
} from '../api/client';
import AuditLogPanel from '../components/audit/AuditLogPanel';
import CompletedSessionReport from '../components/dashboard/CompletedSessionReport';
import DashboardSidebar, { TrainerSettings } from '../components/dashboard/DashboardSidebar';
import GlobalOperationStatistics from '../components/dashboard/GlobalOperationStatistics';
import LiveSessionView from '../components/dashboard/LiveSessionView';
import SessionStatisticsView from '../components/dashboard/SessionStatisticsView';
import TraineesDirectory from '../components/dashboard/TraineesDirectory';
import '../styles/trainer-console.css';

export default function DashboardPage() {
  const { t, intlLocale } = useHubLocale();
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const selectedSession = sessions.find((session) => session.id === selectedSessionId) || null;
  const setSelectedSession = (session) => setSelectedSessionId(session?.id || null);
  const [selectedSessionIds, setSelectedSessionIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [dashboardSection, setDashboardSection] = useState('trainees');
  const [viewMode, setViewMode] = useState('live'); // 'live', 'report', 'audit'
  const [traineeSearch, setTraineeSearch] = useState('');
  const [operationTimeStats, setOperationTimeStats] = useState(null);
  const [statsError, setStatsError] = useState('');
  const [statsRefreshing, setStatsRefreshing] = useState(false);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);
  const [viewRefreshKey, setViewRefreshKey] = useState(0);
  const [sessionsRefreshing, setSessionsRefreshing] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(30);
  const [minOpm, setMinOpm] = useState(2);
  const [maxOpm, setMaxOpm] = useState(4);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle', 'saving', 'saved', 'error'
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sessionStatus, setSessionStatus] = useState('');
  const [sortOrder, setSortOrder] = useState('recent');
  const [expandedNames, setExpandedNames] = useState(() => new Set());

  // Load settings from backend on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await getSimulatorSettings();
        if (response.data) {
          if (response.data.sessionTimeoutMinutes !== undefined) {
            setSessionTimeoutMinutes(response.data.sessionTimeoutMinutes);
          }
          if (response.data.minOpm !== undefined) {
            setMinOpm(response.data.minOpm);
          }
          if (response.data.maxOpm !== undefined) {
            setMaxOpm(response.data.maxOpm);
          }
        }
      } catch (err) {
        console.error('Failed to load simulator settings from backend', err);
      }
    };
    loadSettings();
  }, []);

  const handleTimeoutChange = async (minutes) => {
    const val = Number(minutes);
    setSessionTimeoutMinutes(val);
    
    if (!val || val <= 0) return;

    setSaveStatus('saving');
    try {
      await updateSimulatorSettings({ sessionTimeoutMinutes: val });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch (err) {
      console.error('Failed to save settings to backend', err);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 4000);
    }
  };

  const handleMinOpmChange = async (val) => {
    const minVal = Number(val);
    setMinOpm(minVal);
    if (minVal < 0) return;

    // Validate minOpm <= maxOpm, adjust max if needed
    const newMax = Math.max(maxOpm, minVal);
    if (newMax !== maxOpm) {
      setMaxOpm(newMax);
    }

    setSaveStatus('saving');
    try {
      // FIX: Include sessionTimeoutMinutes in the request body
      await updateSimulatorSettings({ 
        sessionTimeoutMinutes, 
        minOpm: minVal, 
        maxOpm: newMax 
      });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch (err) {
      console.error('Failed to save settings to backend', err);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 4000);
    }
  };

  const handleMaxOpmChange = async (val) => {
    const maxVal = Number(val);
    setMaxOpm(maxVal);
    if (maxVal < 0) return;

    // Validate maxOpm >= minOpm, adjust min if needed
    const newMin = Math.min(minOpm, maxVal);
    if (newMin !== minOpm) {
      setMinOpm(newMin);
    }

    setSaveStatus('saving');
    try {
      // FIX: Include sessionTimeoutMinutes in the request body
      await updateSimulatorSettings({ 
        sessionTimeoutMinutes, 
        minOpm: newMin, 
        maxOpm: maxVal 
      });
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch (err) {
      console.error('Failed to save settings to backend', err);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 4000);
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

      setSelectedSessionId((id) => sessionList.some((session) => session.id === id) ? id : null);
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
    ? sessions.filter((session) => session.trainee_name === selectedSession.trainee_name)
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

  const deleteSelectedSessions = async () => {
    if (selectedSessionIds.size === 0) {
      return;
    }

    if (!window.confirm(selectedSessionIds.size === 1
      ? t("Delete the selected session?")
      : t("Delete {0} selected sessions?", [selectedSessionIds.size]))) {
      return;
    }

    try {
      await Promise.all(
        Array.from(selectedSessionIds).map((id) =>
          deleteSessionApi(id)
        )
      );
      setSelectedSessionIds(new Set());
      setSelectedSession(null);
      await fetchSessions();
    } catch (err) {
      console.error('Failed to delete selected sessions', err);
      alert(t("Could not delete all selected sessions."));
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

  return (
    <div className="trainer-console" data-sidebar-open={sidebarOpen}>
      <header className="trainer-console-topbar">
        <div><strong>{t("Trainer workspace")}</strong><span>{t("Simulator controls · Sessions · Reports")}</span></div>
        <button type="button" className="trainer-menu-toggle" aria-expanded={sidebarOpen} aria-controls="trainer-sidebar" onClick={() => setSidebarOpen((open) => !open)}>{sidebarOpen ? t("Close controls") : t("Menu & controls")}</button>
        <span className="trainer-console-context">{dashboardSection === 'statistics' ? t("Statistics / All recorded sessions") : dashboardSection === 'settings' ? t("Settings / Simulator") : selectedSession ? t("Sessions / Report") : t("Sessions / Directory")}</span>
      </header>
      <DashboardSidebar dashboardSection={dashboardSection} onNavigate={(section) => { setDashboardSection(section); setSidebarOpen(false); }} />

      {/* MAIN CONTENT */}
      <main className="trainer-console-main">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <button type="button" disabled={sessionsRefreshing || statsRefreshing} onClick={() => {
            void fetchSessions();
            setStatsRefreshKey((key) => key + 1);
            setViewRefreshKey((key) => key + 1);
          }} className="rounded border border-slate-600 px-4 py-2 text-slate-100 disabled:opacity-50">{sessionsRefreshing || statsRefreshing ? t("Updating…") : t("Update")}</button>
          <span className="text-sm text-slate-400">{t("Snapshot view. Use Update to load current data.")}</span>
          {sessionsError && <p role="alert">{t(sessionsError)}</p>}
        </div>
        
        {dashboardSection === 'statistics' ? (
          <div className="flex-1 overflow-y-auto p-8 relative z-10">
            <GlobalOperationStatistics stats={operationTimeStats} error={statsError} refreshing={statsRefreshing} onRefresh={() => setStatsRefreshKey((key) => key + 1)} sessions={sessions} activeSessionCount={activeSessionCount} onSelectSession={(session) => { setSelectedSession(session); setViewMode('report'); setDashboardSection('trainees'); }} onShowSessions={() => { setSelectedSession(null); setDashboardSection('trainees'); }} />
          </div>
        ) : dashboardSection === 'settings' ? (
          <div className="flex-1 overflow-y-auto"><TrainerSettings handleMaxOpmChange={handleMaxOpmChange} handleMinOpmChange={handleMinOpmChange} handleTimeoutChange={handleTimeoutChange} maxOpm={maxOpm} minOpm={minOpm} saveStatus={saveStatus} sessionTimeoutMinutes={sessionTimeoutMinutes} /></div>
        ) : selectedSession ? (
          <div className="flex-1 overflow-y-auto p-8 relative z-10">
            <div className="mb-5 rounded border border-slate-700 bg-slate-900 p-4">
              <label className="grid gap-2 text-sm text-slate-200">{t("Session history for this entered name")}
                <select className="min-h-11 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100" value={selectedSession.id} onChange={(event) => {
                  const next = relatedSessions.find((session) => session.id === event.target.value);
                  if (next) setSelectedSession(next);
                }}>
                  {relatedSessions.map((session) => <option key={session.id} value={session.id}>{session.started_at ? new Date(session.started_at).toLocaleString(intlLocale) : t("Date not recorded")} · {t(session.status)} · {session.id.slice(0, 8)}</option>)}
                </select>
              </label>
              <p className="mt-2 text-xs text-slate-400">{relatedSessions.length} {t("sessions, newest first. Legacy sessions are grouped by entered name, which is not a verified account identity.")}</p>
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
                  {t("Session for {0}", [selectedSession.trainee_name])}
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
              
              <div className="flex gap-3">
                {selectedSession.status === 'active' && (
                  <button
                    onClick={async () => {
                      if (window.confirm(t("Stop session?"))) {
                        await api.post(`/sessions/${selectedSession.id}/stop`);
                        fetchSessions();
                      }
                    }}
                    className="bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500 hover:text-white transition-all duration-300 px-6 py-2.5 rounded-lg font-semibold shadow-[0_0_20px_rgba(239,68,68,0.1)] hover:shadow-[0_0_20px_rgba(239,68,68,0.4)]"
                  >
                    {t("Stop Session")}
                  </button>
                )}

                <button
                  onClick={async () => {
                    if (window.confirm(t("Delete this session permanently?"))) {
                      try {
                        await deleteSessionApi(selectedSession.id);
                        setSelectedSession(null);
                        await fetchSessions();
                      } catch (err) {
                        console.error('Failed to delete session', err);
                        alert(t("Could not delete this session."));
                      }
                    }
                  }}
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
              <CompletedSessionReport key={`${selectedSession.id}:${viewRefreshKey}`} refreshKey={viewRefreshKey} sessionId={selectedSession.id} />
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-8 relative z-10">
            <TraineesDirectory
              allSelected={allSelected}
              deleteSelectedSessions={deleteSelectedSessions}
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
      </main>
    </div>
  );
}

