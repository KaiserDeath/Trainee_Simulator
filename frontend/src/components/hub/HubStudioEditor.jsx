import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getHubMediaLibrary, runHubStudioCommand } from '../../api/client';
import { useHubLocale } from '../../i18n/HubLocaleContext';
import HubMediaItem from './HubMediaItem';
import HubStudioLessonText from './HubStudioLessonText';
import HubStudioAudience, { HubStudioAudienceSummary } from './HubStudioAudience';
import { emptyStudioAudience, studioError } from './studioDraftUi';
import { useHubResource } from './useHubResource';

const newModule = (title) => ({ id: crypto.randomUUID(), title, titleEs: '', lessons: [] });
const newLesson = title => ({ id: crypto.randomUUID(), title, titleEs: '', body: '', bodyEs: '', assetId: null, required: true,
  question: '', questionEs: '', options: [], optionsEs: [], answer: null });

function reorder(items, from, to) {
  if (to < 0 || to >= items.length || from < 0 || from >= items.length || from === to) return items;
  const result = [...items];
  result.splice(to, 0, result.splice(from, 1)[0]);
  return result;
}

function HubStudioPreview({ document, language = 'en', showAnswerKey = false }) {
  const { t } = useHubLocale();
  const localized = (record, key) => language === 'es' ? record[key + 'Es'] : record[key];
  return <article className="hub-home-card hub-studio-preview">
    <h2>{localized(document,'title')}</h2><p>{localized(document,'description')}</p>
    {document.modules.map(module => <section key={module.id}>
      <h3>{localized(module,'title')}</h3>
      {module.lessons.map(lesson => <article key={lesson.id}>
        <h4>{localized(lesson,'title')}</h4>
        <HubStudioLessonText text={localized(lesson,'body')}/>
        {lesson.assetId && <HubMediaItem assetId={lesson.assetId}/>}
        {localized(lesson,'question') && <><p>{localized(lesson,'question')}</p><ul>{localized(lesson,'options').map((option,index) => <li key={index}>{option}{showAnswerKey && lesson.answer === index && <> — <strong>{t('Correct answer')}</strong></>}</li>)}</ul></>}
      </article>)}
    </section>)}
  </article>;
}

