import {hubText} from '../../i18n/hubLocale';
import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WorkspaceConfirm } from '../layout/WorkspaceDialog';

import {
  getMyHubScoredEvaluations,
  startHubScoredEvaluationAttempt,
  submitHubScoredEvaluationAttempt,
} from '../../api/client';
import HubEvaluationRuntime from './HubEvaluationRuntime';
import { useHubResource } from './useHubResource';

const attemptLabel = (attempt,t) => {
  if (attempt.status === 'in_progress') return t('In progress');
  if (attempt.completion_reason === 'timed_out') return `${t('Timed out')} · ${attempt.score ?? 0}%`;
  if (attempt.status === 'submitted') return `${t('Submitted')} · ${attempt.score}%`;
  if (attempt.status === 'scored') return `${t(attempt.result_status==='successful'?'Successful':'Unsuccessful')} · ${attempt.score}%`;
  return t(attempt.status);
};

export default function HubScoredEvaluationOverview({active, checkpoint, moduleLinks, onActiveChange, onRefreshProgress}) {
  const {t} = useHubLocale();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [submission, setSubmission] = useState(null);
  const [progressRefreshFailed, setProgressRefreshFailed] = useState(false);
  const startKeys = useRef(new Map());
  const [activeAttemptId,setActiveAttemptId]=useState(null);
  useEffect(()=>{onActiveChange?.(Boolean(activeAttemptId));},[activeAttemptId,onActiveChange]);

  const load = useCallback(() => getMyHubScoredEvaluations(), []);
  const snapshot = useHubResource('learner-checkpoints', load, active);
  const evaluations = (snapshot.data?.evaluations || []).filter(item => !checkpoint || item.stable_code === checkpoint);

  const refreshProgress = async () => {
    try {
      await onRefreshProgress();
      setProgressRefreshFailed(false);
    } catch {
      setProgressRefreshFailed(true);
    }
  };

  const start = async (evaluation) => {
    setBusy(true); setNotice('');
    try {
      const idempotencyKey = startKeys.current.get(evaluation.id) || crypto.randomUUID();
      startKeys.current.set(evaluation.id, idempotencyKey);
      const {data} = await startHubScoredEvaluationAttempt(evaluation.id, idempotencyKey);
      startKeys.current.delete(evaluation.id);
      if (data?.attempt?.attemptId) {
        setActiveAttemptId(data.attempt.attemptId);
      } else {
        setNotice(hubMessage("{0} attempt started.", [hubText(evaluation.title)]));
        await snapshot.refresh();
      }
    } catch (error) { setNotice(hubServerMessage(error?.response?.data?.error?.message || hubMessage("The scored attempt could not be started."), hubMessage("The scored attempt could not be started."))); }
    finally { setBusy(false); }
  };

  const submit = async () => {
    const { attempt, title } = submission;
    setBusy(true); setNotice('');
    try {
      await submitHubScoredEvaluationAttempt(attempt.id);
      setSubmission(null);
      setNotice(hubMessage("{0} result submitted.", [hubText(title)]));
      await Promise.all([snapshot.refresh(), refreshProgress()]);
    } catch (error) { setNotice(hubServerMessage(error?.response?.data?.error?.message || hubMessage("The result could not be submitted."), hubMessage("The result could not be submitted."))); }
    finally { setBusy(false); }
  };

  if (activeAttemptId) {
    return <HubEvaluationRuntime key={activeAttemptId} attemptId={activeAttemptId} onReturn={async () => {
      setActiveAttemptId(null);
      await Promise.all([snapshot.refresh(), refreshProgress()]);
      requestAnimationFrame(() => document.getElementById('postulante-evaluations-title')?.focus());
    }}/>;
  }
  return <section className="hub-scored-evaluations" aria-labelledby="postulante-evaluations-title">
    {submission && <WorkspaceConfirm
      title={t('Send the {0}% result?', [submission.attempt.score])}
      description={t('Submitting closes the evaluation and forfeits any unused attempts.')}
      dismissLabel={t('Cancel')} confirmLabel={t('Send latest result')} busyLabel={t('Working…')}
      busy={busy} error={notice ? t(notice) : undefined}
      onDismiss={() => { setSubmission(null); setNotice(''); }} onConfirm={submit}
    />}
    <p className="hub-eyebrow">{t("Scored evaluations")}</p>
    <h2 id="postulante-evaluations-title" tabIndex={-1}>{t("Checkpoint and readiness results")}</h2>
    {checkpoint
      ? <a href="#/evaluations">{t('View all evaluations')}</a>
      : <p>{t("Each evaluation allows three attempts. You may send the latest numerical result after any completed attempt; attempt three is submitted automatically. Detailed failure evidence is available only to TRAINER and RRHH.")}</p>}
    {snapshot.busy && !snapshot.data && <p role="status">{t('Loading evaluations…')}</p>}
    {snapshot.error && <p className="hub-inline-notice" role="alert">{t('Scored evaluation status could not be loaded.')} <button type="button" className="hub-secondary-button" onClick={snapshot.refresh}>{t('Retry')}</button></p>}
    {snapshot.data && !evaluations.length && <p className="hub-inline-notice">{t(checkpoint ? 'This checkpoint is unavailable in your evaluations.' : 'No evaluations assigned')}</p>}
    {progressRefreshFailed && <p className="hub-inline-notice" role="status">{t('Your learning path could not be refreshed.')} <button type="button" className="hub-secondary-button" onClick={refreshProgress}>{t('Refresh progress')}</button></p>}
    <div className="hub-evaluation-policy-grid">{evaluations.map((evaluation) => {
      const available = evaluation.publication_status === 'published' && !evaluation.is_provisional;
      const latest = evaluation.attempts?.[0];
      const module = moduleLinks.get(evaluation.stable_code);
      const running = latest?.status === 'in_progress';
      const submitted = latest?.status === 'submitted';
      const canSubmit = Boolean(evaluation.canSubmit && latest);
      const canStart = available && !module?.locked && !running && !submitted && evaluation.attemptSet?.status !== 'closed' && evaluation.attemptsRemaining > 0;
      const status = submitted ? 'Submitted' : running ? 'In progress' : !available ? 'Not yet published'
        : module?.locked ? 'Prerequisite required' : canSubmit ? 'Awaiting result submission'
        : evaluation.requiresTrainerReopen ? 'Closed' : 'Available';
      return <article className="hub-evaluation-policy-card" key={evaluation.id}>
        <header><div><span>{t("Evaluation ")}{evaluation.position}</span><h3>{t(evaluation.title)}</h3></div><strong>{t(status)}</strong></header>
        {(available || latest) && <p><strong>{t("Score:")}</strong> {latest?.score ?? '—'} · <strong>{t("Attempts remaining:")}</strong> {evaluation.attemptsRemaining}{t(" of 3")}</p>}
        {available
          ? <p><strong>{t("Weighting:")}</strong> {evaluation.theory_weight}{t("% theory / ")}{evaluation.practical_weight}{t("% practical · ")}<strong>{t("Required:")}</strong> 100%</p>
          : <p>{t('Your trainer needs to publish this checkpoint before you can start an attempt.')}</p>}
        {module?.locked && !running && !submitted && <p className="hub-inline-notice">
          {module.prerequisite ? t('Complete {0} before starting this checkpoint.', [t(module.prerequisite.title)]) : t('Complete the listed prerequisites to open this module.')}
          {module.prerequisiteHref && <> <a href={module.prerequisiteHref}>{t('Open prerequisite')}</a></>}
        </p>}
        {evaluation.attempts?.length > 0 && <ol className="hub-attempt-summary">{[...evaluation.attempts].sort((a, b) => a.attempt_in_set - b.attempt_in_set).map((attempt) => <li key={attempt.id}>{t("Attempt ")}{attempt.attempt_in_set}: {attemptLabel(attempt,t)}</li>)}</ol>}
        {available&&<p>{t('Duration')}: {evaluation.duration_minutes??'—'} {t('minutes')} · {t('Starting an attempt starts the timer. Opening this page does not.')}</p>}
        {submitted && <p className="hub-inline-notice">{t('Your official result is recorded.')}</p>}
        <div className="hub-inline-actions">
          {running && <button className="hub-primary-button" type="button" disabled={busy} onClick={() => setActiveAttemptId(latest.id)}>{t('Open assessment')}</button>}
          {canSubmit && <button className="hub-primary-button" type="button" disabled={busy || snapshot.busy} onClick={() => { setNotice(''); setSubmission({title: evaluation.title, attempt: latest}); }}>{t('Send latest result')}</button>}
          {canStart && <button className={canSubmit ? 'hub-secondary-button' : 'hub-primary-button'} type="button" disabled={busy || snapshot.busy} onClick={() => start(evaluation)}>{t('Start next attempt')}</button>}
          {submitted && latest.result_status === 'successful' && module?.nextHref && <a className="hub-primary-button" href={module.nextHref}>{t('Next module')}</a>}
          {checkpoint && module?.href && <a className="hub-secondary-button" href={module.href}>{t('Back to module')}</a>}
        </div>
        {evaluation.requiresTrainerReopen && latest?.result_status !== 'successful' && <p className="hub-inline-notice" role="status">{t("This evaluation is closed. TRAINER must reopen it before another set of three attempts is available.")}</p>}
      </article>;
    })}</div>
    {notice && !submission && <p className="hub-page-notice" role="status">{t(notice)}</p>}
  </section>;
}
