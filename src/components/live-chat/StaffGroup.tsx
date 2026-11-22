'use client';
/* eslint-disable @next/next/no-img-element -- Private image routes need authenticated browser requests without an image optimizer. */
import {useEffect,useRef,useState} from 'react';
import {notificationsChanged} from '@/components/notifications/events';
import {MessagesSquare,Send,ChevronLeft,ImagePlus,X,RefreshCw,ImageOff,LoaderCircle} from 'lucide-react';
import {supabase,isReadOnlyPreview} from '@/lib/supabase';
import type {CompanyId} from '@/lib/companies/catalog';
import {createRefreshScheduler,bindRefreshVisibility} from '@/lib/live-chat/refresh-scheduler';
import {teamRequest} from '@/lib/live-chat/team';
import {GROUP_IMAGE_MIME_TYPES,groupImageFileError} from '@/lib/live-chat/group-image-policy';
import {GroupImageSendError,groupImageCompany,groupImageSource,listGroupImages,sendGroupImage,type GroupImage} from '@/lib/live-chat/group-images';
import {TeamReactions,useTeamReactions,type ReactionAdapter} from './TeamReactions';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
import {useStaffPageLanguage} from '@/components/staff-dashboard/StaffRuntime';
import imageStyles from './StaffGroup.module.css';
export type GroupMessage={sequence_id:number;id:string;sender_name:string;sender_user_id:string;body:string;created_at:string};
export type GroupWorkspace={name:string;groupCompany?:CompanyId;groupReactions?:ReactionAdapter;groupSend?:(body:string,requestId:string)=>Promise<GroupMessage>;groupRead?:(messageId:string)=>Promise<void>;groupList?:(before?:number)=>Promise<{enabled:boolean;user_id:string;rows:GroupMessage[];unread:number}>};
type GroupProps={onBack:()=>void;workspace?:GroupWorkspace};
type ImageDraft={file:File;url:string};
type PendingImage={file:File;body:string;id:string;uncertain:boolean};

export function StaffGroup(props:GroupProps){
 // Company changes remount drafts, private metadata and the image viewer together.
 const scope=props.workspace?(props.workspace.groupCompany??`custom:${props.workspace.name}`):'alislah';
 return <StaffGroupThread key={scope} {...props}/>;
}

function ImageThumbnail({image,company,onOpen,onLoad}:{image:GroupImage;company:CompanyId;onOpen:()=>void;onLoad:()=>void}){
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 if(failed)return <div className={imageStyles.imageUnavailable} role="status"><ImageOff size={22}/><span>Image unavailable</span><button type="button" onClick={()=>{setFailed(false);setRetry(value=>value+1);}}><RefreshCw size={14}/>Retry image</button></div>;
 return <button type="button" className={imageStyles.imageButton} onClick={onOpen} aria-label={`Open image: ${image.file_name}`}><img key={retry} src={groupImageSource(company,image.id)} alt={image.file_name} loading="lazy" decoding="async" onError={()=>setFailed(true)} onLoad={onLoad}/><span className={imageStyles.imageHint}>View image</span></button>;
}

function ImageLightbox({image,company,caption,onClose}:{image:GroupImage;company:CompanyId;caption:string;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{const element=dialog.current,previous=document.activeElement;element?.showModal();return()=>{element?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};},[]);
 return <dialog ref={dialog} className={imageStyles.lightbox} aria-label={`Staff Group image: ${image.file_name}`} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
  <header className={imageStyles.lightboxHeader}><div><strong>{image.file_name}</strong><span>Staff Group · Private image</span></div><button type="button" autoFocus aria-label="Close image preview" onClick={onClose}><X size={24}/></button></header>
  <div className={imageStyles.lightboxContent}>{failed?<div className={imageStyles.lightboxError} role="status"><ImageOff size={32}/><p>This image could not load.</p><button type="button" onClick={()=>{setFailed(false);setRetry(value=>value+1);}}>Retry image</button></div>:<img key={retry} src={groupImageSource(company,image.id)} alt={caption||image.file_name} onError={()=>setFailed(true)}/>}</div>
  {caption&&<p className={imageStyles.lightboxCaption}>{caption}</p>}
 </dialog>;
}

