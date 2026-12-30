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
    <div className="@container">

      {/* TITLE */}
      <div className="mb-4">

        <h2 className="text-xl font-bold text-slate-800">
          {t("Performance")}
        </h2>

        <p className="text-sm text-slate-500">
          {t("Live trainee metrics")}
        </p>

      </div>

      {/* METRICS: columns follow the space the panel is given, not the screen */}
      <div className="grid gap-2.5 @[15rem]:grid-cols-2 @lg:grid-cols-3 @3xl:grid-cols-6">

        {/* ACCURACY */}
        <div className="min-w-0 bg-slate-50 border rounded-xl p-3">

          <p className="text-sm text-slate-500">
            {t("Accuracy")}
          </p>

          <h3 className="text-2xl font-bold text-slate-800">
            {stats.accuracy}%
          </h3>

        </div>

        {/* TOTAL */}
        <div className="min-w-0 bg-slate-50 border rounded-xl p-3">

          <p className="text-sm text-slate-500">
            {t("Total Operations")}
          </p>

          <h3 className="text-2xl font-bold text-slate-800">
            {stats.totalOperations}
          </h3>

        </div>

        {/* COMPLETED */}
        <div className="min-w-0 bg-slate-50 border rounded-xl p-3">

          <p className="text-sm text-slate-500">
            {t("Completed")}
          </p>

          <h3 className="text-2xl font-bold text-green-600">
            {stats.completedOperations}
          </h3>

        </div>

        {/* PENDING */}
        <div className="min-w-0 bg-slate-50 border rounded-xl p-3">

          <p className="text-sm text-slate-500">
            {t("Pending")}
          </p>

          <h3 className="text-2xl font-bold text-orange-500">
            {stats.pendingOperations}
          </h3>

        </div>

        {/* INCORRECT */}
        <div className="min-w-0 bg-slate-50 border rounded-xl p-3">

          <p className="text-sm text-slate-500">
            {t("Incorrect")}
          </p>

          <h3 className="text-2xl font-bold text-red-600">
            {stats.incorrectOperations}
          </h3>

        </div>

        {/* AVG TIME */}
        <div className="min-w-0 bg-slate-50 border rounded-xl p-3">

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
