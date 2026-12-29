import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubFormalEvidence from './HubFormalEvidence';

/** Private evidence and the reopening audit. Read only. */
export default function HubEvaluationRecords({policies:evaluationPolicies}) {
  const {locale,t} = useHubLocale();
  const evaluationById = new Map((evaluationPolicies.evaluations || []).map((evaluation) => [evaluation.id, evaluation]));
  const setById = new Map((evaluationPolicies.attemptSets || []).map((set) => [set.id, set]));
  const evidenceByAttempt = new Map();
  for (const item of evaluationPolicies.itemResults || []) {
    const existing = evidenceByAttempt.get(item.attempt_id) || [];
    existing.push(item);
    evidenceByAttempt.set(item.attempt_id, existing);
  }
  const failureText = (failures) => Array.isArray(failures) && failures.length > 0 ? failures.join('; ') : '—';
  return <>
      {(evaluationPolicies.attempts||[]).length>0&&<details><summary>{t("Private recorded assessment actions")}</summary>{evaluationPolicies.attempts.map(attempt=><HubFormalEvidence key={attempt.id} attempt={attempt} label={evaluationById.get(attempt.evaluation_id)?.title||t("Assessment")}/>)}</details>}
      {(evaluationPolicies.attempts || []).length > 0 && <details><summary>{t("Private TRAINER / RRHH scored-attempt evidence")}</summary><div className="hub-account-table-wrap" tabIndex={0} role="region" aria-label={t("Table data")}><table className="hub-trainer-table"><thead><tr><th>{t("Postulante")}</th><th>{t("Evaluation")}</th><th>{t("Attempt")}</th><th>{t("Score")}</th><th>{t("Item")}</th><th>{t("Game family")}</th><th>{t("Result")}</th><th>{t("Detailed failure")}</th></tr></thead><tbody>{(evaluationPolicies.attempts || []).flatMap((attempt) => {
        const attemptSet = setById.get(attempt.attempt_set_id);
        const evidence = [...(evidenceByAttempt.get(attempt.id) || [])].sort((a, b) => (a.section.localeCompare(b.section) || (a.sequence_number || 0) - (b.sequence_number || 0)));
        const postulante = attemptSet?.postulante;
        if (evidence.length === 0) return <tr key={attempt.id}><td>{postulante?.display_name || postulante?.username || attempt.identity_id}</td><td>{t(evaluationById.get(attempt.evaluation_id)?.title || attempt.evaluation_id)}</td><td>{attempt.attempt_in_set}</td><td>{attempt.score ?? '—'}</td><td colSpan="4">{t("No item evidence recorded")}{attempt.completion_reason === 'timed_out' ? t(" (timed out)") : ''}.</td></tr>;
        return evidence.map((item) => <tr key={item.id}><td>{postulante?.display_name || postulante?.username || attempt.identity_id}</td><td>{t(evaluationById.get(attempt.evaluation_id)?.title || attempt.evaluation_id)}</td><td>{attempt.attempt_in_set}</td><td>{attempt.score ?? '—'}</td><td>{item.section}: {item.item_code.replaceAll('_', ' ')}</td><td>{item.game_family_key || '—'}</td><td>{item.is_correct ? t("Correct") : t("Failed")}</td><td>{failureText(item.failure_points)}</td></tr>);
      })}</tbody></table></div></details>}
      {(evaluationPolicies.reopenEvents || []).length > 0 && <details><summary>{t("Private TRAINER / RRHH reopening audit")}</summary><div className="hub-account-table-wrap" tabIndex={0} role="region" aria-label={t("Table data")}><table className="hub-trainer-table"><thead><tr><th>{t("When")}</th><th>{t("Postulante ID")}</th><th>{t("Reopened by")}</th><th>{t("Reason")}</th></tr></thead><tbody>{evaluationPolicies.reopenEvents.map((event) => <tr key={event.id}><td>{new Date(event.created_at).toLocaleString(locale==='es'?'es-PE':'en-US')}</td><td>{event.identity_id}</td><td>{event.reopenedBy?.display_name || event.reopenedBy?.username}</td><td>{event.reason}</td></tr>)}</tbody></table></div></details>}
  </>;
}
