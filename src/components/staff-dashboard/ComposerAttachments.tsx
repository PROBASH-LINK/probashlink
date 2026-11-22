'use client';

import {useEffect,useRef,useState} from 'react';
import {Camera,FileText,ImagePlus,LocateFixed,MapPin,Mic,Paperclip,Play,Pause,Square,Trash2,X} from 'lucide-react';
import styles from './customer-chat.module.css';

export type AttachmentKind='image'|'document'|'audio'|'location';
export type LocationDraft={latitude:number;longitude:number;name?:string};
export type FileDraft={kind:'image'|'document'|'audio';file:File;url:string;durationSeconds?:number};
export type ComposerDraft=FileDraft|{kind:'location';location:LocationDraft};

export const IMAGE_TYPES=['image/jpeg','image/png','image/webp'];
export const DOCUMENT_TYPES=['application/pdf'];
export const MAX_IMAGE_BYTES=4_000_000;
export const MAX_DOCUMENT_BYTES=4_000_000;
export const MAX_AUDIO_BYTES=2_000_000;
export const MAX_VOICE_SECONDS=120;

const t=(language:'bn'|'en',bn:string,en:string)=>language==='bn'?bn:en;
export const formatBytes=(n:number)=>n>=1_000_000?(n/1_000_000).toFixed(1)+' MB':Math.max(1,Math.round(n/1000))+' KB';
export const formatSeconds=(s:number)=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
export const mapsLink=(l:{latitude:number;longitude:number})=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(l.latitude+','+l.longitude);

/** Picks the first MediaRecorder container the browser supports; the server sniffs the real bytes anyway. */
function recorderMime(){
  if(typeof MediaRecorder==='undefined')return '';
  for(const mime of ['audio/ogg;codecs=opus','audio/webm;codecs=opus','audio/webm','audio/mp4'])if(MediaRecorder.isTypeSupported(mime))return mime;
  return '';
}

