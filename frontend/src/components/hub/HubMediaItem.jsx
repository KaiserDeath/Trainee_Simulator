import {hubMessage,hubServerMessage} from '../../i18n/hubLocale';
import {useHubLocale} from '../../i18n/HubLocaleContext';
import {useEffect,useRef,useState} from 'react';
import {getHubMediaAccess} from '../../api/client';

export function HubMediaThumbnail({assetId,fallback}) {
  const target=useRef(null);
  const [image,setImage]=useState(null);

  useEffect(()=>{
    let mounted=true;
    let observer;
    const load=async()=>{
      try {
        const {data}=await getHubMediaAccess(assetId);
        if(mounted&&data.asset.mimeType.startsWith('image/'))setImage({assetId, url:data.url, alt:data.asset.altText});
      } catch {
        // Keep the default cover when a private image is unavailable.
      }
    };
    if(typeof IntersectionObserver==='function'){
      observer=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting)){
          observer.disconnect();
          void load();
        }
      },{rootMargin:'100px'});
      observer.observe(target.current);
    } else void load();
    return()=>{mounted=false;observer?.disconnect();};
  },[assetId]);

  return <div ref={target} className="hub-studio-cover">{image?.assetId===assetId?<img src={image.url} alt={image.alt||''} loading="lazy" onError={()=>setImage(null)}/>:fallback}</div>;
}

const captionLabels={en:'English captions',es:'Spanish captions'};

function CaptionTrack({caption,preferred,onError}) {
  const {t}=useHubLocale();
  const track=useRef(null);
  useEffect(()=>{
    const element=track.current;
    const url=URL.createObjectURL(new Blob([caption.vtt],{type:'text/vtt;charset=utf-8'}));
    element.src=url;
    return()=>URL.revokeObjectURL(url);
  },[caption.vtt]);
  return <track ref={track} kind="captions" srcLang={caption.locale} label={t(captionLabels[caption.locale])} default={preferred} onError={onError}/>;
}

export default function HubMediaItem(props){
  return <PrivateMediaItem key={props.assetId} {...props}/>;
}

function PrivateMediaItem({assetId,label='Open training asset'}){
  const {t,locale} = useHubLocale();
  const [data,setData]=useState(null);const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const position=useRef(0);
  const open=async()=>{setBusy(true);setNotice('');setData(null);try{setData((await getHubMediaAccess(assetId)).data);}catch(error){setNotice(hubServerMessage(error?.response?.data?.error?.message||hubMessage("This training asset could not be opened."), hubMessage("This training asset could not be opened.")));}finally{setBusy(false);}};
  return <section className="hub-media-item"><button type="button" disabled={busy} onClick={open}>{busy?t("Opening asset…"):data?t("Refresh private access"):label}</button>
    {notice&&<p role="status">{t(notice)}</p>}
    {data&&<><h4>{t(data.asset.title)}{t(" · v")}{data.asset.version}</h4>
      {data.asset.mimeType.startsWith('image/')&&<img src={data.url} alt={data.asset.altText} loading="lazy" onError={()=>setNotice(hubMessage("The image could not be displayed. Refresh access or open the file."))}/>}
      {data.asset.mimeType.startsWith('video/')&&<video controls preload="metadata" src={data.url} aria-label={t(data.asset.title)} onTimeUpdate={event=>{position.current=event.currentTarget.currentTime;}} onLoadedMetadata={event=>{if(position.current<event.currentTarget.duration)event.currentTarget.currentTime=position.current;}} onError={()=>setNotice(hubMessage("The video could not be played. Refresh access or open the file."))}>
        {(data.asset.captions||[]).filter(caption=>Object.hasOwn(captionLabels,caption.locale)&&typeof caption.vtt==='string').map(caption=><CaptionTrack key={caption.locale} caption={caption} preferred={caption.locale===locale}
          onError={()=>setNotice(hubMessage('Captions could not be loaded. Use the transcript or refresh access.'))}/>)}
      </video>}
      {data.asset.transcript&&<details className="hub-media-transcript"><summary>{t("Transcript")}</summary><p className="hub-note-body">{data.asset.transcript}</p></details>}
      <p><a href={data.url} target="_blank" rel="noopener noreferrer">{t("Open ")}{data.asset.fileName}{t(" in a new tab")}</a></p>
    </>}
  </section>;
}
