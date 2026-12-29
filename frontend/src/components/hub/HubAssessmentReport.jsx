import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubAttemptHistory from './HubAttemptHistory';
import HubReportBreakdown from './HubReportBreakdown';
import {OPERATION_TYPES} from './assessmentOptions';
import {useCallback,useEffect,useState} from 'react';
import {getHubAssessmentReport,getHubAssessmentCsv} from '../../api/client';

const emptyFilters = { postulanteId: '', from: '', to: '', status: '', result: '', scoreMin: '', scoreMax: '', operationType: '', category: '', game: '', failure: '', durationMin: '', durationMax: '', settingsRevision: '' };

/** Attempts and statistics for the applied filters. Loads the first time it is shown. */
export default function HubAssessmentReport({accounts,active}) {
  const {locale,t} = useHubLocale();
  const [filters, setFilters] = useState(emptyFilters);
  const [report, setReportData] = useState(null);
  const setReport=useCallback(data=>setReportData({...data,retrievedAt:new Date().toISOString()}),[]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(()=>{
    if(!active||report)return;
    let mounted=true;
    getHubAssessmentReport(emptyFilters).then(response=>{if(mounted)setReport(response.data);})
      .catch(()=>{if(mounted)setNotice(hubMessage("This workspace could not be loaded."));});
    return()=>{mounted=false;};
  },[active,report,setReport]);
  const updateFilter = (name) => (event) => setFilters((current) => ({ ...current, [name]: event.target.value }));
  const fetchReport = async (values) => {
    setBusy(true); setNotice('');
    try { setReport((await getHubAssessmentReport(values)).data); }
    catch (error) { setNotice(hubServerMessage(error?.response?.data?.error?.message || hubMessage("The report could not be loaded. Please try again."), hubMessage("The report could not be loaded. Please try again."))); }
    finally { setBusy(false); }
  };
  const applyFilters = async (event) => { event.preventDefault(); await fetchReport(filters); };
  const exportCsv=async()=>{
    setBusy(true);setNotice('');try{
      const response=await getHubAssessmentCsv(report?.filters||filters);const url=URL.createObjectURL(response.data);const link=document.createElement('a');link.href=url;link.download='training-assessment-report.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch{setNotice(hubMessage("The filtered report could not be exported. Please retry."));}finally{setBusy(false);}
  };
  const stats = report?.statistics || {};
  return <section className="hub-admin-accounts" aria-labelledby="assessment-report-title"><p className="hub-eyebrow">{t("Reporting")}</p><h2 id="assessment-report-title">{t("Assessment attempts and statistics")}</h2>
      <p className="hub-readonly-note">{t("Legacy and governed assessments share this report. A scored pass and an official submission are shown separately. Daily summary buckets use UTC; displayed timestamps and date filters use your browser time zone.")}</p>
      <button type="button" disabled={busy||!report} onClick={exportCsv}>{t("Export filtered report CSV")}</button>
      {report?.truncated&&<p role="status">{t("Showing the 500 most recent attempts in this learner/date window. Narrow the date range to review older results.")}</p>}
      {notice&&<p className="hub-page-notice" role="status">{t(notice)}</p>}
      <form className="hub-assessment-filters" onSubmit={applyFilters}>
        <label>{t("Postulante")}<select value={filters.postulanteId} onChange={updateFilter('postulanteId')}><option value="">{t("All")}</option>{accounts.map((account) => <option value={account.id} key={account.id}>{account.displayName}</option>)}</select></label>
        <label>{t("From")}<input type="date" value={filters.from} onChange={updateFilter('from')} /></label><label>{t("To")}<input type="date" value={filters.to} onChange={updateFilter('to')} /></label>
        <label>{t("Status")}<select value={filters.status} onChange={updateFilter('status')}><option value="">{t("All")}</option>{['in_progress','passed','unsuccessful','timed_out','abandoned'].map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        <label>{t("Result")}<select value={filters.result} onChange={updateFilter('result')}><option value="">{t("All")}</option><option value="passed">{t("Passed")}</option><option value="unsuccessful">{t("Unsuccessful")}</option></select></label>
        <details className="hub-advanced-filters"><summary>{t("More filters")}</summary><div className="hub-assessment-filters"><label>{t("Operation")}<select value={filters.operationType} onChange={updateFilter('operationType')}><option value="">{t("All")}</option>{OPERATION_TYPES.map((value) => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        <label>{t("Category")}<select value={filters.category} onChange={updateFilter('category')}><option value="">{t("All")}</option><option value="movement">{t("Movement")}</option><option value="request">{t("Request")}</option></select></label>
        <label>{t("Game")}<input value={filters.game} onChange={updateFilter('game')} /></label><label>{t("Failure")}<input value={filters.failure} onChange={updateFilter('failure')} /></label>
        <label>{t("Minimum score")}<input type="number" min="0" max="100" value={filters.scoreMin} onChange={updateFilter('scoreMin')} /></label><label>{t("Maximum score")}<input type="number" min="0" max="100" value={filters.scoreMax} onChange={updateFilter('scoreMax')} /></label>
        <label>{t("Minimum minutes")}<input type="number" min="0" value={filters.durationMin} onChange={updateFilter('durationMin')} /></label><label>{t("Maximum minutes")}<input type="number" min="0" value={filters.durationMax} onChange={updateFilter('durationMax')} /></label>
        <label>{t("Configuration revision")}<input type="number" min="1" value={filters.settingsRevision} onChange={updateFilter('settingsRevision')} /></label>
        </div></details><div className="hub-filter-actions"><button className="hub-primary-button" disabled={busy}>{busy ? t("Loading…") : t("Apply filters")}</button><button type="button" disabled={busy} className="hub-secondary-button" onClick={() => { setFilters(emptyFilters); void fetchReport(emptyFilters); }}>{t("Clear filters")}</button></div>
      </form>
      {!report&&<p role="status">{t("No report snapshot loaded. Apply filters to load or retry.")}</p>}
      {report&&<><p>{t("Snapshot retrieved at {0}",[new Date(report.retrievedAt).toLocaleString(locale)])}</p><div className="hub-assessment-stats">{[['Attempts',stats.attempts],['Postulantes',stats.uniquePostulantes],['Pass rate',`${stats.passRate || 0}%`],['First-attempt pass',`${stats.firstAttemptPassRate || 0}%`],['Average score',stats.averageScore ?? '—'],['Best score',stats.bestScore ?? '—'],['Latest score',stats.latestScore ?? '—'],['Average attempts to pass',stats.averageAttemptsToPass ?? '—'],['Average minutes',stats.averageDurationMinutes ?? '—'],['Timed out',stats.timedOut || 0],['Abandoned',stats.abandoned || 0],['Module ready',stats.moduleReadyPostulantes || 0]].map(([label,value]) => <div key={label}><span>{t(label)}</span><strong>{value}</strong></div>)}</div>
      <HubAttemptHistory attempts={report?.attempts || []} />
      <HubReportBreakdown statistics={stats} /></>}
    </section>;
}
