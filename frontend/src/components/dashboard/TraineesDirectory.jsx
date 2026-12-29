import { useHubLocale } from "../../i18n/HubLocaleContext";
import { useMemo } from 'react';
import { sessionGroupKey, sessionPersonName } from '../../domain/trainerSessions';
import { learnerHref } from '../hub/simulatorRoute';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  Search,
  Trash2,
  UserRound
} from 'lucide-react';

const SESSION_STATUS_META = {
  active: {
    label: 'Active',
    dot: 'bg-emerald-400',
    classes: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
  },
  completed: {
    label: 'Completed',
    dot: 'bg-slate-400',
    classes: 'border-slate-600 bg-slate-800 text-slate-300'
  },
  submitted: {
    label: 'Submitted',
    dot: 'bg-violet-300',
    classes: 'border-violet-500/30 bg-violet-500/10 text-violet-200'
  }
};

export default function TraineesDirectory({
  allSelected,
  deleteSelectedSessions,
  filteredSessions,
  loading,
  selectedSessionIds,
  setSelectedSession,
  toggleSelectAll,
  toggleSessionSelection,
  traineeSearch,
  setTraineeSearch,
  sessionStatus,
  setSessionStatus,
  sortOrder,
  setSortOrder,
  expandedNames,
  setExpandedNames,
  linkLearners = false
}) {
  const { t } = useHubLocale();
  const traineeGroups =
    useMemo(
      () => groupSessionsByTrainee(filteredSessions).sort((a, b) => sortOrder === 'name'
        ? a.traineeName.localeCompare(b.traineeName)
        : new Date(b.sessions[0]?.started_at || 0) - new Date(a.sessions[0]?.started_at || 0)),
      [filteredSessions, sortOrder]
    );

  const toggleExpanded = (key) => {
    setExpandedNames((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className="trainer-directory space-y-6">
      <header className="flex flex-col gap-4 border-b border-slate-800/60 pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
            {t("Trainee Directory")}
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
            {t("Training Sessions")}
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            {t("Find a trainee, expand their history, and open a session to review activity or reports. Older sessions without a linked account are grouped by the name entered at the start.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DirectoryStat
            label={t("Trainees")}
            value={traineeGroups.length}
          />
          <DirectoryStat
            label={t("Sessions")}
            value={filteredSessions.length}
          />
          <DirectoryStat
            label={t("Selected")}
            value={selectedSessionIds.size}
          />
        </div>
      </header>

      <div className="trainer-directory-filters">
        <label>{t("Find trainee or session")}<input type="search" placeholder={t("Name or session ID")} value={traineeSearch} onChange={(event) => setTraineeSearch(event.target.value)} /></label>
        <label>{t("Session status")}<select aria-label={t("Session status")} value={sessionStatus} onChange={(event) => setSessionStatus(event.target.value)}><option value="">{t("All statuses")}</option><option value="active">{t("Active")}</option><option value="submitted">{t("Submitted")}</option><option value="completed">{t("Completed")}</option></select></label>
        <label>{t("Order histories")}<select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option value="recent">{t("Most recent activity")}</option><option value="name">{t("Name A–Z")}</option></select></label>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/45 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <Search className="h-4 w-4 text-slate-500" />
          <span>
            {traineeSearch
              ? t("Filtered by \"{0}\"", [traineeSearch])
              : t("Showing all trainees")}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {allSelected ? t("Clear selection") : t("Select visible")}
          </button>

          {selectedSessionIds.size > 0 && (
            <button
              type="button"
              onClick={deleteSelectedSessions}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("Delete selected")}
            </button>
          )}
        </div>
      </div>

      {loading && filteredSessions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center text-slate-500">
          {t("Loading trainee sessions...")}
        </div>
      ) : traineeGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center text-slate-500">
          {t("No trainee sessions match the current filter.")}
        </div>
      ) : (
        <div className="space-y-4">
          {traineeGroups.map((group) => {
            const isExpanded =
              expandedNames.has(group.key);

            return (
              <TraineeGroup
                key={group.key}
                group={group}
                linkLearners={linkLearners}
                isExpanded={isExpanded}
                selectedSessionIds={selectedSessionIds}
                setSelectedSession={setSelectedSession}
                toggleExpanded={toggleExpanded}
                toggleSessionSelection={toggleSessionSelection}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function groupSessionsByTrainee(sessions) {
  const groups = new Map();

  sessions.forEach((session) => {
    const key = sessionGroupKey(session);
    const group =
      groups.get(key) || {
        key,
        learner: session.learner || null,
        traineeName: sessionPersonName(session),
        sessions: [],
        active: 0,
        completed: 0,
        submitted: 0, unknown: 0
      };

    group.sessions.push(session);
    if (session.status === 'active') {
      group.active += 1;
    } else if (session.status === 'submitted') {
      group.submitted += 1;
    } else if (session.status === 'completed') {
      group.completed += 1;
    } else {
      group.unknown += 1;
    }

    groups.set(key, group);
  });

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      sessions: group.sessions.sort(
        (a, b) =>
          new Date(b.started_at || 0).getTime() -
          new Date(a.started_at || 0).getTime()
      )
    }))
    .sort((a, b) =>
      a.traineeName.localeCompare(b.traineeName)
    );
}

function DirectoryStat({
  label,
  value
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-bold text-white">
        {value}
      </p>
    </div>
  );
}

function TraineeGroup({
  group,
  linkLearners,
  isExpanded,
  selectedSessionIds,
  setSelectedSession,
  toggleExpanded,
  toggleSessionSelection
}) {
  const { t, intlLocale } = useHubLocale();
  const latestSession = group.sessions[0];

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => toggleExpanded(group.key)}
        className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition hover:bg-slate-800/35"
      >
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-300">
            <UserRound className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold text-white">
              {group.traineeName}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {group.sessions.length} {t("sessions")}
              {latestSession?.started_at
                ? t(" · latest {0}", [formatDateTime(latestSession.started_at, intlLocale)])
                : ''}
              {linkLearners && ` · ${group.learner ? t("Hub account") : t("No linked account")}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <StatusCounter
            label={t("Active")}
            value={group.active}
            tone="emerald"
          />
          <StatusCounter
            label={t("Submitted")}
            value={group.submitted}
            tone="violet"
          />
          <StatusCounter
            label={t("Closed")}
            value={group.completed}
            tone="slate"
          />
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-400">
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </span>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-slate-800 bg-slate-950/25 p-4">
          {linkLearners && group.learner && <p className="trainer-learner-link"><a href={learnerHref(group.learner.id, 'overview')}>{t("Open learner record")}</a></p>}
          <div className="trainer-session-list">
            {group.sessions.map((session) => (
              <SessionTile
                key={session.id}
                checked={selectedSessionIds.has(session.id)}
                session={session}
                setSelectedSession={setSelectedSession}
                toggleSessionSelection={toggleSessionSelection}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function StatusCounter({
  label,
  tone,
  value
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-300'
      : tone === 'violet'
        ? 'text-violet-300'
        : 'text-slate-300';

  return (
    <div className="hidden rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-right md:block">
      <p className="text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p className={`text-sm font-bold ${toneClass}`}>
        {value}
      </p>
    </div>
  );
}

function SessionTile({ checked, session, setSelectedSession, toggleSessionSelection }) {
  const { t, intlLocale } = useHubLocale();
  const status = SESSION_STATUS_META[session.status] || { label: session.status || 'Unknown', classes: 'border-slate-700 text-slate-300' };
  const ended = session.completed_at || session.ended_at;
  const duration = ended && session.started_at ? Math.max(0, Math.round((new Date(ended) - new Date(session.started_at)) / 60000)) : null;
  return <div className="trainer-session-row">
    <input type="checkbox" aria-label={t("Select session {0}", [session.id])} checked={checked} onChange={() => toggleSessionSelection(session.id)} />
    <div className="trainer-session-row-info">
      <div><span className={`trainer-session-status ${status.classes}`}>{t(status.label)}</span><span>{session.started_at ? formatDateTime(session.started_at, intlLocale) : t("Start not recorded")}</span></div>
      <span className="trainer-session-reference">{session.id}</span>
      <span className="trainer-session-duration">{duration !== null && Number.isFinite(duration) ? t("{0} min", [duration]) : session.status === 'active' ? t("In progress") : t("Duration not recorded")}</span>
    </div>
    <button type="button" onClick={() => setSelectedSession(session)} className="trainer-open-session"><FileText className="h-3.5 w-3.5" />{t("Open")}</button>
  </div>;
}

function formatDateTime(value, intlLocale) {
  return new Date(value).toLocaleString(intlLocale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}
