import { useHubLocale } from "../../i18n/HubLocaleContext";
import { useState, useEffect } from 'react';
import { getSessionAuditLog } from '../../api/client';

export default function AuditLogPanel({ sessionId, operationId }) {
  const { t, intlLocale } = useHubLocale();
  const [auditLog, setAuditLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sessionId) return;

    let mounted = true;

    const fetchAuditLog = async () => {
      try {
        const response = await getSessionAuditLog(sessionId);
        if (mounted) {
          setAuditLog(response.data);
          setError('');
        }
      } catch (err) {
        console.error('Failed to fetch audit log:', err);
        if (mounted) {
          setError('Audit log is currently unavailable.');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    fetchAuditLog();
    return () => {
      mounted = false;
    };
  }, [sessionId]);

  // ── UPDATED LOG DISPLAY LABELS ──────────────────────────────────────────
  const formatActionType = (actionType) => {
    const map = {
      USERNAME_COPIED: 'Username Selected',
      GAME_ID_COPIED: 'Game ID Selected',
      OPERATION_STARTED: 'Operation Started',
      APPROVED: 'Operation Approved',
      CANCELLED: 'Operation Cancelled',
      APPROVE: 'Operation Approved',
      REJECT: 'Operation Rejected',
      CANCEL: 'Operation Cancelled'
    };
    return t(map[actionType] || actionType);
  };

  const parseDetails = (details) => {
    if (!details) {
      return {};
    }

    if (typeof details === 'object') {
      return details;
    }

    try {
      return JSON.parse(details);
    } catch {
      return {};
    }
  };

  const formatTimestamp = (timestamp) => {
    if (!timestamp || !Number.isFinite(new Date(timestamp).getTime())) return t('Not recorded');
    return new Date(timestamp).toLocaleString(intlLocale, {
      year: 'numeric', month: '2-digit', day: '2-digit', timeZoneName: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const formatDuration = (seconds) => {
    const value = seconds == null || seconds === '' ? NaN : Number(seconds);

    if (!Number.isFinite(value)) {
      return null;
    }

    const totalSeconds = Math.max(0, Math.round(value));
    const minutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = totalSeconds % 60;

    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }

    return `${remainingSeconds}s`;
  };

  const visibleLog = operationId
    ? auditLog.filter((log) => (log.operation_id || parseDetails(log.details).operationId) === operationId)
    : auditLog;

  if (loading && auditLog.length === 0) {
    return <div className="text-slate-400">{t("Loading audit log...")}</div>;
  }

  if (error && auditLog.length === 0) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-300">
        {t(error)}
      </div>
    );
  }

  if (visibleLog.length === 0) {
    return <div className="text-slate-400">{error && <p role="status">{t(error)} {t("The last loaded entries may be stale.")}</p>}{t("No explicitly linked trainee actions recorded")}</div>;
  }

  return (
    <div className="overflow-x-auto">
      {error && (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          {t(error)} {t("Showing the last successfully loaded entries.")}
        </div>
      )}
      <table className="w-full text-sm text-slate-300">
        <thead>
          <tr className="border-b border-slate-700">
            <th className="text-left py-2 px-3">{t("Trainee")}</th>
            <th className="text-left py-2 px-3">{t("Action")}</th>
            <th className="text-left py-2 px-3">{t("Time")}</th>
            <th className="text-left py-2 px-3">{t("Details")}</th>
          </tr>
        </thead>
        <tbody>
          {visibleLog.map((log, idx) => {
            const details = parseDetails(log.details);
            const handlingDuration = formatDuration(
              details.handlingSeconds
            );

            return (
              <tr
                key={idx}
                className="border-b border-slate-800 hover:bg-slate-800"
              >
                <td className="py-2 px-3">
                  {log.trainee_name}
                </td>
                <td className="py-2 px-3 font-mono">
                  {formatActionType(log.action_type)}
                </td>
                <td className="py-2 px-3 text-slate-500">
                  {formatTimestamp(log.timestamp)}
                </td>
                <td className="py-2 px-3 text-slate-400 text-xs">
                  {log.details ? (
                    <span>
                      {details.username && t("Username: {0}", [details.username])}
                      {details.gameId && t("Game ID: {0}", [details.gameId])}
                      {details.operationType && t(" | Op: {0}", [details.operationType])}
                      {handlingDuration && t(" | Handling: {0}", [handlingDuration])}
                      {details.handlingStartedAt && t(" | Started: {0}", [formatTimestamp(details.handlingStartedAt)])}
                    </span>
                  ) : '-'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