/** Attachment tools for a chat composer: file/camera, location, voice note. Produces drafts; sending stays with the parent. */
export default function ComposerAttachments({language,disabled,draft,onDraft,allowLocation=true,allowVoice=true,allowDocument=true}:{
  language:'bn'|'en';disabled?:boolean;draft:ComposerDraft|null;onDraft:(draft:ComposerDraft|null)=>void;
  allowLocation?:boolean;allowVoice?:boolean;allowDocument?:boolean
}){
  const fileInput=useRef<HTMLInputElement>(null);
  const cameraInput=useRef<HTMLInputElement>(null);
  const [menu,setMenu]=useState<'none'|'attach'|'location'>('none');
  const [notice,setNotice]=useState('');
  const [manual,setManual]=useState({lat:'',lng:'',name:''});
  const [locating,setLocating]=useState(false);
  const [recording,setRecording]=useState<{recorder:MediaRecorder;stream:MediaStream;startedAt:number}|null>(null);
  const [elapsed,setElapsed]=useState(0);
  const chunks=useRef<Blob[]>([]);

  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),4000);return ()=>clearTimeout(id);},[notice]);
  useEffect(()=>{
    if(!recording)return;
    const id=setInterval(()=>{
      const seconds=(Date.now()-recording.startedAt)/1000;
      setElapsed(seconds);
      if(seconds>=MAX_VOICE_SECONDS)stopRecording(false);
    },250);
    return ()=>clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[recording]);
  useEffect(()=>()=>{if(draft&&'url' in draft)URL.revokeObjectURL(draft.url);},[draft]);

  const accept=(file:File)=>{
    const image=IMAGE_TYPES.includes(file.type),document=allowDocument&&DOCUMENT_TYPES.includes(file.type);
    if(!image&&!document){setNotice(t(language,'শুধু JPG, PNG, WebP বা PDF','Only JPG, PNG, WebP or PDF'));return;}
    const limit=image?MAX_IMAGE_BYTES:MAX_DOCUMENT_BYTES;
    if(file.size>limit){setNotice(t(language,'ফাইল সর্বোচ্চ ৪ MB','File must be at most 4 MB'));return;}
    onDraft({kind:image?'image':'document',file,url:URL.createObjectURL(file)});
    setMenu('none');
  };
  const useGps=()=>{
    if(!navigator.geolocation){setNotice(t(language,'এই ডিভাইসে লোকেশন নেই','Location is not available on this device'));return;}
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position=>{
      setLocating(false);
      const latitude=Number(position.coords.latitude.toFixed(6)),longitude=Number(position.coords.longitude.toFixed(6));
      // A (0,0) fix is a failed or emulated sensor, never an office in Bangladesh or the Gulf.
      if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||(Math.abs(latitude)<0.001&&Math.abs(longitude)<0.001)){setNotice(t(language,'সঠিক লোকেশন পাওয়া যায়নি, হাতে লিখুন','Could not get a real location, enter it manually'));return;}
      onDraft({kind:'location',location:{latitude,longitude}});
      setMenu('none');
    },()=>{setLocating(false);setNotice(t(language,'লোকেশন অনুমতি পাওয়া যায়নি','Location permission was not granted'));},{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
  };
  const useManual=()=>{
    const latitude=Number(manual.lat),longitude=Number(manual.lng);
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180){setNotice(t(language,'সঠিক অক্ষাংশ ও দ্রাঘিমাংশ দিন','Enter a valid latitude and longitude'));return;}
    onDraft({kind:'location',location:{latitude,longitude,name:manual.name.trim().slice(0,120)||undefined}});
    setMenu('none');
  };
  async function startRecording(){
    const mime=recorderMime();
    if(!mime||!navigator.mediaDevices?.getUserMedia){setNotice(t(language,'এই ব্রাউজারে ভয়েস রেকর্ড নেই','Voice recording is not supported in this browser'));return;}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const recorder=new MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:32000});
      chunks.current=[];
      recorder.ondataavailable=event=>{if(event.data.size)chunks.current.push(event.data);};
      recorder.start(500);
      setElapsed(0);
      setRecording({recorder,stream,startedAt:Date.now()});
    }catch{setNotice(t(language,'মাইক্রোফোন অনুমতি পাওয়া যায়নি','Microphone permission was not granted'));}
  }
  function stopRecording(cancel:boolean){
    const current=recording;
    if(!current)return;
    setRecording(null);
    current.recorder.onstop=()=>{
      current.stream.getTracks().forEach(track=>track.stop());
      const seconds=Math.min(MAX_VOICE_SECONDS,(Date.now()-current.startedAt)/1000);
      if(cancel||seconds<1||!chunks.current.length){chunks.current=[];return;}
      const type=current.recorder.mimeType.split(';')[0]||'audio/webm';
      const blob=new Blob(chunks.current,{type});
      chunks.current=[];
      if(blob.size>MAX_AUDIO_BYTES){setNotice(t(language,'ভয়েস সর্বোচ্চ ২ MB','Voice note must be at most 2 MB'));return;}
      const extension=type.includes('ogg')?'ogg':type.includes('mp4')?'m4a':'webm';
      const file=new File([blob],'voice-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+extension,{type});
      onDraft({kind:'audio',file,url:URL.createObjectURL(file),durationSeconds:Math.round(seconds)});
    };
    if(current.recorder.state!=='inactive')current.recorder.stop();else current.recorder.onstop?.(new Event('stop'));
  }

  return <div className={styles.tools}>
    <input ref={fileInput} type="file" className={styles.srOnly} accept={[...IMAGE_TYPES,...(allowDocument?DOCUMENT_TYPES:[])].join(',')} tabIndex={-1}
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)accept(file);}}/>
    <input ref={cameraInput} type="file" className={styles.srOnly} accept="image/*" capture="environment" tabIndex={-1}
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)accept(file);}}/>

    {recording
      ? <div className={styles.recording} role="status" aria-live="polite">
          <span className={styles.recDot} aria-hidden="true"/>
          <strong>{formatSeconds(elapsed)}</strong>
          <small>{t(language,'রেকর্ড হচ্ছে… সর্বোচ্চ ২ মিনিট','Recording… up to 2 minutes')}</small>
          <button type="button" className={styles.toolButton} onClick={()=>stopRecording(true)} aria-label={t(language,'বাতিল','Cancel')} title={t(language,'বাতিল','Cancel')}><Trash2 size={18} aria-hidden="true"/></button>
          <button type="button" className={`${styles.toolButton} ${styles.toolStop}`} onClick={()=>stopRecording(false)} aria-label={t(language,'রেকর্ড শেষ','Stop recording')} title={t(language,'রেকর্ড শেষ','Stop recording')}><Square size={16} aria-hidden="true"/></button>
        </div>
      : <>
        <button type="button" className={styles.toolButton} disabled={disabled} aria-expanded={menu==='attach'} aria-label={t(language,'ফাইল যোগ করুন','Add a file')} title={t(language,'ফাইল যোগ করুন','Add a file')} onClick={()=>setMenu(menu==='attach'?'none':'attach')}><Paperclip size={20} aria-hidden="true"/></button>
        {allowLocation&&<button type="button" className={styles.toolButton} disabled={disabled} aria-expanded={menu==='location'} aria-label={t(language,'লোকেশন পাঠান','Send location')} title={t(language,'লোকেশন পাঠান','Send location')} onClick={()=>setMenu(menu==='location'?'none':'location')}><MapPin size={20} aria-hidden="true"/></button>}
        {allowVoice&&<button type="button" className={styles.toolButton} disabled={disabled} aria-label={t(language,'ভয়েস রেকর্ড করুন','Record a voice note')} title={t(language,'ভয়েস রেকর্ড করুন','Record a voice note')} onClick={()=>void startRecording()}><Mic size={20} aria-hidden="true"/></button>}
      </>}

    {menu==='attach'&&<div className={styles.toolMenu} role="menu">
      <button type="button" role="menuitem" onClick={()=>fileInput.current?.click()}><ImagePlus size={18} aria-hidden="true"/>{t(language,'ছবি',' Photo')}</button>
      <button type="button" role="menuitem" onClick={()=>cameraInput.current?.click()}><Camera size={18} aria-hidden="true"/>{t(language,'ক্যামেরা','Camera')}</button>
      {allowDocument&&<button type="button" role="menuitem" onClick={()=>fileInput.current?.click()}><FileText size={18} aria-hidden="true"/>PDF</button>}
    </div>}
    {menu==='location'&&<div className={styles.toolMenu} role="menu">
      <button type="button" role="menuitem" disabled={locating} onClick={useGps}><LocateFixed size={18} aria-hidden="true"/>{locating?t(language,'খোঁজা হচ্ছে…','Locating…'):t(language,'আমার বর্তমান লোকেশন','My current location')}</button>
      <div className={styles.toolForm}>
        <input inputMode="decimal" placeholder={t(language,'অক্ষাংশ','Latitude')} value={manual.lat} onChange={event=>setManual({...manual,lat:event.target.value})} aria-label={t(language,'অক্ষাংশ','Latitude')}/>
        <input inputMode="decimal" placeholder={t(language,'দ্রাঘিমাংশ','Longitude')} value={manual.lng} onChange={event=>setManual({...manual,lng:event.target.value})} aria-label={t(language,'দ্রাঘিমাংশ','Longitude')}/>
        <input placeholder={t(language,'নাম (ঐচ্ছিক)','Name (optional)')} maxLength={120} value={manual.name} onChange={event=>setManual({...manual,name:event.target.value})} aria-label={t(language,'জায়গার নাম','Place name')}/>
        <button type="button" onClick={useManual}>{t(language,'যোগ করুন','Add')}</button>
      </div>
    </div>}
    {notice&&<p className={styles.toolNotice} role="status">{notice}</p>}
  </div>;
}

