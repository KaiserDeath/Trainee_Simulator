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
import { useRequirement } from './useRequirement';
import { evaluationState, evaluationStatusText, stepHref } from './hubLearningModel';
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
  const requirement = useRequirement();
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
    <h2 id="postulante-evaluations-title" className="sr-only" tabIndex={-1}>{t("Checkpoint and readiness results")}</h2>
    <p>{t('You get three attempts. After any attempt you can send that result; the third is sent automatically. Your trainer can go over the details with you.')}</p>
    {snapshot.busy && !snapshot.data && <p role="status">{t('Loading evaluations…')}</p>}
    {snapshot.error && <p className="hub-inline-notice" role="alert">{t('Scored evaluation status could not be loaded.')} <button type="button" className="hub-secondary-button" onClick={snapshot.refresh}>{t('Retry')}</button></p>}
    {snapshot.data && !evaluations.length && <p className="hub-inline-notice">{t(checkpoint ? 'This checkpoint is unavailable in your evaluations.' : 'No evaluations assigned')}</p>}
    {progressRefreshFailed && <p className="hub-inline-notice" role="status">{t('Your learning path could not be refreshed.')} <button type="button" className="hub-secondary-button" onClick={refreshProgress}>{t('Refresh progress')}</button></p>}
    <div className="hub-evaluation-policy-grid">{evaluations.map((evaluation) => {
      const link = moduleLinks.get(evaluation.stable_code);
      const { state, available, latest, running, submitted, canStart, canSubmit } = evaluationState(evaluation, link);
      // Sending a failed result gives up the attempts that are left, so trying again comes first.
      const retry = canStart && latest?.result_status !== 'successful';
      const missing = link?.path.modules.find(item => item.id === link.prerequisite?.id);
      return <article className="hub-evaluation-policy-card" key={evaluation.id}>
        <header><h3>{t(evaluation.title)}</h3><strong>{t(evaluationStatusText[state])}</strong></header>
        {(available || latest) && <p><strong>{t("Score:")}</strong> {latest?.score ?? '—'} · <strong>{t("Attempts remaining:")}</strong> {evaluation.attemptsRemaining}{t(" of 3")}</p>}
        {available
          ? <p><strong>{t("Weighting:")}</strong> {evaluation.theory_weight}{t("% theory / ")}{evaluation.practical_weight}{t("% practical · ")}<strong>{t("Required:")}</strong> 100%</p>
          : <p>{t('Your trainer needs to publish this checkpoint before you can start an attempt.')}</p>}
        {link?.locked && !running && !submitted && <p className="hub-inline-notice">
          {requirement(link.path, link.module)}.
          {missing && <> <a href={stepHref(link.path, missing)}>{t('Go to {0}', [t(missing.title)])}</a></>}
        </p>}
        {evaluation.attempts?.length > 0 && <ol className="hub-attempt-summary">{[...evaluation.attempts].sort((a, b) => a.attempt_in_set - b.attempt_in_set).map((attempt) => <li key={attempt.id}>{t("Attempt ")}{attempt.attempt_in_set}: {attemptLabel(attempt,t)}</li>)}</ol>}
        {available&&<p>{t('Duration')}: {evaluation.duration_minutes??'—'} {t('minutes')} · {t('Starting an attempt starts the timer. Opening this page does not.')}</p>}
        {submitted && <p className="hub-inline-notice">{t('Your official result is recorded.')}</p>}
        <div className="hub-inline-actions">
          {running && <button className="hub-primary-button" type="button" disabled={busy} onClick={() => setActiveAttemptId(latest.id)}>{t('Open assessment')}</button>}
          {canSubmit && <button className={retry ? 'hub-secondary-button' : 'hub-primary-button'} type="button" disabled={busy || snapshot.busy} onClick={() => { setNotice(''); setSubmission({title: evaluation.title, attempt: latest}); }}>{t('Send latest result')}</button>}
          {canStart && <button className={retry ? 'hub-primary-button' : 'hub-secondary-button'} type="button" disabled={busy || snapshot.busy} onClick={() => start(evaluation)}>{t('Start next attempt')}</button>}
          {submitted && latest.result_status === 'successful' && link?.nextModule && <a className="hub-primary-button" href={stepHref(link.path, link.nextModule)}>{t('Next: {0}', [t(link.nextModule.title)])}</a>}
        </div>
        {evaluation.requiresTrainerReopen && latest?.result_status !== 'successful' && <p className="hub-inline-notice" role="status">{t("This checkpoint is closed. Ask your trainer to reopen it if you need three new attempts.")}</p>}
      </article>;
    })}</div>
    {notice && !submission && <p className="hub-page-notice" role="status">{t(notice)}</p>}
  </section>;
}
