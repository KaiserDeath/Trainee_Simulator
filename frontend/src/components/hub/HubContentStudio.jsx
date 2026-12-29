import {hubServerMessage} from '../../i18n/hubLocale';
import {hubMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import { useRef, useState } from 'react';
import { useHubResource } from './useHubResource';
import { getHubWorkspaceCatalog,getHubInstructionVersions,createHubInstruction,submitHubContentVersion,reviewHubContentVersion,getHubMediaLibrary } from '../../api/client';
import HubMediaItem from './HubMediaItem';
import HubTranslationEditor from './HubTranslationEditor';

const fields = ['summary','body','paragraphs','learningObjectives','keyPoints','topics','steps','sections','items','prompts','instructions','introduction','statement','mediaAssetIds'];
const message = error => error?.response?.data?.error?.message || 'Content could not be loaded or saved. Please retry.';
const textLines = value => value.split('\n').map(line => line.trim()).filter(Boolean);

function BalanceVersionPreview({ instruction }) {
  const { t } = useHubLocale();
  const groups = [
    { heading: 'Learning objectives', items: instruction?.learningObjectives },
    { heading: 'Readiness checklist', items: instruction?.keyPoints },
  ];
  return groups.filter(({ items }) => Array.isArray(items) && items.length).map(({ heading, items }) => (
    <section key={heading}>
      <h4>{t(heading)}</h4>
      <ul lang="en">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    </section>
  ));
}

export default function HubContentStudio({ canEdit, catalogResource: provided, onlyCourseId }) {
  const {t} = useHubLocale();

  const ownCatalog = useHubResource('hub-course-catalog', getHubWorkspaceCatalog, !provided);
  const catalogResource = provided || ownCatalog;
  const catalog = catalogResource.data;
  const [query,setQuery]=useState('');
  const [courseId,setCourseId]=useState(onlyCourseId || '');
  const [selected,setSelected]=useState(null);
  const [versions,setVersions]=useState([]);
  const [form,setForm]=useState({title:'',summary:'',paragraphs:'',learningObjectives:'',keyPoints:'',items:'',rationale:'',mediaAssetIds:[]});
  const [mediaAssets,setMediaAssets]=useState(null);
  const [reviewReason,setReviewReason]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const selection=useRef(0);

  const choose=async(id)=>{
    const request=++selection.current;
    const activity=catalog?.activities?.find(row=>row.id===id);
    setSelected(activity||null);setVersions([]);setNotice('');setReviewReason('');setMediaAssets(null);
    if(!activity)return;
    setForm({title:activity.title,summary:activity.content?.summary||'',paragraphs:(activity.content?.paragraphs||[]).join('\n\n'),learningObjectives:Array.isArray(activity.content?.learningObjectives) ? activity.content.learningObjectives.join('\n') : '',keyPoints:(activity.content?.keyPoints||[]).join('\n'),items:(activity.content?.items||[]).map(item=>typeof item==='string'?item:item.label).join('\n'),rationale:'',mediaAssetIds:activity.content?.mediaAssetIds||[]});
    if(canEdit){
      setBusy(true);
      try {const response=await getHubInstructionVersions(id);if(request===selection.current)setVersions(response.data.versions.sort((a,b)=>b.version_number-a.version_number));}
      catch(error){if(request===selection.current)setNotice(hubServerMessage(message(error)));}
      finally{if(request===selection.current)setBusy(false);}
    }
  };
  const refreshVersions=async()=>setVersions((await getHubInstructionVersions(selected.id)).data.versions.sort((a,b)=>b.version_number-a.version_number));
  const isBalanceLab = selected?.activity_type === 'focused_practice' && selected.content?.surface === 'balance';
  const save=async(event)=>{
    event.preventDefault();setBusy(true);setNotice('');
    try{
      const instruction=Object.fromEntries(Object.entries(selected.content||{}).filter(([key])=>fields.includes(key)));
      Object.assign(instruction,{summary:form.summary,paragraphs:form.paragraphs.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean),keyPoints:textLines(form.keyPoints),mediaAssetIds:form.mediaAssetIds});
      if(isBalanceLab)instruction.learningObjectives=textLines(form.learningObjectives);
      if(selected.activity_type==='checklist')instruction.items=form.items.split('\n').map(x=>x.trim()).filter(Boolean).map((label,index)=>({id:`item-${index}`,label}));
      await createHubInstruction(selected.id,{title:form.title,instruction,changeRationale:form.rationale});
      await refreshVersions();setNotice(hubMessage("Draft created. Submit it for review."));
    }catch(error){setNotice(hubServerMessage(message(error)));}finally{setBusy(false);}
  };
  const transition=async(version,decision)=>{
    setBusy(true);setNotice('');
    try{
      if(decision==='submit')await submitHubContentVersion(version.id);
      else await reviewHubContentVersion(version.id,{decision,rationale:reviewReason});
      await refreshVersions();setNotice(hubMessage("Publication state updated."));
      if(decision==='approve')await catalogResource.refresh();
    }catch(error){setNotice(hubServerMessage(message(error)));}finally{setBusy(false);}
  };
  const update=key=>event=>setForm(current=>({...current,[key]:event.target.value}));
  const loadMedia=async()=>{const request=selection.current;setBusy(true);try{const response=await getHubMediaLibrary();if(request===selection.current)setMediaAssets(response.data.assets.filter(asset=>asset.status==='published'));}catch(error){setNotice(hubServerMessage(message(error)));}finally{if(request===selection.current)setBusy(false);}};
  return <section className="hub-workspace-panel">
    {catalogResource.busy&&!catalog&&<p role="status">{t('Loading courses…')}</p>}
    {catalogResource.error&&<p role="alert">{t('Courses could not be loaded.')} <button type="button" onClick={catalogResource.refresh}>{t('Retry')}</button></p>}
    {catalog&&!onlyCourseId&&<><label>{t('Search courses')}<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <div className="hub-course-grid">{(catalog.courses||[]).filter(course=>t(course.title).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).map(course=>{
        const modules=(catalog.modules||[]).filter(module=>module.course_id===course.id);
        return <article className="hub-home-card" key={course.id}><h2>{t(course.title)}</h2><p>{t('{0} modules',[modules.length])}</p>
          <button type="button" className="hub-secondary-button" aria-pressed={courseId===course.id} onClick={()=>{setCourseId(course.id);void choose('');}}>{t(canEdit?'Edit lessons':'View lessons')}</button>
        </article>;
      })}</div></>}
    {notice&&<p role="status">{t(notice)}</p>}
    {catalog&&courseId&&<label>{t("Activity")}<select value={selected?.id||''} disabled={busy} onChange={event=>choose(event.target.value)}>
      <option value="">{t("Choose an activity")}</option>
      {(catalog.activities||[]).filter(activity=>(catalog.modules||[]).some(module=>module.id===activity.module_id&&module.course_id===courseId)).sort((a,b)=>a.title.localeCompare(b.title)).map(row=><option key={row.id} value={row.id}>{t(catalog.modules?.find(module=>module.id===row.module_id)?.title)} / {t(row.title)}</option>)}
    </select></label>}
    {selected&&<p>{t('The editable source is in English. Display translations are versioned separately.')}</p>}
    {selected&&<form onSubmit={save} className="hub-workspace-form">
      <fieldset disabled={busy||!canEdit}>
        <label>{t("Lesson title")}<input value={form.title} onChange={update('title')} maxLength={200} required/></label>
        <label>{t("Summary")}<textarea value={form.summary} onChange={update('summary')} maxLength={12000}/></label>
        <label>{t("Lesson text (blank line between paragraphs)")}<textarea rows={7} value={form.paragraphs} onChange={update('paragraphs')}/></label>
        {isBalanceLab&&<label>{t('Learning objectives (one per line)')}<textarea rows={3} value={form.learningObjectives} onChange={update('learningObjectives')}/></label>}
        <label>{t(isBalanceLab ? 'Readiness checks (one per line)' : 'Key points (one per line)')}<textarea rows={4} value={form.keyPoints} onChange={update('keyPoints')}/></label>
        {canEdit&&<><button type="button" onClick={loadMedia}>{t("Choose published training assets")}</button><p>{form.mediaAssetIds.length}{t(" training assets attached.")}</p>
          {mediaAssets?.map(asset=><label key={asset.id}><input type="checkbox" checked={form.mediaAssetIds.includes(asset.id)} onChange={event=>setForm(current=>({...current,mediaAssetIds:event.target.checked?[...current.mediaAssetIds,asset.id]:current.mediaAssetIds.filter(id=>id!==asset.id)}))}/>{asset.title}{t(" · v")}{asset.version}</label>)}
          {form.mediaAssetIds.length>0&&<button type="button" onClick={()=>setForm(current=>({...current,mediaAssetIds:[]}))}>{t("Remove all attached assets")}</button>}</>}
        {selected.activity_type==='checklist'&&<label>{t("Checklist (one item per line)")}<textarea value={form.items} onChange={update('items')}/></label>}
        {canEdit&&<><label>{t("Reason for change")}<input required value={form.rationale} onChange={update('rationale')} maxLength={2000}/></label><button type="submit">{t("Create new draft")}</button></>}
      </fieldset>
      {!canEdit&&<p>{t("Read-only preview. ADMIN manages content versions and publication.")}</p>}
    </form>}
    {canEdit&&selected&&<div>
      <HubTranslationEditor key={selected.id} activityId={selected.id} versions={versions} onSaved={refreshVersions}/>
      <p>{t('Publish the independently reviewed Spanish companion before its matching English version. Preparing the next translation keeps the current lesson available.')}</p>
      <button type="button" disabled={busy} onClick={async()=>{setBusy(true);try{await refreshVersions();}catch(error){setNotice(hubServerMessage(message(error)));}finally{setBusy(false);}}}>{t('Refresh versions')}</button>
      <label>{t("Review rationale")}<input value={reviewReason} onChange={event=>setReviewReason(event.target.value)} maxLength={2000}/></label>
      <ul className="hub-version-list">{versions.map(version=><li key={version.id}>
        <strong>{t(version.locale==='es'?'Spanish translation':'English source')} · {t("v")}{version.version_number} · {t(version.status)}</strong><p>{version.change_rationale}</p>
        <details><summary>{t("Preview version")}</summary>{version.content.displayTranslation?<><p>{t('English source v{0}',[versions.find(source=>source.id===version.content.displayTranslation.sourceVersionId)?.version_number||'—'])}</p>{Object.entries(version.content.displayTranslation.es||{}).map(([english,spanish])=><div className="hub-translation-entry" key={english}><p lang="en">{english}</p><p lang="es">{spanish}</p></div>)}</>:<><p lang="en">{version.content.title}</p><p lang="en">{version.content.instruction?.summary}</p>{(version.content.instruction?.paragraphs||[]).map((p,i)=><p lang="en" key={i}>{p}</p>)}{isBalanceLab&&<BalanceVersionPreview instruction={version.content.instruction}/>}{(version.content.instruction?.mediaAssetIds||[]).map(id=><HubMediaItem key={id} assetId={id}/>)}</>}</details>
        {version.status==='draft'&&<button type="button" disabled={busy} onClick={()=>transition(version,'submit')}>{t("Submit for review")}</button>}
        {version.status==='pending_review'&&<><button type="button" disabled={busy||!reviewReason.trim()} onClick={()=>transition(version,'approve')}>{t("Approve publication")}</button><button type="button" disabled={busy||!reviewReason.trim()} onClick={()=>transition(version,'reject')}>{t("Reject")}</button></>}
      </li>)}</ul>
    </div>}
  </section>;
}