/** Preview strip shown above the composer while a draft waits to be sent. */
export function DraftPreview({language,draft,onRemove}:{language:'bn'|'en';draft:ComposerDraft;onRemove:()=>void}){
  return <div className={styles.draftPreview}>
    {draft.kind==='image'&&<img src={draft.url} alt="" className={styles.draftThumb}/>}
    {draft.kind==='document'&&<span className={styles.draftIcon}><FileText size={22} aria-hidden="true"/></span>}
    {draft.kind==='audio'&&<AudioPlayer src={draft.url} compact durationSeconds={draft.durationSeconds}/>}
    {draft.kind==='location'&&<span className={styles.draftIcon}><MapPin size={22} aria-hidden="true"/></span>}
    <div className={styles.threadText}>
      <strong>{draft.kind==='location'?(draft.location.name||t(language,'লোকেশন','Location')):draft.kind==='audio'?t(language,'ভয়েস মেসেজ','Voice note'):draft.file.name}</strong>
      <small>{draft.kind==='location'?draft.location.latitude+', '+draft.location.longitude:draft.kind==='audio'?formatSeconds(draft.durationSeconds??0):formatBytes(draft.file.size)}</small>
    </div>
    <button type="button" className={styles.toolButton} onClick={onRemove} aria-label={t(language,'বাদ দিন','Remove')} title={t(language,'বাদ দিন','Remove')}><X size={18} aria-hidden="true"/></button>
  </div>;
}

