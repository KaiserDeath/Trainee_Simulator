import HubDirectorySearch from './HubDirectorySearch';
import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import HubAssessmentLimits from './HubAssessmentLimits';
import HubAssessmentReport from './HubAssessmentReport';
import HubCreateLearner from './HubCreateLearner';
import HubEvaluationRecords from './HubEvaluationRecords';
import HubQuestionBank from './HubQuestionBank';
import HubPasswordResetDialog from './HubPasswordResetDialog';
import HubCourseAssignmentDialog from './HubCourseAssignmentDialog';
import { useCallback, useEffect, useRef,useState } from 'react';
import { KeyRound } from 'lucide-react';
import { WorkspaceConfirm } from '../layout/WorkspaceDialog';

import {
  deactivateHubPostulante,
  getHubAssignableCourses,
  getHubAssessmentSettings,
  getHubPostulanteAccounts,
  getHubScoredEvaluationPolicies,
  resetHubPostulantePassword,
  updateHubPostulante,
} from '../../api/client';

export default function HubAssessmentManagement({ canResetPasswords = false, allowNewHire = false, section, onOpenLearner }) {
  const {t} = useHubLocale();
  const [accounts, setAccounts] = useState([]);
  const [accountPage,setAccountPage]=useState(null);
  const [appliedAccountFilter,setAppliedAccountFilter]=useState({search:'',status:'active'});
  const [courses, setCourses] = useState([]);
  const [assignmentTarget, setAssignmentTarget] = useState(null);
  const [settings, setSettings] = useState(null);
  const [evaluationPolicies, setEvaluationPolicies] = useState({ evaluations: [], gameFamilies: [], attemptSets: [], attempts: [], itemResults: [], reopenEvents: [] });
  const [editingAccount,setEditingAccount]=useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const editFirstName=useRef(null);
  const editingId=editingAccount?.id;
  useEffect(()=>{if(editingId)editFirstName.current?.focus();},[editingId]);
  const [notice, setNotice] = useState('');
  const [directoryTime,setDirectoryTime]=useState(null);
  const [busy, setBusy] = useState(false);
  const [creating,setCreating]=useState(false);
  const [createdAccount, setCreatedAccount] = useState(null);
  const creationButton=useRef(null);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountStatus, setAccountStatus] = useState('active');

  const load = useCallback(async () => {
    const [accountResponse, courseResponse, settingsResponse, policyResponse] = await Promise.all([
      getHubPostulanteAccounts(appliedAccountFilter), getHubAssignableCourses(), getHubAssessmentSettings(), section==='evaluations'?getHubScoredEvaluationPolicies():null,
    ]);
    setAccounts(accountResponse.data.postulantes || []);setAccountPage(accountResponse.data.page);setDirectoryTime(new Date().toISOString());
    setCourses(courseResponse.data.courses || []);
    setSettings(settingsResponse.data.settings);
    if(policyResponse)setEvaluationPolicies(policyResponse.data);
  }, [section,appliedAccountFilter]);

  useEffect(() => {
    let active = true;
    Promise.all([getHubPostulanteAccounts({}), getHubAssignableCourses(), getHubAssessmentSettings()])
      .then(([accountResponse, courseResponse, settingsResponse]) => {
        if (!active) return;
        setAccounts(accountResponse.data.postulantes || []);setAccountPage(accountResponse.data.page);setDirectoryTime(new Date().toISOString());
        setCourses(courseResponse.data.courses || []);
        setSettings(settingsResponse.data.settings);
      })
      .catch(() => { if (active) setNotice(hubMessage("Assessment administration could not be loaded.")); });
    return () => { active = false; };
  }, []);
  useEffect(()=>{
    if(section!=='evaluations')return;
    let active=true;
    getHubScoredEvaluationPolicies().then(response=>{if(active)setEvaluationPolicies(response.data);})
      .catch(()=>{if(active)setNotice(hubMessage("This workspace could not be loaded."));});
    return()=>{active=false;};
  },[section]);
  const findAccounts=async(append=false)=>{setBusy(true);try{const response=await getHubPostulanteAccounts({... (append?appliedAccountFilter:{search:accountSearch,status:accountStatus==='all'?'':accountStatus}),cursor:append?accountPage?.nextCursor:undefined});setAccounts(current=>append?[...new Map([...current,...response.data.postulantes].map(row=>[row.id,row])).values()]:response.data.postulantes);setAccountPage(response.data.page);setDirectoryTime(new Date().toISOString());if(!append)setAppliedAccountFilter({search:accountSearch,status:accountStatus==='all'?'':accountStatus});}catch{setNotice(hubMessage("Accounts could not be loaded."));}finally{setBusy(false);}};
  const edit = (account) => {
    setNotice('');setEditingAccount({id:account.id,displayName:account.displayName,firstName:account.firstName||'',surname:account.surname||''});
  };
  const saveAccount = async (event) => {
    event.preventDefault();setBusy(true);setNotice('');
    try { await updateHubPostulante(editingAccount.id, { firstName:editingAccount.firstName.trim(), surname:editingAccount.surname.trim() }); await load();setEditingAccount(null);setNotice(hubMessage("Postulante updated.")); }
    catch (error) { setNotice(hubServerMessage(error?.response?.data?.error?.message || hubMessage("The Postulante could not be updated."), hubMessage("The Postulante could not be updated."))); }
    finally { setBusy(false); }
  };

  const deactivate = async (account) => {
    setBusy(true); setNotice('');
    try { await deactivateHubPostulante(account.id); setDeactivateTarget(null); setNotice(hubMessage("Postulante deactivated.")); await load(); }
    catch (error) { setNotice(hubServerMessage(error?.response?.data?.error?.message || hubMessage("The Postulante could not be deactivated."), hubMessage("The Postulante could not be deactivated."))); }
    finally { setBusy(false); }
  };

  const latestAttemptSet = (evaluationId, identityId) => (evaluationPolicies.attemptSets || [])
    .filter((set) => set.evaluation_id === evaluationId && set.identity_id === identityId)
    .sort((a, b) => b.set_number - a.set_number)[0];

  const visibleAccounts = accounts;

  return <div className="hub-assessment-admin">
    {section === 'people' && assignmentTarget && <HubCourseAssignmentDialog
      account={assignmentTarget}
      courses={courses}
      onClose={() => setAssignmentTarget(null)}
      onViewLearning={onOpenLearner && (() => {
        setAssignmentTarget(null);
        onOpenLearner(assignmentTarget.id, 'learning');
      })}
    />}
    {section === 'people' && canResetPasswords && resetTarget && <HubPasswordResetDialog
      account={resetTarget}
      resetPasswordForAccount={resetHubPostulantePassword}
      onClose={() => setResetTarget(null)}
    />}
    {section === 'people' && deactivateTarget && <WorkspaceConfirm
      title={t('Deactivate {0}?', [deactivateTarget.displayName])}
      description={t('The learner will lose access to the Training Hub.')}
      dismissLabel={t('Cancel')} confirmLabel={t('Deactivate')} busyLabel={t('Working…')}
      busy={busy} error={notice ? t(notice) : undefined}
      onDismiss={() => { setDeactivateTarget(null); setNotice(''); }} onConfirm={() => deactivate(deactivateTarget)}
    />}
    {notice && <p className="hub-page-notice" role="status">{t(notice)}</p>}
    <div id="hub-workspace-people" hidden={section !== 'people'}>
    <section className="hub-admin-accounts" aria-labelledby="postulante-management-title">
      <p className="hub-eyebrow">{t("TRAINER / RRHH")}</p><h2 id="postulante-management-title">{t("Postulante management")}</h2>
      <button type="button" className="hub-secondary-button" ref={creationButton} aria-expanded={creating} onClick={()=>{
        setCreatedAccount(null);
        setCreating(value=>!value);
      }}>{t("Create learner")}</button>
      {creating&&<HubCreateLearner allowNewHire={allowNewHire} onCreated={data=>{setCreatedAccount(data);return load().catch(()=>setNotice(hubMessage('Accounts could not be loaded.')));}} onStart={()=>setCreatedAccount(null)} onClose={()=>{setCreating(false);requestAnimationFrame(()=>creationButton.current?.focus());}}/>}
      {creating && createdAccount && <div className="hub-page-notice">
        <p role="status">{t('Account created. Username: {0}. Temporary password: {1}. Share it securely; it is shown only now.', [createdAccount.identity.username, createdAccount.initialPassword])}</p>
        <button className="work-button" type="button" disabled={busy} onClick={() => setAssignmentTarget(createdAccount.identity)}>{t('Assign course')}</button>
      </div>}
      {editingAccount&&<section className="hub-inline-account-editor" aria-labelledby="hub-edit-account-title">
        <h3 id="hub-edit-account-title">{t("Edit ")}{editingAccount.displayName}</h3>
        <p className="hub-readonly-note">{t("Changing a name preserves the login username, assigned courses and training history.")}</p>
        <form className="hub-account-form" onSubmit={saveAccount}>
          <label>{t("Edit first name")}<input ref={editFirstName} required maxLength={120} value={editingAccount.firstName} onChange={event=>setEditingAccount({...editingAccount,firstName:event.target.value})}/></label>
          <label>{t("Edit surname")}<input required maxLength={120} value={editingAccount.surname} onChange={event=>setEditingAccount({...editingAccount,surname:event.target.value})}/></label>
          <button className="hub-primary-button" disabled={busy||!editingAccount.firstName.trim()||!editingAccount.surname.trim()}>{t("Save learner name")}</button>
          <button className="hub-secondary-button" type="button" disabled={busy} onClick={()=>setEditingAccount(null)}>{t("Cancel name edit")}</button>
        </form>
      </section>}
      <HubDirectorySearch search={accountSearch} onSearch={setAccountSearch} status={accountStatus} onStatus={setAccountStatus} busy={busy} onSubmit={()=>findAccounts()} onMore={()=>findAccounts(true)} page={accountPage} count={accounts.length} retrievedAt={directoryTime} pending={accountSearch!==(appliedAccountFilter.search||'')||accountStatus!==(appliedAccountFilter.status??'active')}/>
      <div className="hub-account-table-wrap hub-mobile-directory" tabIndex={0} role="region" aria-label={t("Table data")}>
        <table className="hub-trainer-table">
          <thead><tr><th>{t("Username")}</th><th>{t("Full name")}</th><th>{t("Status")}</th><th>{t("Actions")}</th></tr></thead>
          <tbody>
            {visibleAccounts.map((account) => <tr key={account.id}>
              <td data-label={t("Username")}>{account.username}</td>
              <td data-label={t("Full name")}><button type="button" className="hub-record-link" onClick={() => onOpenLearner?.(account.id)}>{account.displayName}</button></td>
              <td data-label={t("Status")}>{t(account.status)}</td>
              <td data-label={t("Actions")} className="hub-directory-actions">
                {canResetPasswords && account.status === 'active' && account.username && account.canResetPassword !== false && <button
                  type="button" className="work-button hub-account-reset-trigger"
                  aria-label={t('Reset password for {0}', [account.username])}
                  disabled={busy} onClick={() => setResetTarget(account)}
                ><KeyRound size={17} aria-hidden="true" /> {t('Reset password')}</button>}
                <details>
                  <summary>{t("Manage learner")}</summary>
                  <button type="button" className="work-button" onClick={() => setAssignmentTarget(account)} disabled={busy || account.status !== 'active'}>{t('Assign course')}</button>
                  <button type="button" onClick={() => edit(account)} disabled={busy || account.status !== 'active'}>{t("Edit")}</button>
                  <button type="button" onClick={() => { setNotice(''); setDeactivateTarget(account); }} disabled={busy || account.status !== 'active'}>{t("Deactivate")}</button>
                </details>
              </td>
            </tr>)}
            {visibleAccounts.length === 0 && <tr><td colSpan="4" className="hub-empty-state">{t("No Postulantes match. Try another name or account status.")}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    </div>
    <div id="hub-workspace-evaluations" hidden={section !== 'evaluations'}>
    {settings&&<HubAssessmentLimits settings={settings} onSaved={setSettings} canEdit={false}/>}

    <section className="hub-admin-accounts" aria-labelledby="scored-evaluations-title">
      <p className="hub-eyebrow">{t("Scored evaluations")}</p>
      <h2 id="scored-evaluations-title">{t("Four governed evaluations")}</h2>
      <p className="hub-readonly-note">{t("Every evaluation requires 100%. Each attempt set contains three attempts. POSTULANTE sees numerical scores but not detailed failure evidence; TRAINER and RRHH retain the complete audit history.")}</p>
      <div className="hub-evaluation-policy-grid">
        {(evaluationPolicies.evaluations || []).map((evaluation) => <article className="hub-evaluation-policy-card" key={evaluation.id}>
          <header><div><span>{t("Evaluation ")}{evaluation.position}</span><h3>{t(evaluation.title)}</h3></div><strong>{t(evaluation.publication_status)}{evaluation.is_provisional ? t(" · provisional") : ''}</strong></header>
          <div className="hub-account-form">
            <label>{t("Duration (minutes)")}<input type="number" min="1" disabled value={evaluation.duration_minutes} /></label>
            <label>{t("Theory weight (%)")}<input type="number" min="0" max="100" disabled value={evaluation.theory_weight} /></label>
            <label>{t("Practical weight (%)")}<input type="number" min="0" max="100" disabled value={evaluation.practical_weight} /></label>
            <label>{t("History window (days)")}<input type="number" min="1" disabled value={evaluation.history_review_days} /></label>
            <label>{t("Optional recent-record limit")}<input type="number" min="1" disabled value={evaluation.history_record_limit ?? ''} placeholder={t("All in window")} /></label>
          </div>
          <p><strong>{t("Attempts:")}</strong>{t(" 3 per set · ")}<strong>{t("Pass:")}</strong> 100% · <strong>{t("Revision:")}</strong> {evaluation.revision}</p>
          <fieldset className="hub-checklist" disabled>
            <legend>{t("Verified game families")}</legend>
            <label><input type="checkbox" checked={evaluation.game_family_selection_mode === 'all_verified'} /><span>{t("Use every verified family by default")}</span></label>
            {(evaluationPolicies.gameFamilies || []).map((family) => <label key={family.stable_key}><input type="checkbox" disabled checked={(evaluation.selected_game_family_keys || []).includes(family.stable_key)} /><span>{family.display_name} · {t(family.adapter_status)}</span></label>)}
          </fieldset>
          {evaluation.required_action_codes?.length > 0 && <div><strong>{t("Mandatory fixed sequence")}</strong><ol>{evaluation.required_action_codes.map((action) => <li key={action}>{action.replaceAll('_', ' ')}</li>)}</ol><p>{t("Transaction Records defaults to all available movements in the previous seven days; TRAINER may change the history window or recent-record limit.")}</p></div>}
        </article>)}
      </div>
      <HubQuestionBank canEdit={false}/>
      <h3>{t("Attempt-set reopening")}</h3>
      <div className="hub-account-table-wrap" tabIndex={0} role="region" aria-label={t("Table data")}><table className="hub-trainer-table"><thead><tr><th>{t("Postulante")}</th><th>{t("Evaluation")}</th><th>{t("Latest set")}</th><th>{t("Status")}</th><th>{t("Action")}</th></tr></thead><tbody>{accounts.flatMap((account) => (evaluationPolicies.evaluations || []).map((evaluation) => {
        const set = latestAttemptSet(evaluation.id, account.id);
        return <tr key={`${account.id}-${evaluation.id}`}><td>{account.displayName}</td><td>{t(evaluation.title)}</td><td>{set?.set_number || '—'}</td><td>{set?.status || t("not started")}</td><td>—</td></tr>;
      }))}</tbody></table></div>
      <HubEvaluationRecords policies={evaluationPolicies}/>
    </section>

    </div>
    <div id="hub-workspace-reports" hidden={section !== 'reports'}>
    <HubAssessmentReport accounts={accounts} active={section==='reports'}/>
    </div>
  </div>;
}