export default function HubStudioEditor({ course, language, setLanguage, flushRef, onExit, onReload, onUpdate }) {
  const { t } = useHubLocale();
  const [document, setDocument] = useState(course.document);
  const [audience, setAudience] = useState(course.audience || emptyStudioAudience);
  const [tab, setTab] = useState('build');
  const [preview, setPreview] = useState(false);
  const feedbackHintId = useId();
  const [selected, setSelected] = useState(null);
  const [reviewerId, setReviewer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [submitError, setSubmitError] = useState(null);
  const errorSummary = useRef(null);
  const correctionFocus = useRef(false);
  const buildEditor = useRef(null);
  const [saveState, setSaveState] = useState('saved');
  const [savedSnapshot,setSavedSnapshot] = useState(() => JSON.stringify({document:course.document,audience:course.audience||emptyStudioAudience}));
  const [showAssets, setShowAssets] = useState(false);
  const readonly = course.draftStatus !== 'draft';
  const assetResource = useHubResource('hub-studio-assets', getHubMediaLibrary, showAssets);
  const revision = useRef(course.revision);
  const lastSaved = useRef(JSON.stringify({ document: course.document, audience: course.audience || emptyStudioAudience }));
  const pending = useRef(null);
  const drag = useRef(null);
  const lessonInput = useRef(null);
  const snapshot = JSON.stringify({ document, audience });
  const dirty = snapshot !== savedSnapshot;
  const currentSubmitError = submitError?.snapshot === undefined || submitError.snapshot === snapshot
    ? submitError : null;


  const persist = useCallback(async () => {
    if (readonly) return true;
    if (pending.current && !await pending.current) return false;
    if (snapshot === lastSaved.current) return true;
    const save = async () => {
      setSaveState('saving');
      try {
        const { data } = await runHubStudioCommand(course.id, {
          command: 'save', releaseId: course.releaseId, revision: revision.current, ...JSON.parse(snapshot),
        });
        revision.current = data.revision;
        lastSaved.current = snapshot;
        setSavedSnapshot(snapshot);
        setSaveState('saved');
        setNotice('');
        setSubmitError(current => current?.saveFailed ? null : current);
        return true;
      } catch (error) {
        setSaveState(error.response?.status === 409 ? 'conflict' : 'failed');
        setNotice(studioError(error, t));
        return false;
      } finally {
        pending.current = null;
      }
    };
    pending.current = save();
    return pending.current;
  }, [course.id, course.releaseId, readonly, snapshot, t]);

  useEffect(() => {
    flushRef.current = persist;
    return () => { flushRef.current = null; };
  },[flushRef,persist]);

  useEffect(() => {
    if (!dirty || readonly || saveState === 'saving' || saveState === 'failed' || saveState === 'conflict') return;
    const timer = window.setTimeout(() => void persist(), 600);
    return () => window.clearTimeout(timer);
  }, [dirty, persist, readonly, saveState]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!currentSubmitError) return;
    errorSummary.current?.focus({ preventScroll: true });
    errorSummary.current?.scrollIntoView({ block: 'center' });
  }, [currentSubmitError]);

  useEffect(() => {
    if (tab !== 'build' || !correctionFocus.current) return;
    correctionFocus.current = false;
    buildEditor.current?.focus();
  }, [tab]);

  function returnToEditor() {
    correctionFocus.current = true;
    setLanguage(currentSubmitError.error?.response?.data?.error?.message ===
      'Complete the Spanish text before submitting a bilingual course.' ? 'es' : 'en');
    setSubmitError(null);
    setTab('build');
  }

  async function transition(command) {
    setBusy(true);
    setNotice('');
    setSubmitError(null);
    try {
      if (!await persist()) {
        if (command === 'submit') setSubmitError({ saveFailed: true });
        return;
      }
      const { data } = await runHubStudioCommand(course.id, {
        command, releaseId: course.releaseId, revision: revision.current, document, note, reviewerId,
      });
      await onUpdate(data);
    } catch (error) {
      if (command === 'submit') {
        const isValidationError = error.response?.status === 400;
        setSubmitError({ error, ...(isValidationError ? { snapshot } : {}) });
      } else setNotice(studioError(error, t));
    } finally {
      setBusy(false);
    }
  }

  function updateModule(id, update) {
    setDocument(current => ({ ...current, modules: current.modules.map(module => module.id === id ? { ...module, ...update } : module) }));
  }
  function updateLesson(module, id, update) {
    updateModule(module.id, { lessons: module.lessons.map(lesson => lesson.id === id ? { ...lesson, ...update } : lesson) });
  }
  function moveModule(from, to) {
    setDocument(current => ({ ...current, modules: reorder(current.modules, from, to) }));
  }
  const module = document.modules.find(value => value.id === selected?.moduleId) || document.modules[0];
  const lesson = module?.lessons.find(value => value.id === selected?.lessonId);
  const localKey = key => language === 'es' ? key + 'Es' : key;
  const images = (assetResource.data?.assets||[]).filter(asset=>asset.status==='published'&&asset.mime_type?.startsWith('image/'));
  function formatText(format) {
    const input = lessonInput.current;
    if (!input || !lesson) return;
    const selectedText = input.value.slice(input.selectionStart,input.selectionEnd);
    const formatted = format === 'bold' ? '**'+(selectedText||t('Bold text'))+'**'
      : '\n\n'+(format==='list'?'- ':'## ')+(selectedText||t(format==='list'?'List item':'Heading'))+'\n\n';
    updateLesson(module,lesson.id,{[localKey('body')]:input.value.slice(0,input.selectionStart)+formatted+input.value.slice(input.selectionEnd)});
    input.focus();
  }

  const languageControl = document.bilingual && <label>{t('Course content language')}<select value={language} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="es">Español</option></select></label>;

  return <section aria-label={t('Course editor')} className="hub-studio-editor">
    <header className="hub-studio-toolbar">
      <button type="button" className="hub-secondary-button" onClick={async () => { if (await persist()) await onExit(); }}>{t('Back to courses')}</button>
      <span role="status">{readonly ? t(course.draftStatus === 'pending_review' ? 'In review' : 'Live') : t(saveState === 'conflict' ? 'Draft changed elsewhere' : saveState === 'failed' ? 'Could not save' : dirty || saveState === 'saving' ? 'Saving…' : 'Saved')}</span>
      {saveState === 'failed' && <button type="button" onClick={persist}>{t('Retry')}</button>}
      {saveState === 'conflict' && <details><summary>{t('Review draft conflict')}</summary><p>{t('Copy your edits before opening the latest draft.')}</p><button type="button" onClick={onReload}>{t('Open latest draft')}</button></details>}
      {!readonly && <button type="button" className="hub-secondary-button" aria-pressed={preview} onClick={() => setPreview(value => !value)}>{t('Preview as learner')}</button>}
    </header>
    {course.reviewNote && <p className="hub-inline-notice">{t('Reviewer feedback')}<br/>{course.reviewNote}</p>}
    {notice && !currentSubmitError?.saveFailed && <p role="alert">{notice}</p>}
    {!readonly && <div className="hub-studio-tabs" aria-label={t('Course editor')}>
      <button type="button" aria-pressed={tab === 'build'} onClick={() => { setTab('build'); setPreview(false); setSubmitError(null); }}>{t('Build')}</button>
      <button type="button" aria-pressed={tab === 'publish'} onClick={() => { setTab('publish'); setPreview(false); }}>{t('Review and submit')}</button>
    </div>}
    {(preview || readonly) && <section aria-label={t('Course preview')}>
      {readonly && <p>{t('Course preview')}</p>}
      {languageControl}
      <HubStudioPreview document={document} language={language} showAnswerKey={course.draftStatus==='pending_review' && course.canApprove}/>
    </section>}
    {!readonly && !preview && tab === 'build' && <div className="hub-studio-builder">
      <div className="hub-studio-outline">
        <h2>{t('Course outline')}</h2>
        {document.modules.map((item,index) => <div key={item.id} className="hub-studio-outline-module" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const source=drag.current;if(source?.kind==='module')moveModule(source.index,index);drag.current=null;}}>
          <button type="button" draggable onDragStart={()=>{drag.current={kind:'module',index};}} onClick={()=>setSelected({moduleId:item.id})}>{item[localKey('title')] || t('Untitled module')}</button>
          <div className="hub-studio-reorder">
            <button type="button" aria-label={t('Move module up')} disabled={!index} onClick={()=>moveModule(index,index-1)}>↑</button>
            <button type="button" aria-label={t('Move module down')} disabled={index===document.modules.length-1} onClick={()=>moveModule(index,index+1)}>↓</button>
          </div>
          {item.lessons.map((child,lessonIndex)=><div className="hub-studio-outline-lesson" key={child.id} onDragOver={event=>{event.stopPropagation();event.preventDefault();}} onDrop={event=>{event.preventDefault();event.stopPropagation();const source=drag.current;if(source?.kind==='lesson'&&source.moduleId===item.id)updateModule(item.id,{lessons:reorder(item.lessons,source.index,lessonIndex)});drag.current=null;}}>
            <button type="button" draggable onDragStart={event=>{event.stopPropagation();drag.current={kind:'lesson',moduleId:item.id,index:lessonIndex};}} aria-pressed={lesson?.id===child.id} onClick={()=>setSelected({moduleId:item.id,lessonId:child.id})}>{child[localKey('title')] || t('Untitled lesson')}</button>
            <button type="button" aria-label={t('Move lesson up')} disabled={!lessonIndex} onClick={()=>updateModule(item.id,{lessons:reorder(item.lessons,lessonIndex,lessonIndex-1)})}>↑</button>
            <button type="button" aria-label={t('Move lesson down')} disabled={lessonIndex===item.lessons.length-1} onClick={()=>updateModule(item.id,{lessons:reorder(item.lessons,lessonIndex,lessonIndex+1)})}>↓</button>
          </div>)}
          <button type="button" className="hub-secondary-button" onClick={()=>{const next=newLesson(t('Untitled lesson'));updateModule(item.id,{lessons:[...item.lessons,next]});setSelected({moduleId:item.id,lessonId:next.id});}}>{t('Add lesson')}</button>
        </div>)}
        <button type="button" className="hub-secondary-button" onClick={()=>{const next=newModule(t('Untitled module'));setDocument({...document,modules:[...document.modules,next]});setSelected({moduleId:next.id});}}>{t('Add module')}</button>
      </div>
      <div className="hub-studio-canvas" ref={buildEditor} tabIndex={-1} aria-label={t('Course editor')}>
        <label className="hub-studio-checkbox"><input type="checkbox" checked={document.bilingual} onChange={event=>{setDocument({...document,bilingual:event.target.checked});if(!event.target.checked)setLanguage('en');}}/>{t('Include Spanish')}</label>
        {languageControl}
        <label>{t('Course title')}<input value={document[localKey('title')]} maxLength={200} onChange={event=>setDocument({...document,[localKey('title')]:event.target.value})}/></label>
        <label>{t('Description')}<textarea value={document[localKey('description')]} maxLength={1000} onChange={event=>setDocument({...document,[localKey('description')]:event.target.value})}/></label>
        <label>{t('Estimated minutes')}<input type="number" min={1} max={10000} value={document.minutes??''} onChange={event=>setDocument({...document,minutes:event.target.value?Number(event.target.value):null})}/></label>
        {!showAssets&&<button type="button" className="hub-secondary-button" onClick={()=>setShowAssets(true)}>{t('Choose cover image')}</button>}
        {showAssets&&<label>{t('Cover image')}<select value={document.coverAssetId||''} onChange={event=>setDocument({...document,coverAssetId:event.target.value||null})}><option value="">{t('Choose an asset')}</option>{images.map(asset=><option key={asset.id} value={asset.id}>{asset.title}</option>)}</select></label>}
        {module && <label>{t('Module title')}<input value={module[localKey('title')]} maxLength={200} onChange={event=>updateModule(module.id,{[localKey('title')]:event.target.value})}/></label>}
        {lesson && <>
          <label>{t('Lesson title')}<input value={lesson[localKey('title')]} maxLength={200} onChange={event=>updateLesson(module,lesson.id,{[localKey('title')]:event.target.value})}/></label>
          <div className="hub-studio-tabs" aria-label={t('Text formatting')}><button type="button" onClick={()=>formatText('bold')}>{t('Bold')}</button><button type="button" onClick={()=>formatText('heading')}>{t('Heading')}</button><button type="button" onClick={()=>formatText('list')}>{t('List')}</button></div>
          <label>{t('Lesson text')}<textarea ref={lessonInput} rows={8} value={lesson[localKey('body')]} maxLength={12000} onChange={event=>updateLesson(module,lesson.id,{[localKey('body')]:event.target.value})}/></label>
          <label className="hub-studio-checkbox"><input type="checkbox" checked={lesson.required} onChange={event=>updateLesson(module,lesson.id,{required:event.target.checked})}/>{t('Required lesson')}</label>
          <button type="button" className="hub-secondary-button" onClick={()=>setShowAssets(value=>!value)}>{t('Choose published training assets')}</button>
          {showAssets && <label>{t('Training asset')}<select value={lesson.assetId||''} onChange={event=>updateLesson(module,lesson.id,{assetId:event.target.value||null})}><option value="">{t('Choose an asset')}</option>{(assetResource.data?.assets||[]).filter(asset=>asset.status==='published').map(asset=><option key={asset.id} value={asset.id}>{asset.title}</option>)}</select></label>}
          {lesson.assetId && <HubMediaItem assetId={lesson.assetId}/>}
          <label>{t('Knowledge check question')}<input value={lesson[localKey('question')]} maxLength={500} onChange={event=>updateLesson(module,lesson.id,{[localKey('question')]:event.target.value})}/></label>
          {(lesson.question || lesson.questionEs) && <div>{[0,1].map(index=><label key={index}>{t('Answer {0}',[index+1])}<input value={lesson[localKey('options')][index]||''} maxLength={200} onChange={event=>{const key=localKey('options');const values=[lesson[key][0]||'',lesson[key][1]||''];values[index]=event.target.value;updateLesson(module,lesson.id,{[key]:values});}}/></label>)}
            <label>{t('Correct answer')}<select value={lesson.answer??''} onChange={event=>updateLesson(module,lesson.id,{answer:event.target.value===''?null:Number(event.target.value)})}><option value="">{t('Choose the correct answer')}</option><option value="0">{t('Answer {0}',[1])}</option><option value="1">{t('Answer {0}',[2])}</option></select></label></div>}
          <button type="button" className="hub-secondary-button" onClick={()=>{if(!window.confirm(t('Remove this lesson from the draft?')))return;updateModule(module.id,{lessons:module.lessons.filter(item=>item.id!==lesson.id)});setSelected({moduleId:module.id});}}>{t('Remove lesson')}</button>
        </>}
        {module&&!lesson&&<button type="button" className="hub-secondary-button" onClick={()=>{if(!window.confirm(t('Remove this module and its lessons from the draft?')))return;setDocument({...document,modules:document.modules.filter(item=>item.id!==module.id)});setSelected(null);}}>{t('Remove module')}</button>}
      </div>
    </div>}
    {!readonly&&!preview&&tab==='publish'&&<div className="hub-studio-publish">
      <h2>{t('Review and submit')}</h2>
      <HubStudioAudience value={audience} onChange={setAudience} disabled={busy}/>
      <p>{t('{0} modules',[document.modules.length])} · {t(document.bilingual?'English and Spanish':'English')}</p>
      <label>{t('Reviewer (optional)')}<select value={reviewerId} onChange={event=>setReviewer(event.target.value)}><option value="">{t('Any eligible administrator')}</option>{(course.reviewers||[]).map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      {course.reviewers?.length===0&&<p role="status">{t('No reviewer is currently available. Your course can wait in the review queue.')}</p>}
      {currentSubmitError && <div className="hub-inline-notice" ref={errorSummary} tabIndex={-1} role="alert">
        <p>{currentSubmitError.saveFailed ? notice : studioError(currentSubmitError.error, t)}</p>
        {!currentSubmitError.saveFailed && currentSubmitError.error?.response?.data?.error?.code === 'HUB_STUDIO_INVALID' &&
          <button type="button" className="hub-secondary-button" onClick={returnToEditor}>{t('Return to course content')}</button>}
      </div>}
      <button type="button" className="hub-primary-button" disabled={busy||saveState==='conflict'} onClick={()=>transition('submit')}>{t('Submit for approval')}</button>
    </div>}
    {course.draftStatus==='pending_review'&&course.canApprove&&<div className="hub-studio-publish">
      <HubStudioAudienceSummary audience={course.audience}/>
      <label>{t('Feedback for the author')}<textarea aria-describedby={feedbackHintId} value={note} onChange={event=>setNote(event.target.value)} maxLength={2000}/></label>
      <p id={feedbackHintId}>{t('Feedback is required to request changes.')}</p>
      <button type="button" className="hub-primary-button" disabled={busy} onClick={()=>transition('approve')}>{t('Approve and publish')}</button>
      <button type="button" className="hub-secondary-button" disabled={busy||!note.trim()} onClick={()=>transition('changes')}>{t('Request changes')}</button>
    </div>}
  </section>;
}