/** Small play/pause control for voice notes inside bubbles and the draft preview. */
export function AudioPlayer({src,durationSeconds,compact=false}:{src:string;durationSeconds?:number;compact?:boolean}){
  const audio=useRef<HTMLAudioElement>(null);
  const [playing,setPlaying]=useState(false);
  const [position,setPosition]=useState(0);
  const [length,setLength]=useState(durationSeconds??0);
  return <span className={styles.audioPlayer} data-compact={compact}>
    <audio ref={audio} src={src} preload="metadata"
      onLoadedMetadata={event=>{const value=event.currentTarget.duration;if(Number.isFinite(value)&&value>0)setLength(value);}}
      onTimeUpdate={event=>setPosition(event.currentTarget.currentTime)}
      onEnded={()=>{setPlaying(false);setPosition(0);}}/>
    <button type="button" onClick={()=>{const element=audio.current;if(!element)return;if(playing){element.pause();setPlaying(false);}else{void element.play().then(()=>setPlaying(true)).catch(()=>setPlaying(false));}}}
      aria-label={playing?'Pause':'Play'}>{playing?<Pause size={16} aria-hidden="true"/>:<Play size={16} aria-hidden="true"/>}</button>
    <span className={styles.audioTrack} aria-hidden="true"><i style={{width:length?Math.min(100,position/length*100)+'%':'0%'}}/></span>
    <small>{formatSeconds(playing?position:length)}</small>
  </span>;
}

/** Attachment card used inside message bubbles for images, PDFs, voice notes and locations. */
export function AttachmentView({language,kind,url,name,size,durationSeconds,location,onOpenImage}:{
  language:'bn'|'en';kind:AttachmentKind;url?:string|null;name?:string|null;size?:number|null;durationSeconds?:number|null;
  location?:LocationDraft|null;onOpenImage?:(url:string)=>void
}){
  if(kind==='image'&&url)return <button type="button" className={styles.imageBubble} onClick={()=>onOpenImage?.(url)} aria-label={t(language,'ছবি বড় করে দেখুন','Open image')}><img src={url} alt={name||''} loading="lazy"/></button>;
  if(kind==='audio'&&url)return <AudioPlayer src={url} durationSeconds={durationSeconds??undefined}/>;
  if(kind==='location'&&location)return <a className={styles.locationCard} href={mapsLink(location)} target="_blank" rel="noreferrer">
    <span className={styles.locationPin}><MapPin size={20} aria-hidden="true"/></span>
    <span className={styles.threadText}><strong>{location.name||t(language,'লোকেশন','Location')}</strong><small>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)} · {t(language,'ম্যাপে খুলুন','Open in Maps')}</small></span>
  </a>;
  return <a className={styles.attachment} href={url??undefined} download target="_blank" rel="noreferrer">
    <FileText size={16} aria-hidden="true"/><span>{name||t(language,'নথি','Document')}</span><em>{size?formatBytes(size):'PDF'}</em>
  </a>;
}
