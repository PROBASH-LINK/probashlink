'use client';
import {useEffect,useEffectEvent,useRef,useState} from 'react';
import {Camera,FileText,ImagePlus,MapPin,StickyNote,X,Trash2,Send,Loader2,Bot,CheckCircle2,ExternalLink} from 'lucide-react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
const LocationPicker=dynamic(()=>import('./LocationPicker').then(m=>m.LocationPicker),{ssr:false,loading:()=> <p role="status">Loading map…</p>});
const CameraCapture=dynamic(()=>import('./CameraCapture').then(m=>m.CameraCapture),{ssr:false,loading:()=> <p role="status">Opening camera…</p>});
import {deliverAttachment,AttachmentDeliveryError,type AttachmentAttempt} from '@/lib/live-chat/attachment-delivery';
import {deliverWebsiteVoice,WebsiteVoiceDeliveryError,type WebsiteVoiceAttempt} from '@/lib/live-chat/website-voice-delivery';
import type {CompanyId} from '@/lib/companies/catalog';
import {deliverLocation,deliverMessengerLocation,type LocationAttempt,type LocationSelection} from '@/lib/live-chat/location-delivery';
import {prepareVoiceFile} from '@/lib/live-chat/voice-note';
import {useConnectivity} from '@/lib/live-chat/use-connectivity';
import {isDefiniteSendRejection} from '@/lib/live-chat/send-outcome';
import {attachmentType} from '@/lib/live-chat/composer-tools';
import {attachmentFileSize} from '@/lib/live-chat/camera-capture';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
import mediaStyles from './ComposerTools.module.css';
import {AudioMessage} from './AudioMessage';

