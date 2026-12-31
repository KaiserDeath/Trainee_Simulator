import { useHubLocale } from "../../i18n/HubLocaleContext";
import { useState, useEffect } from "react";
import client from "../../api/client";

function Clock() {
  const { intlLocale } = useHubLocale();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="hidden xl:block">
      <b className="block text-[17px] text-[#6d6fe0]">
        {now.toLocaleTimeString(intlLocale, { hour: "2-digit", minute: "2-digit", hour12: false })}
      </b>
      <small className="text-[11px] text-[#666677]">
        {now.toLocaleDateString(intlLocale, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
      </small>
    </div>
  );
}

export default function Header({ session, traineeName, onSessionEnded, onRefreshSession }) {
  const { t } = useHubLocale();
  const [confirming, setConfirming] = useState(false);
  const [ending, setEnding] = useState(false);

  const startedAtStr = session?.started_at;
  const durationMinutes = session?.duration_minutes || 30;

  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);

  useEffect(() => {
    if (!startedAtStr || session?.status !== 'active') return;

    const startedAtMs = new Date(startedAtStr).getTime();
    const endsAtMs = startedAtMs + durationMinutes * 60 * 1000;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.round((endsAtMs - Date.now()) / 1000));
      setTimeLeftSeconds(remaining);
      return remaining;
    };

    // Calculate and update once on mount / dependency change
    const initialRemaining = updateTimer();
    if (initialRemaining <= 0) return;

    const interval = setInterval(() => {
      const remaining = updateTimer();
      if (remaining <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [startedAtStr, durationMinutes, session?.status]);

  const formatTime = (totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  };

  const handleEndClick = () => setConfirming(true);
  const handleCancel = () => setConfirming(false);

  const handleConfirmEnd = async () => {
    try {
      setEnding(true);
      await client.post(`/sessions/${session.id}/stop`);
      if (onRefreshSession) {
        await onRefreshSession();
      } else {
        onSessionEnded();
      }
    } catch (err) {
      console.error("Failed to stop session:", err);
      // Even if API fails, clear session locally
      onSessionEnded();
    } finally {
      setEnding(false);
      setConfirming(false);
    }
  };

  return (
    <>
      <div className="flex w-full min-w-0 items-center justify-between gap-3">
        {/* Left: clock */}
        <Clock />

        {/* Center: title */}
        <h1 className="max-md:sr-only text-[22px] font-bold tracking-[1px] bg-gradient-to-r from-[#6d6fe0] to-[#8a5fc9] bg-clip-text text-transparent">
          {t("DASHBOARD")}
        </h1>

        {/* Right: trainee info + timer + end button */}
        <div className="flex min-w-0 items-center gap-3 max-md:w-full max-md:justify-between">
          {/* Countdown Timer */}
          {session?.status === 'active' && (
            <div className={`shrink-0 px-3 py-2 lg:px-4 rounded-lg border shadow-sm text-sm font-semibold flex items-center gap-2 transition-all duration-300 ${
              timeLeftSeconds < 60
                ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}>
              <span className={timeLeftSeconds < 60 ? 'text-red-500 animate-bounce' : 'text-slate-400'}>⏱</span>
              <span className="max-sm:sr-only">{t("Time Remaining:")}</span>
              <span className="font-mono text-base font-bold">{formatTime(timeLeftSeconds)}</span>
            </div>
          )}

          <div className="hidden min-w-0 items-center gap-2.5 rounded-xl border border-[#e8eaf2] bg-[#f0f1fb] px-3 py-1.5 md:flex">
            <div className="h-[38px] w-[38px] shrink-0 rounded-full bg-gradient-to-br from-[#5b7cff] to-[#a6c0ff]" />
            <div className="min-w-0">
              <b className="block truncate text-[13px] text-[#1c2338]">{traineeName || session?.trainee_name || "—"}</b>
              <small className="text-[11px] text-[#6d6fe0]">{t("OPERATOR")}</small>
            </div>
          </div>

          <button
            onClick={handleEndClick}
            className="inline-flex shrink-0 items-center gap-2 max-lg:min-h-11 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold px-4 py-2 rounded-lg shadow transition"
          >
            <span>⏹</span> {t("End Simulation")}
          </button>
        </div>
      </div>

      {/* Confirmation overlay */}
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6 space-y-4">
            <div className="text-center">
              <div className="text-4xl mb-3">⏹</div>
              <h3 className="text-lg font-bold text-slate-800">{t("End Simulation?")}</h3>
              <p className="text-sm text-slate-500 mt-1">
                {t("This will end your session early and submit your results. This action cannot be undone.")}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleCancel}
                disabled={ending}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium py-2.5 rounded-lg transition text-sm"
              >
                {t("Cancel")}
              </button>
              <button
                onClick={handleConfirmEnd}
                disabled={ending}
                className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg transition text-sm"
              >
                {ending ? t("Ending...") : t("Yes, End Session")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
