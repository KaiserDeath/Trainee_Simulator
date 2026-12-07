import HubDirectorySearch from './HubDirectorySearch';
import {useCoachingSession} from './CoachingSessionContext';
import {blankCoachingForm as blank} from './coachingSession';
import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useCallback,useEffect,useRef,useState } from 'react';
import { getHubPostulanteAccounts,getHubCoachingNotes,getHubCoachingEvidence,saveHubCoachingNote } from '../../api/client';
import HubCoachingRetention from './HubCoachingRetention';
import HubTrainingAssignments from './HubTrainingAssignments';

export default function HubCoachingWorkspace({ canEdit, initialLearnerId, refreshToken=0, onOpenLearner }){
  const {locale,t} = useHubLocale();

  const [learners,setLearners]=useState(null);
  const [directory,setDirectory]=useState({page:null,search:'',applied:'',busy:false,retrievedAt:null});
  const directoryRequest=useRef(0);
  useEffect(()=>()=>{directoryRequest.current++;},[]);
  const [learnerId,setLearnerId]=useState(initialLearnerId||'');
  const [notes,setNotes]=useState([]);
  const [attempts,setAttempts]=useState([]);
  const [cursor,setCursor]=useState(null);
  const {session,draft,confirmLeave,navigationSupported}=useCoachingSession();
  const form=draft.learnerId===learnerId?draft.form:blank;
  const saveStatus=draft.learnerId===learnerId?draft.status:'clean';
  const saveLocked=['saving','unknown'].includes(saveStatus);
  const [readError,setReadError]=useState(false);
  const [retrievedAt,setRetrievedAt]=useState(null);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(Boolean(initialLearnerId));
  const request=useRef(0);
  const fail=error=>setNotice(hubServerMessage(error?.response?.data?.error?.message||hubMessage("Could not load or save. Please retry."), hubMessage("Could not load or save. Please retry.")));
  const open=async(append=false)=>{
    const generation=++directoryRequest.current;
    setDirectory(value=>({...value,busy:true}));setNotice('');
    const search=append?directory.applied:directory.search;
    try{const response=await getHubPostulanteAccounts({search,status:'active',limit:50,cursor:append?directory.page?.nextCursor:undefined});
      if(generation!==directoryRequest.current)return;
      setLearners(current=>append?[...new Map([...(current||[]),...(response.data.postulantes||[])].map(row=>[row.id,row])).values()]:response.data.postulantes||[]);
      setDirectory(value=>({...value,page:response.data.page,applied:search,busy:false,retrievedAt:new Date().toISOString()}));
    }catch(error){if(generation===directoryRequest.current){fail(error);setDirectory(value=>({...value,busy:false}));}}
  };
  const refresh=useCallback(async()=>{
    if(!learnerId)return;
    const current=++request.current;setBusy(true);
    try{
      const [n,e]=await Promise.all([getHubCoachingNotes(learnerId),getHubCoachingEvidence(learnerId)]);
      if(current!==request.current)return;
      setNotes(n.data.notes||[]);setCursor(n.data.nextCursor);setAttempts(e.data.attempts||[]);
      setReadError(false);setRetrievedAt(new Date().toISOString());
    }catch{if(current===request.current)setReadError(true);}
    finally{if(current===request.current)setBusy(false);}
  },[learnerId]);
  useEffect(()=>{
    let active=true;
    const generation=request;
    queueMicrotask(()=>{if(active)void refresh();});
    return()=>{active=false;generation.current++;};
  },[refresh,refreshToken]);
  const select=async id=>{
    if(id===learnerId)return;
    if(!await confirmLeave())return;
    request.current++;session.edit(id,blank);setLearnerId(id);setNotice('');
    setNotes([]);setAttempts([]);setCursor(null);setReadError(false);setRetrievedAt(null);
  };
  const more=async()=>{
    if(busy)return;
    const current=++request.current;setBusy(true);
    try{const result=(await getHubCoachingNotes(learnerId,cursor)).data;if(current!==request.current)return;setNotes(rows=>[...new Map([...rows,...result.notes].map(note=>[note.id,note])).values()]);setCursor(result.nextCursor);}
    catch{if(current===request.current)setReadError(true);}
    finally{if(current===request.current)setBusy(false);}
  };
  const update=key=>event=>session.update(learnerId,key,event.target.value);
  const edit=async note=>{
    if(!await confirmLeave())return;
    const latest=note.revisions[0];
    session.edit(learnerId,{noteId:note.id,attemptId:note.attempt_id||'',expectedRevision:latest.revision,body:latest.body,status:latest.status,verificationAttemptId:latest.verification_attempt_id||''});setNotice('');
  };
  const save=async event=>{
    event.preventDefault();
    const command=session.begin(learnerId);if(!command)return;
    setNotice('');
    try{
      const response=await saveHubCoachingNote(learnerId,command.payload);
      if(!response.data?.note?.id||!response.data?.revision?.revision)throw new Error('Missing write acknowledgement');
      if(!session.acknowledge(command))return;
      setNotice(hubMessage("Private note saved."));
      void refresh();
    }catch(error){session.fail(command,error);fail(error);}
  };
  const attemptOptions=attempts.map(attempt=><option key={attempt.id} value={attempt.id}>{attempt.id.slice(0,8)} · {t(attempt.status)} · {attempt.completed_at?new Date(attempt.completed_at).toLocaleString(locale==='es'?'es-PE':'en-US'):t("In progress")}</option>);
  return <section className="hub-workspace-panel">
    <h2>{t("Private coaching")}</h2>
    <p>{t("Versioned notes visible to TRAINER and RRHH. Coaching does not change assessment scores. Keep passwords and confidential credentials out of notes.")}</p>
    {!initialLearnerId&&<button type="button" disabled={directory.busy} onClick={()=>open()}>{t("Open coaching workspace")}</button>}
    {notice&&<p role="status">{t(notice)}</p>}
    {learnerId&&<><button type="button" disabled={busy} onClick={refresh}>{t(readError?'Retry coaching':'Update coaching')}</button>
      {busy&&<p role="status">{t('Loading…')}</p>}
      {readError&&<p role="alert">{t(retrievedAt?'Coaching history may be out of date. Retry to refresh it. Your draft is unchanged.':'Coaching history is unavailable. Retry to load notes and evidence. Your draft is unchanged.')}</p>}
      {retrievedAt&&<p>{t('Snapshot retrieved at {0}',[new Date(retrievedAt).toLocaleString(locale==='es'?'es-PE':'en-US')])}</p>}
    </>}
    {canEdit&&!navigationSupported&&<p role="alert">{t('Update your browser to edit coaching notes safely. Saved notes are still available to read.')}</p>}
    {saveStatus==='unknown'&&<p role="alert">{t('Save outcome is unknown. Retry the same save before editing or leaving.')}</p>}
    {saveStatus==='conflict'&&<p role="alert">{t('This note changed. Update coaching and review the latest revision before replacing your draft.')}</p>}
    {learners&&<HubDirectorySearch search={directory.search} onSearch={search=>setDirectory(value=>({...value,search}))} busy={directory.busy} onSubmit={()=>open()} onMore={()=>open(true)} page={directory.page} count={learners.length} retrievedAt={directory.retrievedAt} pending={directory.search!==directory.applied}/>}
    {learners&&<ul className="hub-coaching-directory">{learners.map(row=><li key={row.id}><strong>{row.displayName||row.display_name||row.username}</strong><span>{row.username||t('Username not recorded')}</span><button type="button" data-coaching-learner={row.id} disabled={saveLocked} onClick={()=>onOpenLearner?onOpenLearner(row.id,'coaching'):select(row.id)}>{t('Open coaching')}</button></li>)}</ul>}

    {learnerId&&canEdit&&navigationSupported&&<form onSubmit={save} className="hub-workspace-form"><fieldset disabled={saveLocked}>
      <h3>{form.noteId?(t("New revision")):(t("New note"))}</h3>
      <label>{t("Related attempt (optional)")}<select disabled={Boolean(form.noteId)} value={form.attemptId} onChange={update('attemptId')}><option value="">{t("General coaching")}</option>{attemptOptions}</select></label>
      <label>{t("Coaching note")}<textarea name="coachingNote" autoComplete="off" required maxLength={4000} rows={5} value={form.body} onChange={update('body')}/></label>
      <label>{t("Status")}<select value={form.status} onChange={update('status')}><option value="open">{t("Open")}</option><option value="practice_assigned">{t("Practice assigned")}</option><option value="verified">{t("Verified")}</option><option value="closed">{t("Closed")}</option></select></label>
      {form.status==='verified'&&<label>{t("Later completed attempt")}<select required value={form.verificationAttemptId} onChange={update('verificationAttemptId')}><option value="">{t("Choose verification evidence")}</option>{attemptOptions}</select></label>}

      {form.noteId&&<button type="button" onClick={async()=>{if(await confirmLeave())session.edit(learnerId,blank);}}>{t("Cancel editing")}</button>}
    </fieldset><button type="submit" disabled={saveStatus==='saving'||saveStatus==='conflict'}>{t(saveStatus==='saving'?'Saving…':saveStatus==='unknown'?'Retry same save':'Save private note')}</button></form>}
    {learnerId&&notes.length===0&&!busy&&!readError&&retrievedAt&&<p>{t("No saved coaching notes.")}</p>}
    <ul className="hub-version-list">{notes.map(note=>{const latest=note.revisions[0];return <li key={note.id}>
      <p><small>{t("Note")} {note.id.slice(0,8)}…{note.id.slice(-4)}</small></p><strong>{t(latest.status)}{t(" · v")}{latest.revision}</strong><p className="hub-note-body">{latest.body}</p><p><small>{new Date(latest.created_at).toLocaleString(locale==='es'?'es-PE':'en-US')} · {t("Minimum retention until")} {new Date(note.retention_until).toLocaleDateString(locale==='es'?'es-PE':'en-US')}</small></p>
      {note.attempt_id&&<p>{t("Attempt")}: {note.attempt_id}</p>}
      {latest.verification_attempt_id&&<p>{t("Verification evidence")}: {latest.verification_attempt_id}</p>}
      {canEdit&&navigationSupported&&<button type="button" disabled={saveLocked} onClick={()=>edit(note)}>{t("Add revision")}</button>}
      <details><summary>{t("Revision history")}</summary>{note.revisions.map(revision=><article key={revision.id}><strong>{t("v")}{revision.revision} · {t(revision.status)}</strong><p className="hub-note-body">{revision.body}</p><small>{new Date(revision.created_at).toLocaleString(locale==='es'?'es-PE':'en-US')}</small></article>)}</details>
    </li>;})}</ul>
    {cursor&&<button type="button" disabled={busy} onClick={more}>{t("Load more notes")}</button>}
    {learnerId&&<HubCoachingRetention key={learnerId} learnerId={learnerId} canEdit={canEdit} locale={locale} onDisposed={id=>{setNotes(current=>current.filter(note=>note.id!==id));if(session.getSnapshot().form.noteId===id)session.clear();}}/>}
    {learnerId&&<HubTrainingAssignments key={`training-${learnerId}`} learnerId={learnerId} canEdit={canEdit} attempts={attempts}/>}
  </section>;
}