function StaffGroupThread({onBack,workspace}:GroupProps){
 const language=useStaffPageLanguage('en');
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const title=t('স্টাফ গ্রুপ','Staff Group');
 const [rows,setRows]=useState<GroupMessage[]>([]),[userId,setUserId]=useState(''),[enabledValue,setEnabled]=useState(false),[text,setText]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loadingValue,setLoading]=useState(true),[more,setMore]=useState(false),[picker,setPicker]=useState<string|null>(null);
 const [atBottom,setAtBottom]=useState(true),[sendError,setSendError]=useState('');
 const [draft,setDraft]=useState<ImageDraft|null>(null),[uploadUncertain,setUploadUncertain]=useState(false);
 const [images,setImages]=useState<Record<string,GroupImage|null>>({}),[imageError,setImageError]=useState(''),[imageRetry,setImageRetry]=useState(0);
 const [lightbox,setLightbox]=useState<{image:GroupImage;caption:string}|null>(null);
 const readThrough=useRef(0),fileInput=useRef<HTMLInputElement>(null);
 const scroll=useRef<HTMLDivElement>(null),following=useRef(true),lock=useRef(false),pending=useRef<{body:string;id:string}|null>(null),alive=useRef(true);
 const pendingImage=useRef<PendingImage|null>(null),imageCache=useRef<Record<string,GroupImage|null>>({}),olderImageIds=useRef(new Set<string>());
 const company=groupImageCompany(workspace),messageIds=rows.map(row=>row.id).join(',');
 const listAvailable=!workspace||Boolean(workspace.groupList),enabled=enabledValue&&listAvailable,loading=loadingValue&&listAvailable;
 const canWrite=!isReadOnlyPreview&&enabled&&!(workspace&&!workspace.groupSend);
 const reactions=useTeamReactions('group',rows.map(r=>r.id),isReadOnlyPreview||Boolean(workspace&&!workspace.groupReactions),'group',false,Boolean(workspace),workspace?.groupReactions);
 useEffect(()=>{alive.current=true;let active=true,inFlight=false;let channel:ReturnType<typeof supabase.channel>|null=null;let hasLoaded=false;
  if(workspace&&!workspace.groupList)return()=>{alive.current=false;};
  const refresh=async()=>{if(inFlight)return;inFlight=true;try{const value=await (workspace?.groupList?workspace.groupList():teamRequest('group_list'));if(!active)return;setEnabled(value.enabled===true);if(value.enabled){setUserId(value.user_id);if(!workspace&&!isReadOnlyPreview&&!channel&&value.organization_id){channel=supabase.channel(`staff-group:${crypto.randomUUID()}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'staff_group_messages',filter:`organization_id=eq.${value.organization_id}`},()=>scheduler.request()).subscribe(status=>scheduler.setRealtime(status==='SUBSCRIBED'));}setRows(old=>[...new Map([...old,...value.rows].map((r:GroupMessage)=>[r.id,r])).values()].sort((a,b)=>a.sequence_id-b.sequence_id));if(!hasLoaded){setMore(value.rows.length===50);hasLoaded=true;}}setError('');return true;}catch(e){if(active)setError((e as Error).message);return false;}finally{inFlight=false;if(active)setLoading(false);}};
  const scheduler=createRefreshScheduler(refresh,{visible:()=>document.visibilityState==='visible'});
  const unbind=bindRefreshVisibility(scheduler);scheduler.start();return()=>{active=false;alive.current=false;unbind();if(channel)void supabase.removeChannel(channel);};
 },[workspace]);
 useEffect(()=>{if(following.current)scroll.current?.scrollTo({top:scroll.current.scrollHeight});},[rows]);
 useEffect(()=>()=>{if(draft)URL.revokeObjectURL(draft.url);},[draft]);
 useEffect(()=>{
  if(!company||!enabled||isReadOnlyPreview||!messageIds)return;
  const ids=messageIds.split(',').filter(id=>!Object.hasOwn(imageCache.current,id));if(!ids.length)return;
  const controller=new AbortController();let active=true;
  void listGroupImages(company,ids,controller.signal).then(attachments=>{
   if(!active)return;
   const next={...imageCache.current};for(const id of ids)next[id]=null;for(const image of attachments)next[image.message_id]=image;
   const element=scroll.current,height=element?.scrollHeight??0,top=element?.scrollTop??0;
   const preserveOlderPosition=!following.current&&ids.some(id=>olderImageIds.current.has(id));for(const id of ids)olderImageIds.current.delete(id);
   imageCache.current=next;setImages(next);setImageError('');
   requestAnimationFrame(()=>{if(!active||!element)return;if(following.current)element.scrollTop=element.scrollHeight;else if(preserveOlderPosition)element.scrollTop=top+element.scrollHeight-height;});
  }).catch(()=>{if(active)setImageError('Some image attachments could not be checked. Your text messages are still available.');});
  return()=>{active=false;controller.abort();};
 },[company,enabled,messageIds,imageRetry]);
 useEffect(()=>{
  if((workspace&&!workspace.groupRead)||isReadOnlyPreview||!enabled||loading||!atBottom)return;
  const last=rows.at(-1);if(!last||last.sequence_id<=readThrough.current)return;
  let active=true;
  const mark=()=>{if(document.visibilityState!=='visible')return;void (workspace?.groupRead?workspace.groupRead(last.id):teamRequest('group_read',{id:last.id})).then(()=>{if(active){readThrough.current=Math.max(readThrough.current,last.sequence_id);window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));notificationsChanged();}}).catch(()=>{});};
  const timer=setTimeout(mark,700);document.addEventListener('visibilitychange',mark);
  return()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',mark);};
 },[rows,enabled,loading,atBottom,workspace]);
 async function older(){if(!rows[0]||lock.current)return;lock.current=true;setBusy(true);const el=scroll.current,height=el?.scrollHeight||0,top=el?.scrollTop||0;following.current=false;
  try{const value=await (workspace?.groupList?workspace.groupList(rows[0].sequence_id):teamRequest('group_list',{before_sequence:rows[0].sequence_id}));if(!alive.current)return;for(const row of value.rows)olderImageIds.current.add(row.id);setRows(old=>[...new Map([...value.rows,...old].map((r:GroupMessage)=>[r.id,r])).values()]);setMore(value.rows.length===50);requestAnimationFrame(()=>{if(el)el.scrollTop=top+el.scrollHeight-height;});}catch(e){if(alive.current)setError((e as Error).message);}finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 function chooseImage(file:File|undefined){
  if(!file||!canWrite||!company||lock.current||pendingImage.current?.uncertain)return;
  const validation=groupImageFileError(file);if(validation){setSendError(validation);return;}
  setDraft({file,url:URL.createObjectURL(file)});setSendError('');
 }
 function removeImage(){if(lock.current||pendingImage.current?.uncertain)return;setDraft(null);pendingImage.current=null;setUploadUncertain(false);setSendError('');}
 async function send(){
  if(!canWrite||lock.current||(!draft&&!text.trim()))return;
  if(draft&&!company){setSendError('Image attachments are not available for this workspace.');return;}
  lock.current=true;setBusy(true);setSendError('');const body=text.trim(),wasImageUncertain=pendingImage.current?.uncertain===true;
  try{
   let value:GroupMessage;
   if(draft&&company){
    const previous=pendingImage.current;
    if(previous?.uncertain&&(previous.file!==draft.file||previous.body!==body))throw new GroupImageSendError('Retry the unconfirmed image before changing the draft.',false);
    const attempt=previous&&previous.file===draft.file&&previous.body===body?previous:{file:draft.file,body,id:crypto.randomUUID(),uncertain:true};
    attempt.uncertain=true;pendingImage.current=attempt;setUploadUncertain(true);
    const result=await sendGroupImage(company,attempt.file,attempt.body,attempt.id);if(!alive.current)return;
    value=result.message;imageCache.current={...imageCache.current,[value.id]:result.image};setImages(imageCache.current);
    setDraft(null);pendingImage.current=null;setUploadUncertain(false);
   }else{
    if(pending.current?.body!==body)pending.current={body,id:crypto.randomUUID()};
    value=await (workspace?.groupSend?workspace.groupSend(body,pending.current.id):teamRequest('group_send',{body,request_id:pending.current.id}));
    if(!value.id)throw Error('Team chat is not enabled yet.');if(!alive.current)return;pending.current=null;
   }
   following.current=true;setRows(old=>[...old.filter(row=>row.id!==value.id),value].sort((a,b)=>a.sequence_id-b.sequence_id));setText('');window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));
  }catch(e){if(alive.current){if(draft&&pendingImage.current){pendingImage.current.uncertain=!(e instanceof GroupImageSendError&&e.editable)||(wasImageUncertain&&!(e instanceof GroupImageSendError&&e.confirmsNotPosted));setUploadUncertain(pendingImage.current.uncertain);}setSendError(e instanceof Error?e.message:'The message could not be sent. Please retry.');}}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return <section className={styles.staffGroup} aria-label={title}>
  <header className={styles.threadHeader}><button className={styles.icon} aria-label={t('ফিরে যান','Back to chats')} onClick={onBack}><ChevronLeft size={24}/></button><MessagesSquare size={30}/><div><h1>{title}</h1><small>{workspace?.name??'AL ISLAH INTERNATIONAL'} · {t('অভ্যন্তরীণ টিম চ্যাট','Internal team conversation')}</small></div></header>
  {isReadOnlyPreview&&<p className={styles.teamNotice} role="status">{t('প্রিভিউ · মেসেজ, ছবি বা রিঅ্যাকশন পাঠানো হয় না।','Preview only · Messages, images and reactions are not sent.')}</p>}
  {!isReadOnlyPreview&&<p className={styles.teamNotice}>{t('সক্রিয় ও যাচাইকৃত Admin, HR ও Staff সদস্যরা স্বয়ংক্রিয়ভাবে যুক্ত হন। মেসেজ নিরাপদে টিমের সঙ্গে শেয়ার হয়।','All verified active Admin, HR and Staff members can join automatically. Messages are saved securely and shared with the team.')}</p>}
  {!loading&&!enabled&&<p className={styles.teamNotice}>{t('টিম চ্যাটের ডেটাবেস ও ওয়েবসাইট চালুর অপেক্ষায় আছে।','Shared team chat is awaiting the coordinated database and website rollout.')}</p>}
  {(error||reactions.error)&&<p className={styles.teamNotice} role="alert">{error||reactions.error}</p>}
  {imageError&&<div className={imageStyles.mediaNotice} role="status"><span>{imageError}</span><button type="button" onClick={()=>setImageRetry(value=>value+1)}><RefreshCw size={14}/>{t('ছবি আবার চেষ্টা করুন','Retry images')}</button></div>}
  <div ref={scroll} className={styles.messages} onScroll={()=>{const el=scroll.current;if(el){following.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;setAtBottom(following.current);}}}>
   {more&&<button disabled={busy} onClick={()=>void older()}>{t('আগের মেসেজ দেখুন','Load older messages')}</button>}
   {loading?<p>{t('টিমের মেসেজ লোড হচ্ছে…','Loading team messages…')}</p>:!rows.length?<p className={styles.emptyMessages}>{t('টিমের কোনো মেসেজ নেই।','No team messages loaded.')}</p>:rows.map(row=>{const image=images[row.id];return <div key={row.id} className={`${styles.messageRow} ${row.sender_user_id===userId?styles.outgoing:styles.received}`}><div className={`${styles.bubble} ${image?imageStyles.imageBubble:''}`} onClick={e=>{if(!(e.target as HTMLElement).closest('button,a,input,textarea'))setPicker(row.id);}}>
    <strong className={styles.groupSender}>{row.sender_name}</strong>
    {image&&company&&<ImageThumbnail image={image} company={company} onOpen={()=>{setPicker(null);setLightbox({image,caption:row.body});}} onLoad={()=>{if(following.current)scroll.current?.scrollTo({top:scroll.current.scrollHeight});}}/>}
    {row.body&&<p className={styles.groupBody}>{row.body}</p>}<div className={styles.messageMeta}><time>{new Date(row.created_at).toLocaleString()}</time><span>{t('পাঠানো হয়েছে','Posted')}</span></div><TeamReactions id={row.id} state={reactions} open={picker===row.id} onOpen={()=>setPicker(row.id)} onClose={()=>setPicker(null)} preview={isReadOnlyPreview}/>
   </div></div>;})}
  </div>
  <div className={imageStyles.composerArea}>
   {sendError&&<p className={imageStyles.sendError} role="alert">{sendError}</p>}
   {draft&&<div className={imageStyles.draftPreview}><img src={draft.url} alt={`Selected image: ${draft.file.name}`}/><div><strong>{draft.file.name}</strong><span>{(draft.file.size/1024/1024).toFixed(2)} MB · {busy?'Sending image…':uploadUncertain?'Kept for retry':'Ready to send'}</span>{uploadUncertain&&!busy&&<small>Retry this image to confirm its status before editing.</small>}</div><button type="button" aria-label="Remove selected image" disabled={busy||uploadUncertain} onClick={removeImage}><X size={20}/></button></div>}
   <form className={`${styles.composer} ${imageStyles.composer}`} onSubmit={e=>{e.preventDefault();void send();}}>
    <input ref={fileInput} className={imageStyles.fileInput} type="file" accept={GROUP_IMAGE_MIME_TYPES.join(',')} aria-label={t('চ্যাটের ছবি বাছুন','Choose chat image')} disabled={!canWrite||!company||busy||uploadUncertain} onChange={event=>{chooseImage(event.currentTarget.files?.[0]);event.currentTarget.value='';}}/>
    <button className={styles.icon} type="button" aria-label={t('ছবি যুক্ত করুন','Attach an image')} title={company?'Attach JPEG, PNG or WebP · up to 4 MB':'Image attachments are unavailable for this workspace'} disabled={!canWrite||!company||busy||uploadUncertain} onClick={()=>fileInput.current?.click()}><ImagePlus size={23}/></button>
    <textarea aria-label={draft?t('ছবির ক্যাপশন','Image caption'):t('চ্যাটে মেসেজ লিখুন','Message the chat')} placeholder={draft?t('ক্যাপশন দিন (ঐচ্ছিক)','Add a caption (optional)'):t('টিমকে মেসেজ লিখুন','Message your team')} rows={1} maxLength={4000} value={text} disabled={Boolean(draft&&busy)||uploadUncertain} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/>
    <button className={styles.send} type="submit" aria-label={draft?(uploadUncertain?t('ছবি আবার পাঠান','Retry image send'):t('ছবি পাঠান','Post team image')):t('মেসেজ পাঠান','Post team message')} disabled={!canWrite||busy||(!draft&&!text.trim())||Boolean(draft&&!company)}>{busy&&draft?<LoaderCircle size={24} className={imageStyles.spinner}/>:<Send size={24}/>}</button>
   </form>
  </div>
  {lightbox&&company&&<ImageLightbox image={lightbox.image} company={company} caption={lightbox.caption} onClose={()=>setLightbox(null)}/>}
 </section>;
}
