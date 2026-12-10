import { useHubLocale } from "../../i18n/HubLocaleContext";
export default function PerformancePanel({ stats, unavailable }) {
  const { t } = useHubLocale();
  if (!stats) {
    return (
      <p role="status" className="text-slate-500">
        {unavailable ? t("Unable to load metrics. Retrying…") : t("Loading metrics…")}
      </p>
    );
  }

  return (
    <div>

      {/* TITLE */}
      <div className="mb-6">

        <h2 className="text-xl font-bold text-slate-800">
          {t("Performance")}
        </h2>

        <p className="text-sm text-slate-500">
          {t("Live trainee metrics")}
        </p>

      </div>

      {/* METRICS */}
      <div className="space-y-4">

        {/* ACCURACY */}
        <div className="bg-slate-50 border rounded-xl p-4">

          <p className="text-sm text-slate-500">
            {t("Accuracy")}
          </p>

          <h3 className="text-3xl font-bold text-slate-800">
            {stats.accuracy}%
          </h3>

        </div>

        {/* TOTAL */}
        <div className="bg-slate-50 border rounded-xl p-4">

          <p className="text-sm text-slate-500">
            {t("Total Operations")}
          </p>

          <h3 className="text-2xl font-bold text-slate-800">
            {stats.totalOperations}
          </h3>

        </div>

        {/* COMPLETED */}
        <div className="bg-slate-50 border rounded-xl p-4">

          <p className="text-sm text-slate-500">
            {t("Completed")}
          </p>

          <h3 className="text-2xl font-bold text-green-600">
            {stats.completedOperations}
          </h3>

        </div>

        {/* PENDING */}
        <div className="bg-slate-50 border rounded-xl p-4">

          <p className="text-sm text-slate-500">
            {t("Pending")}
          </p>

          <h3 className="text-2xl font-bold text-orange-500">
            {stats.pendingOperations}
          </h3>

        </div>

        {/* INCORRECT */}
        <div className="bg-slate-50 border rounded-xl p-4">

          <p className="text-sm text-slate-500">
            {t("Incorrect")}
          </p>

          <h3 className="text-2xl font-bold text-red-600">
            {stats.incorrectOperations}
          </h3>

        </div>

        {/* AVG TIME */}
        <div className="bg-slate-50 border rounded-xl p-4">

          <p className="text-sm text-slate-500">
            {t("Avg Process Time")}
          </p>

          <h3 className="text-2xl font-bold text-slate-800">
            {
              stats.averageProcessingTimeSeconds
            }
            s
          </h3>

        </div>

      </div>

    </div>
  );
}