type Props={deliveryFetch?:typeof fetch;websiteVoice?:{company:CompanyId;enabled:boolean;fetcher?:typeof fetch};externalFile?:File|null;autoSendExternalFile?:boolean;onExternalFileHandled:()=>void;open:boolean;onClose:()=>void;to:string;conversationId:string|null;userKey:string;canSendMedia:boolean;allowCamera?:boolean;canUseAi?:boolean;messengerLocationAsLink?:boolean;preview:boolean;onPendingVoiceChange?:(pending:boolean)=>void;onDraft:(text:string)=>boolean;onNote?:()=>void;onAi?:()=>void;onSent:()=>void;onError?:(message:string)=>void};
const sendErrors:Record<string,string>={SIGN_IN_REQUIRED:'Please sign in again. Your recording is kept here.',NOT_AUTHORIZED:'Your account is not enabled for API attachments.',MEDIA_RELEASE_REQUIRED:'This attachment feature is ready in preview. Production sending will be enabled with the joint release.',TEMPLATE_REQUIRED:'The 24-hour reply window has expired. An approved template is required.',RESPONSE_WINDOW_CLOSED:'Messenger reply window has expired. Wait for a new customer message.',MESSENGER_CAPTION_UNSUPPORTED:'Send the caption as a separate text reply.',RATE_LIMITED:'Please try again shortly.',INVALID_MEDIA:'Unsupported file. Choose a JPG, PNG, H.264 MP4 or PDF.',MEDIA_UPLOAD_FAILED:'The file could not be uploaded.',META_API_ERROR:'Meta did not accept this message.',SEND_OUTCOME_UNKNOWN:'The send result is uncertain. Check the chat before attempting another send.',AI_CHANNEL_UNAVAILABLE:'The media service could not accept this request. Check the connection or backend release.'};
export function ComposerTools({deliveryFetch=fetch,websiteVoice,externalFile,autoSendExternalFile=false,onExternalFileHandled,open,onClose,to,conversationId,canSendMedia,allowCamera=true,canUseAi=false,messengerLocationAsLink=false,preview,onPendingVoiceChange,onNote,onAi,onSent,onError}:Props){
 const online=useConnectivity();
 const [filePreview,setFilePreview]=useState<{file:File;url:string}|null>(null);
 const file=filePreview?.file??null,url=filePreview?.url??'';
 function setFile(next:File|null){setFilePreview(next?{file:next,url:URL.createObjectURL(next)}:null);}
 const [panel,setPanel]=useState<'attachment'|'camera'|'location'|null>(null),[caption,setCaption]=useState(''),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(''),[complete,setComplete]=useState(false);
 const [inlineVoice,setInlineVoice]=useState(false),[stage,setStage]=useState(''),[checkingAttempt,setCheckingAttempt]=useState(false);
 const alive=useRef(true),consumedFile=useRef<File|null>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{onPendingVoiceChange?.(inlineVoice&&Boolean(file));},[inlineVoice,file,onPendingVoiceChange]);
 const photos=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),document=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null);
 const lock=useRef(false),attempt=useRef<{key:string;delivery:AttachmentAttempt}|null>(null),locationAttempt=useRef<LocationAttempt|null>(null);
 const websiteAttempt=useRef<{key:string;delivery:WebsiteVoiceAttempt;uncertain:boolean}|null>(null);
 const [locationUncertain,setLocationUncertain]=useState(false),[submittedLocation,setSubmittedLocation]=useState<LocationSelection|null>(null);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
 useEffect(()=>{if(panel&&!dialog.current?.open)dialog.current?.showModal();},[panel]);
 function uncertainAttempt(){return attempt.current?.delivery.outcome==='unknown'||websiteAttempt.current?.uncertain===true||locationAttempt.current?.outcome==='unknown';}
 function blockReplacement(){if(!uncertainAttempt())return false;setFeedback('Check the previous send status first. Keep this conversation open; its request identity is kept here.');return true;}
 function close(){if(busy)return;dialog.current?.close();setPanel(null);setFeedback('');}
 function show(next:typeof panel){if(next==='camera'&&!allowCamera)return;setFeedback('');setPanel(next);onClose();}
 function selectFile(selected?:File){
  if(!selected)return;
  if(lock.current||inlineVoice||blockReplacement())return;
  setInlineVoice(false);setComplete(false);setCheckingAttempt(false);setCaption('');setFile(null);show('attachment');
  try{attachmentType(selected);setFile(selected);attempt.current=null;}catch(e){setFeedback((e as Error).message);}
 }
 async function send(target=file,text=caption){
  if(!target||!conversationId||lock.current)return;
  if(!online){setFeedback('Offline. Your recording or attachment is kept while this conversation stays open. Reconnect, then choose Send or Check send status.');return;}
  if(locationAttempt.current?.outcome==='unknown'){blockReplacement();return;}
  if(preview){setFeedback(`${target.type.startsWith('audio/')?'Recording':'Attachment'} is ready. Sending is disabled in this development preview; your file is kept here.`);return;}
  if(websiteVoice&&target.type.startsWith('audio/')){await sendWebsiteRecording(target);return;}
  if(!canSendMedia){setFeedback('This account or channel is not enabled for API attachments. Your recording is kept here.');return;}
  lock.current=true;setBusy(true);setFeedback('');setStage('Checking availability…');
  try{
   const key=JSON.stringify([conversationId,to,target.name,target.size,target.lastModified,text]);
   // An edited caption must not turn an uncertain send into a new delivery.
   if(attempt.current?.delivery.outcome==='unknown'&&attempt.current.key!==key)throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');
   if(attempt.current?.key!==key){
    if(target.type.startsWith('audio/'))setStage('Preparing voice message…');
    const prepared=target.type.startsWith('audio/')?await prepareVoiceFile(target):target;
    if(!alive.current)return;
    attempt.current={key,delivery:{requestId:crypto.randomUUID(),conversationId,to,file:prepared,caption:text}};
   }
   const data=await deliverAttachment(attempt.current.delivery,{fetcher:deliveryFetch,progress:state=>{if(alive.current)setStage(state==='uploading'?'Uploading securely…':'Sending through Meta…');}});
   if(!alive.current)return;
   setComplete(true);setFeedback(data.status==='read'?'Read.':data.status==='delivered'?'Delivered.':'Accepted by Meta. Delivery and read receipts will update in the chat.');
   attempt.current=null;setCheckingAttempt(false);setFile(null);setInlineVoice(false);onSent();
  }catch(e){if(alive.current){const message=e instanceof AttachmentDeliveryError?sendErrors[e.code]||'The send result is unconfirmed. Your attachment is kept here.': attempt.current?.delivery.outcome==='unknown'?'Send status is uncertain. Keep this conversation open and choose Check send status; do not record or send it again.':target.type.startsWith('audio/')&&!attempt.current?'Could not prepare the voice message. Your recording is kept here; try again.':'Connection failed. Your attachment is kept here; try again.';setFeedback(message);onError?.(message);}}
  finally{lock.current=false;if(alive.current){setCheckingAttempt(attempt.current?.delivery.outcome==='unknown');setBusy(false);setStage('');}}
 }
 async function sendWebsiteRecording(target:File){
  if(!websiteVoice||!conversationId||lock.current)return;
  if(!websiteVoice.enabled){setFeedback('Website voice is not enabled for this conversation. Your recording is kept here.');return;}
  lock.current=true;setBusy(true);setFeedback('');setStage('Preparing voice message…');
  const previousUncertain=websiteAttempt.current?.uncertain===true;
  try{
   const key=JSON.stringify([websiteVoice.company,conversationId,target.name,target.size,target.lastModified]);
   // Website voice uses its own private ledger, never a Meta upload or recipient.
   // Keep the prepared bytes and request identity for every deliberate retry.
   if(websiteAttempt.current&&websiteAttempt.current.key!==key)throw new WebsiteVoiceDeliveryError('REQUEST_CONFLICT');
   if(!websiteAttempt.current){
    const prepared=await prepareVoiceFile(target);if(!alive.current)return;
    websiteAttempt.current={key,delivery:{company:websiteVoice.company,conversationId,requestId:crypto.randomUUID(),file:prepared},uncertain:false};
   }
   websiteAttempt.current.uncertain=true;setStage('Sending securely…');
   await deliverWebsiteVoice(websiteAttempt.current.delivery,{fetcher:websiteVoice.fetcher});
   if(!alive.current)return;
   websiteAttempt.current=null;setCheckingAttempt(false);setComplete(true);setFeedback('Sent to this website conversation.');setFile(null);setInlineVoice(false);onSent();
  }catch(error){
   if(alive.current){
    const code=error instanceof WebsiteVoiceDeliveryError?error.code:null;
    if(websiteAttempt.current&&code!=='REQUEST_CONFLICT')websiteAttempt.current.uncertain=previousUncertain||!isDefiniteSendRejection(code);
    const message=code==='REQUEST_CONFLICT'?'This recording belongs to an existing request. Check the conversation before starting another send.':websiteAttempt.current?.uncertain?'Send status is uncertain. Keep this conversation open and choose Check send status; do not record or send it again.':code==='WEBSITE_VOICE_UNAVAILABLE'?'Website voice is temporarily unavailable. Your recording is kept here.':code==='SESSION_EXPIRED'?'Please sign in again. Your recording is kept here.':code?sendErrors[code]||'The website voice result is unconfirmed. Your recording is kept here.':!websiteAttempt.current?'Could not prepare the voice message. Your recording is kept here; try again.':'Connection failed. Your recording is kept here; check the conversation before trying again.';
    setFeedback(message);onError?.(message);
   }
  }finally{lock.current=false;if(alive.current){setCheckingAttempt(websiteAttempt.current?.uncertain===true);setBusy(false);setStage('');}}
 }
 async function sendLocation(location:LocationSelection){
  if(lock.current||!conversationId)return;
  if(!online){setFeedback('Offline. Your location selection is kept while this conversation stays open. Reconnect before sending.');return;}
  if(attempt.current?.delivery.outcome==='unknown'||websiteAttempt.current?.uncertain){blockReplacement();return;}
  if(preview){setFeedback('Location selected. Sending is disabled in this development preview.');return;}
  if(!canSendMedia){setFeedback('This account or channel is not enabled for API location messages.');return;}
  lock.current=true;setBusy(true);setFeedback('');
  try{
   if(!locationAttempt.current||locationAttempt.current.outcome==='confirmed')locationAttempt.current={requestId:crypto.randomUUID(),to,conversationId,location};
   else if(locationAttempt.current.outcome!=='unknown')locationAttempt.current.location=location;
   setSubmittedLocation(locationAttempt.current.location);
   if(messengerLocationAsLink&&to.startsWith('fb:'))await deliverMessengerLocation(locationAttempt.current,deliveryFetch);
   else await deliverLocation(locationAttempt.current,deliveryFetch);
   if(!alive.current)return;
   locationAttempt.current=null;setLocationUncertain(false);setSubmittedLocation(null);onSent();
   dialog.current?.close();setPanel(null);setFeedback('');
  }catch(error){
   if(alive.current){setLocationUncertain(locationAttempt.current?.outcome==='unknown');setFeedback(error instanceof AttachmentDeliveryError?(sendErrors[error.code]||'The location could not be sent. Check the conversation before trying again.'):'Connection failed. Your location selection is kept here.');}
  }finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 const consumeRecording=useEffectEvent(()=>{
  if(!externalFile||consumedFile.current===externalFile)return;
  consumedFile.current=externalFile;
  if(blockReplacement()){onExternalFileHandled();return;}
  if(autoSendExternalFile){
   setFile(externalFile);setCaption('');setComplete(false);setCheckingAttempt(false);setInlineVoice(true);setFeedback('');
   void send(externalFile,'');
  }else selectFile(externalFile);
  onExternalFileHandled();
 });
 // Schedule the committed recording handoff. A route change/unmount before the
 // task runs cancels it, so a discarded recipient cannot start a delivery.
 // Inbox polling may replace callbacks without submitting the recording again.
 useEffect(()=>{if(!externalFile)return;const task=setTimeout(()=>consumeRecording(),0);return()=>clearTimeout(task);},[externalFile,autoSendExternalFile]);
 function discardVoice(){if(lock.current||blockReplacement())return;setFile(null);setInlineVoice(false);setFeedback('');setComplete(false);setCheckingAttempt(false);attempt.current=null;websiteAttempt.current=null;}
 const unresolved=checkingAttempt||locationUncertain;
 const messenger=to.startsWith('fb:');
 const mediaAllowed=canSendMedia&&Boolean(conversationId);
 const mediaPanel=panel==='attachment'||panel==='camera';
 const attachmentTitle=file?.type.startsWith('image/')?'Send photo':file?.type==='video/mp4'?'Send video':file?.type==='application/pdf'?'Send document':'Send attachment';
 return <>
  {!online&&Boolean(file||panel)&&<p className={styles.toolFeedback} role="status">Offline. Keep this conversation open to retain an unsent recording or attachment. Reconnect, then send manually.</p>}
  {unresolved&&!inlineVoice&&!panel&&<section className={styles.voiceDelivery} role="status"><p>Send status is uncertain. Keep this conversation open; check the existing request before sending another attachment.</p><button type="button" onClick={()=>setPanel(locationAttempt.current?.outcome==='unknown'?'location':'attachment')}>Review send status</button></section>}
  {inlineVoice&&file&&<section className={styles.voiceDelivery} aria-label="Recorded voice message">
   <div><strong>Voice message</strong><button type="button" disabled={busy||unresolved} aria-label="Discard recorded voice" onClick={discardVoice}><Trash2 size={18}/></button></div>
   {url&&<section className={mediaStyles.voicePreview}><AudioMessage key={url} source={url} label="Review recorded voice" direction="outgoing" variant="preview"/></section>}
   <p role="status">{busy?stage:feedback||'Recording ready.'}</p>
   {!busy&&!preview&&<button type="button" className={styles.toolPrimary} disabled={!online} onClick={()=>void send(file,'')}><Send size={17}/>{checkingAttempt?'Check send status':'Retry send'}</button>}
  </section>}

  <input ref={photos} hidden type="file" aria-label="Select photo or video" accept="image/jpeg,image/png,video/mp4" onChange={e=>{selectFile(e.target.files?.[0]);e.target.value='';}}/>
  {allowCamera&&<input ref={camera} hidden type="file" aria-label="Take a photo" accept="image/jpeg,image/png" capture="environment" onChange={e=>{selectFile(e.target.files?.[0]);e.target.value='';}}/>}
  <input ref={document} hidden type="file" aria-label="Select PDF document" accept="application/pdf" onChange={e=>{selectFile(e.target.files?.[0]);e.target.value='';}}/>
  {open&&<div className={styles.toolsMenu} role="group" aria-label="Attachment and reply options">
   <button disabled={!mediaAllowed||busy||inlineVoice||unresolved} title={!mediaAllowed?'Media sending is not enabled for this account or channel':undefined} onClick={()=>photos.current?.click()}><ImagePlus size={21} className={styles.toolPurple}/>Photos & videos</button>
   {allowCamera&&<button disabled={!mediaAllowed||busy||inlineVoice||unresolved} onClick={()=>show('camera')}><Camera size={21} className={styles.toolPink}/>Camera</button>}
   <button disabled={!mediaAllowed||busy||inlineVoice||unresolved} onClick={()=>document.current?.click()}><FileText size={21} className={styles.toolBlue}/>Document <small>PDF</small></button>
   <button disabled={(messenger&&!messengerLocationAsLink)||!mediaAllowed||busy||inlineVoice||unresolved} title={messenger?(messengerLocationAsLink?'Send a Google Maps link':'Location sending is not available on Messenger'):undefined} onClick={()=>show('location')}><MapPin size={21} className={styles.toolGreen}/>Location{messenger&&messengerLocationAsLink&&<small>Maps link</small>}</button>
   {onNote&&<button disabled={!conversationId} onClick={()=>{onClose();onNote();}}><StickyNote size={21} className={styles.toolYellow}/>Internal Note</button>}
   {canUseAi&&onAi&&mediaAllowed&&<button className={styles.extraTool} onClick={()=>{onClose();onAi?.();}}><Bot size={19}/>AI assistant</button>}
   {!mediaAllowed&&<p className={styles.toolHint}>Attachments are unavailable in this conversation.</p>}
  </div>}
  <dialog ref={dialog} className={`${styles.toolDialog} ${mediaPanel?mediaStyles.mediaDialog:panel==='location'?mediaStyles.locationDialog:''}`} aria-labelledby="composer-tool-title" onCancel={e=>{e.preventDefault();close();}}>
   <header><h2 id="composer-tool-title">{panel==='camera'?'Camera':panel==='attachment'?attachmentTitle:'Send location'}</h2><button disabled={busy} aria-label="Close composer tool" onClick={close}><X size={22}/></button></header>
   <div className={`${styles.toolBody} ${mediaPanel?mediaStyles.mediaBody:panel==='location'?mediaStyles.locationBody:''}`}>
    {allowCamera&&panel==='camera'&&<CameraCapture onCapture={selectFile} onChooseFile={()=>{close();camera.current?.click();}}/>}
    {panel==='attachment'&&<section className={mediaStyles.attachment} aria-label="Attachment preview">
     {complete?<div className={mediaStyles.complete}><CheckCircle2 size={48}/><strong>Attachment submitted</strong><p role="status">{feedback}</p><button type="button" onClick={close}>Done</button></div>:<>
      <div className={mediaStyles.recipient}>To <strong>{to}</strong></div>
      {file?<>
       <div className={mediaStyles.mediaStage}>
        {file.type.startsWith('image/')&&url?<Image unoptimized width={1280} height={960} src={url} alt="Selected photo preview"/>:file.type.startsWith('audio/')&&url?<AudioMessage key={url} source={url} label="Review selected voice" direction="outgoing" variant="preview"/>:file.type==='video/mp4'&&url?<video src={url} controls playsInline preload="metadata" aria-label="Selected video preview"/>:<div className={mediaStyles.documentCard}><div className={mediaStyles.documentGlyph}><FileText size={35}/></div><strong>{file.name}</strong><small>PDF document · {attachmentFileSize(file.size)}</small>{url&&<a href={url} target="_blank" rel="noopener noreferrer">Open PDF preview <ExternalLink size={14}/></a>}</div>}
       </div>
       <div className={mediaStyles.fileMeta}><span title={file.name}>{file.name}</span><span>{attachmentFileSize(file.size)} · {file.type==='application/pdf'?'PDF':file.type.split('/')[1].toUpperCase()}</span></div>
       <div className={mediaStyles.captionFooter}>
        <div className={mediaStyles.captionRow}>
         {!messenger&&!file.type.startsWith('audio/')&&<div className={mediaStyles.captionBox}><label><span className="sr-only">Add a caption</span><textarea aria-label="Attachment caption" placeholder="Add a caption…" rows={2} maxLength={1024} value={caption} disabled={busy||complete||checkingAttempt} onChange={e=>setCaption(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing){e.preventDefault();if(!busy&&mediaAllowed)void send();}}}/></label><span className={mediaStyles.captionCount}>{caption.length}/1,024</span></div>}
         <button type="button" className={mediaStyles.sendButton} disabled={!file||busy||complete||!mediaAllowed||!online} aria-label={preview?'Check attachment':checkingAttempt?'Check send status':'Send attachment'} title={checkingAttempt?'Check send status':'Send attachment'} onClick={()=>void send()}>{busy?<Loader2 size={23} className="animate-spin"/>:<Send size={25} fill="currentColor" strokeWidth={1.2}/>}</button>
        </div>
        <p className={mediaStyles.sendHint}>JPG, PNG, MP4 or PDF · Up to 4 MB. MP4 must use H.264 / AAC.{checkingAttempt?' Check send status before trying another attachment.':' Ctrl / ⌘ + Enter to send.'}</p>
       </div>
      </>:<div className={mediaStyles.empty}><ImagePlus size={40}/><p>Choose a photo, video or PDF from the attachment menu.</p></div>}
      {busy&&<div className={mediaStyles.progress} role="status"><Loader2 size={16} className="animate-spin"/>{stage}</div>}
      {messenger&&<p className={mediaStyles.status}>Messenger: send any accompanying text as a separate reply.</p>}
      {preview&&<p className={mediaStyles.status}>Development preview: review attachments here. Sending is disabled.</p>}
      {feedback&&<p role="status" className={mediaStyles.status}>{feedback}</p>}
     </>}
    </section>}
    {panel==='location'&&<><LocationPicker onSend={sendLocation} pending={busy} disabled={!mediaAllowed||!online} locked={locationUncertain} selected={submittedLocation}/>{preview&&<p className={styles.previewNotice}>Development preview: select a location here; sending is disabled.</p>}</>}
    {feedback&&panel!=='attachment'&&<p role="status" className={styles.toolFeedback}>{feedback}</p>}
   </div>
  </dialog>
 </>;
}
