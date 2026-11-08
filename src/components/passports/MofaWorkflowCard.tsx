'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BriefcaseBusiness,Check,Copy,Download,FileText,ImageOff,LockKeyhole,Mail,ShieldCheck,Upload} from 'lucide-react';
import s from './MofaWorkflowCard.module.css';
import w from './connected-workflow.module.css';
import {workflowStatusTone} from './workflow-status-colors';

import type {MofaField,MofaReference,MofaPassenger} from '@/lib/mofa-passengers/model';
export type MofaFieldName=MofaField;
export type {MofaReference};
export type MofaDetails=MofaPassenger;
type Row={id:number;passportId:number;name:string;passportNo:string;staff:string|null;status:string};
type Props={row:Row;country:string;language:'bn'|'en';send?:typeof fetch;refreshToken?:number;onUpdate?:()=>void;updateDisabled?:boolean;storageOrigin?:string};
const transport:typeof fetch=(url,options)=>fetch(url,options);
const fieldNames=[['application','Application NO'],['mofa','MOFA-TXN-ID'],['medical','MEDICAL-TXN-ID']] as const;
const identityFields=[['firstName','First Name','প্রথম নাম'],['lastName','Last/Family Name','শেষ / পারিবারিক নাম'],['passportNo','Passport Number','পাসপোর্ট নম্বর'],['dateOfIssue','Date of Issue','ইস্যুর তারিখ'],['dateOfExpiry','Date of Expiry','মেয়াদ শেষের তারিখ'],['placeOfBirth','Place of Birth','জন্মস্থান'],['dateOfBirth','Date of Birth','জন্মতারিখ'],['occupation','Occupation','তাকামুলের পেশা'],['email','Email Address','ইমেইল ঠিকানা']] as const;
const fingerStates=['queued','template_pending','missing_recipient','accepted','delivered','read','uncertain','failed'] as const;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const noticeProblems=new Set<string>(['failed','uncertain','missing_recipient']);
function referenceStepVersion(fields:MofaDetails['fields']){return fieldNames.map(([field])=>fields[field].value||fields[field].completedAt?'1':'0').join('');}
function validDate(value:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const parsed=new Date(`${value}T00:00:00Z`);return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;}
function scopedUrl(value:string,pathname:string,country:string){if(!value.startsWith(`${pathname}?`))return false;const url=new URL(value,'https://local.invalid');return url.origin==='https://local.invalid'&&url.pathname===pathname&&url.searchParams.get('country')===country;}
export function formatMofaIdentityDate(value:string|null,bn:boolean){
 if(!value)return '—';
 if(value.startsWith('0000-')||!validDate(value))return value;
 const parts=new Intl.DateTimeFormat(bn?'bn-BD':'en-GB',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'}).formatToParts(new Date(`${value}T00:00:00Z`));
 return ['day','month','year'].map(key=>parts.find(part=>part.type===key)?.value).join(' ');
}
export function normalizeMofaDigits(value:string){return value.replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[^0-9]/g,'').slice(0,32);}
export function checkedMofaDetails(value:unknown,row:Pick<Row,'id'|'passportId'|'passportNo'>,country:string):MofaDetails{
 const d=value as MofaDetails|null;
 if(!d||d.workflowId!==row.id||d.passportId!==row.passportId||d.passportNo!==row.passportNo||d.country!==country||typeof d.name!=='string'||typeof d.takamolCompleted!=='boolean'||typeof d.canEdit!=='boolean'||!Number.isSafeInteger(d.revision)||d.revision<0||!Number.isFinite(Date.parse(d.serverTime))||!d.identity||!d.fields)throw Error('MOFA_INVALID_RESPONSE');
 if(d.jobId!==null&&(typeof d.jobId!=='string'||!UUID.test(d.jobId)))throw Error('MOFA_INVALID_RESPONSE');
 if(d.manualMofa!==undefined&&typeof d.manualMofa!=='boolean')throw Error('MOFA_INVALID_RESPONSE');
 if(d.manualMofa&&(typeof d.fingerOwnerId!=='string'||!UUID.test(d.fingerOwnerId)||d.fingerStorageBucket!=='mofa-finger-documents'))throw Error('MOFA_INVALID_RESPONSE');
 if(d.identity.passportNo!==row.passportNo||d.identity.email!=='alwafint@gmail.com'||d.canEdit&&!(d.takamolCompleted||d.manualMofa))throw Error('MOFA_INVALID_RESPONSE');
 for(const[key]of identityFields)if(d.identity[key]!==null&&typeof d.identity[key]!=='string')throw Error('MOFA_INVALID_RESPONSE');
 for(const[key]of fieldNames){const f=d.fields[key];if(!f||typeof f.value!=='string'||!/^\d{0,32}$/.test(f.value)||[f.enteredAt,f.completedAt].some(v=>v!==null&&(typeof v!=='string'||!Number.isFinite(Date.parse(v))))||(key==='application'&&f.completedAt!==null))throw Error('MOFA_INVALID_RESPONSE');}
 if(d.photoUrl!==null&&(typeof d.photoUrl!=='string'||!scopedUrl(d.photoUrl,`/api/mofa-passengers/${row.id}/photo`,country)))throw Error('MOFA_INVALID_RESPONSE');
 if(typeof d.canUploadFingerSchedule!=='boolean'||d.canUploadFingerSchedule&&!(d.takamolCompleted||d.manualMofa))throw Error('MOFA_INVALID_RESPONSE');
 if(d.fingerSchedule!==null){const f=d.fingerSchedule;if(!f||typeof f.date!=='string'||!validDate(f.date)||typeof f.uploadedAt!=='string'||!Number.isFinite(Date.parse(f.uploadedAt))||typeof f.documentUrl!=='string'||!scopedUrl(f.documentUrl,`/api/mofa-passengers/${row.id}/finger-schedule/document`,country)||!f.notifications||!fingerStates.includes(f.notifications.passenger)||!fingerStates.includes(f.notifications.staff))throw Error('MOFA_INVALID_RESPONSE');}
 return d;
}
type FingerUploadBody={country:string;requestId:string;fingerDate:string;mime:'application/pdf';size:number;sha256:string};
export function checkedFingerUpload(value:unknown,body:FingerUploadBody,row:{id:number;passportId:number},jobId:string|null,storageOrigin:string,binding?:Pick<MofaDetails,'manualMofa'|'fingerOwnerId'|'fingerStorageBucket'>){
 const manual=binding?.manualMofa===true,owner=manual?binding.fingerOwnerId:jobId,bucket=manual?binding.fingerStorageBucket:'takamol-documents';
 if(!owner||!UUID.test(owner)||(manual&&bucket!=='mofa-finger-documents'))throw Error('FINGER_UPLOAD_TARGET_INVALID');
 const p=value as {workflowId:number;passportId:number;jobId:string|null;manualMofa?:boolean;fingerOwnerId?:string;fingerStorageBucket?:string;country:string;requestId:string;fingerDate:string;size:number;sha256:string;expiresAt:string;uploadUrl:string|null;alreadyUploaded:boolean}|null;
 if(!p||p.workflowId!==row.id||p.passportId!==row.passportId||p.jobId!==jobId||(manual?(p.manualMofa!==true||p.fingerOwnerId!==owner||p.fingerStorageBucket!==bucket):p.manualMofa===true)||p.country!==body.country||p.requestId!==body.requestId||p.fingerDate!==body.fingerDate||p.size!==body.size||p.sha256!==body.sha256||typeof p.alreadyUploaded!=='boolean'||typeof p.expiresAt!=='string'||!Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.now())throw Error('FINGER_UPLOAD_TARGET_INVALID');
 if(p.alreadyUploaded){if(p.uploadUrl!==null)throw Error('FINGER_UPLOAD_TARGET_INVALID');return p;}
 if(typeof p.uploadUrl!=='string'||!storageOrigin)throw Error('FINGER_UPLOAD_TARGET_INVALID');
 const origin=new URL(storageOrigin),url=new URL(p.uploadUrl),token=url.searchParams.get('token');
 if(origin.protocol!=='https:'||origin.origin!==storageOrigin||url.origin!==origin.origin||url.username||url.password||url.hash||url.pathname!==`/storage/v1/object/upload/sign/${bucket}/alislah/${owner}/${body.requestId}`||[...url.searchParams.keys()].length!==1||!token||token.length>8192)throw Error('FINGER_UPLOAD_TARGET_INVALID');
 return p;
}
export function fingerNotificationLabel(state:typeof fingerStates[number],bn:boolean){const labels={queued:['পাঠানোর অপেক্ষায়','Queued'],template_pending:['টেমপ্লেট অনুমোদন বাকি','Template approval pending'],missing_recipient:['প্রাপকের নম্বর নেই','Recipient number missing'],accepted:['Meta গ্রহণ করেছে','Accepted by Meta'],delivered:['পৌঁছেছে','Delivered'],read:['পড়েছেন','Read'],uncertain:['পাঠানো নিশ্চিত নয়','Sending unconfirmed'],failed:['পাঠানো ব্যর্থ','Sending failed']};return labels[state][bn?0:1];}
export function MofaFingerSchedule({idBase,bn,saved,canUpload,busy,onUpload}:{idBase:string;bn:boolean;saved:MofaDetails['fingerSchedule'];canUpload:boolean;busy:boolean;onUpload:(date:string,file:File)=>Promise<boolean>}){
 const[date,setDate]=useState(''),[file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[pending,setPending]=useState(false),[choice,setChoice]=useState<{version:string;open:boolean}|null>(null),committing=useRef(false),alive=useRef(true);
 const problemKey=saved?(['passenger','staff'] as const).map(recipient=>noticeProblems.has(saved.notifications[recipient])?saved.notifications[recipient]:'').join(':'):'',hasProblem=!!problemKey.replaceAll(':',''),version=`${saved?.uploadedAt??'empty'}:${problemKey}`,expanded=!!error||(choice?.version===version?choice.open:!saved||hasProblem);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 async function submit(){if(saved||!canUpload||busy||committing.current)return;setError('');if(!validDate(date)){setError(bn?'সঠিক তারিখ দিন।':'Enter a valid date.');return;}if(!file||file.size===0||file.size>4*1024*1024||!file.name.toLowerCase().endsWith('.pdf')||file.type&&file.type!=='application/pdf'){setError(bn?'৪ MB-এর মধ্যে PDF দিন।':'Choose a PDF up to 4 MB.');return;}committing.current=true;setPending(true);try{const signature=new TextDecoder().decode(await file.slice(0,5).arrayBuffer());if(signature!=='%PDF-'){setError(bn?'ফাইলটি সঠিক PDF নয়।':'This file is not a valid PDF.');return;}if(!alive.current)return;const ok=await onUpload(date,file);if(!ok&&alive.current)setError(bn?'সংরক্ষণ নিশ্চিত হয়নি। আবার চেষ্টা করুন।':'Upload not confirmed. Please retry.');}catch{if(alive.current)setError(bn?'ফাইল পড়া যায়নি। আবার চেষ্টা করুন।':'Could not read the file. Please retry.');}finally{committing.current=false;if(alive.current)setPending(false);}}
 const disabled=busy||pending||!canUpload;
 return <section className={s.fingerSection} data-step="finger"><h3 className={s.stepHeading}><button type="button" className={s.stepToggle} aria-expanded={expanded} aria-controls={`${idBase}-finger-content`} onClick={()=>setChoice({version,open:!expanded})}><span>{bn?'ফিঙ্গার শিডিউল':'Finger schedule'}</span><span className={s.stepMeta}>{saved&&<span className={s.savedBadge}><LockKeyhole size={13}/>{bn?'সংরক্ষিত':'Saved'}</span>}<span className={s.stepIndicator} aria-hidden="true">{expanded?'−':'+'}</span></span></button></h3>
  {saved&&!expanded&&<div className={s.compactSchedule}><strong>{saved.date}</strong><a href={saved.documentUrl} target="_blank" rel="noopener noreferrer"><FileText size={14}/>{bn?'শিডিউল PDF':'Schedule PDF'}</a></div>}
  <div id={`${idBase}-finger-content`} className={s.stepBody} hidden={!expanded}>
  {saved?<div className={s.savedSchedule}><span><label>{bn?'ফিঙ্গারের তারিখ':'Finger appointment date'}</label><strong>{saved.date}</strong></span><a href={saved.documentUrl} target="_blank" rel="noopener noreferrer"><FileText size={15}/>{bn?'শিডিউল PDF':'Schedule PDF'}</a><a href={`${saved.documentUrl}&download=1`} download><Download size={15}/>{bn?'ডাউনলোড':'Download'}</a></div>:<form className={s.fingerForm} onSubmit={e=>{e.preventDefault();void submit();}}><div><label htmlFor={`${idBase}-finger-date`}>{bn?'ফিঙ্গারের তারিখ':'Finger appointment date'} <b className={s.required}>*</b></label><input id={`${idBase}-finger-date`} type="date" required value={date} disabled={disabled} onChange={e=>{setDate(e.target.value);setError('');}}/></div><div><label htmlFor={`${idBase}-finger-file`}>{bn?'শিডিউল PDF · সর্বোচ্চ ৪ MB':'Schedule PDF · Max 4 MB'} <b className={s.required}>*</b></label><input id={`${idBase}-finger-file`} type="file" required accept="application/pdf,.pdf" disabled={disabled} onChange={e=>{setFile(e.target.files?.[0]??null);setError('');}}/></div><button type="submit" disabled={disabled||!date||!file}><Upload size={15}/>{pending||busy?(bn?'সংরক্ষণ হচ্ছে…':'Saving…'):(bn?'আপলোড করুন':'Upload')}</button>{!canUpload&&<span className={s.readOnly}>{bn?'শুধু মাস্টার':'Master only'}</span>}{error&&<p className={s.error} role="alert">{error}</p>}</form>}
  </div>
  {saved&&<div className={s.deliveryStates} aria-label={bn?'WhatsApp বার্তার অবস্থা':'WhatsApp notification status'}>{(['passenger','staff'] as const).map(recipient=><div key={recipient}><span>{recipient==='passenger'?(bn?'যাত্রী / এজেন্ট':'Passenger / agent'):(bn?'দায়িত্বপ্রাপ্ত স্টাফ':'Assigned staff')}</span><strong data-state={saved.notifications[recipient]}>{fingerNotificationLabel(saved.notifications[recipient],bn)}</strong></div>)}</div>}
 </section>;
}

function useCopyFeedback(){
 const[state,setState]=useState<'idle'|'copied'|'error'>('idle'),timer=useRef<ReturnType<typeof setTimeout>|null>(null),attempt=useRef(0);
 useEffect(()=>()=>{attempt.current++;if(timer.current)clearTimeout(timer.current);},[]);
 function reset(){attempt.current++;if(timer.current)clearTimeout(timer.current);setState('idle');}
 async function copy(value:string){const current=++attempt.current;if(timer.current)clearTimeout(timer.current);setState('idle');try{await navigator.clipboard.writeText(value);if(current!==attempt.current)return;setState('copied');}catch{if(current!==attempt.current)return;setState('error');}timer.current=setTimeout(()=>setState('idle'),2200);}
 return{state,copy,reset};
}
export function MofaCopyValue({name,caption,value,bn}:{name:string;caption:string;value:string|null;bn:boolean}){
 const{state,copy}=useCopyFeedback();
 const display=['dateOfIssue','dateOfExpiry','dateOfBirth'].includes(name)?formatMofaIdentityDate(value,bn):value||'—';
 return <><button type="button" className={`${s.fieldValue} ${s.copyValue} ${state==='copied'?s.copied:''}`} disabled={!value} onClick={()=>{if(value)void copy(value);}} aria-label={`${bn?'কপি করুন':'Copy'} ${caption}: ${display}`} title={bn?'ক্লিক করে কপি করুন':'Click to copy'}>{name==='occupation'?<BriefcaseBusiness size={14}/>:name==='email'?<Mail size={14}/>:null}<span className={name==='email'?w.preserveCase:undefined}>{display}</span>{value&&(state==='copied'?<Check className={s.copyIndicator} size={15}/>:<Copy className={s.copyIndicator} size={13}/>)}</button><span className={state==='error'?s.error:s.srOnly} role="status">{state==='copied'?(bn?'কপি হয়েছে':'Copied'):state==='error'?(bn?'কপি করা যায়নি—আবার চেষ্টা করুন':'Copy failed — try again'):''}</span></>;
}
export function MofaReferenceInput({idBase,name,field,saved,bn,canEdit,busy,onSave}:{idBase:string;name:string;field:MofaFieldName;saved:MofaReference;bn:boolean;canEdit:boolean;busy:boolean;onSave:(field:MofaFieldName,value:string)=>Promise<boolean>}){
 const[digits,setDigits]=useState(saved.value),[locked,setLocked]=useState(!!saved.value),[failed,setFailed]=useState(false);
 const input=useRef<HTMLInputElement>(null),committing=useRef(false),mounted=useRef(true),{state,copy,reset}=useCopyFeedback();
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const completed=!!saved.completedAt,prefix=field==='application'?'E':'',fullValue=prefix+(completed?'Payment successfully done':digits);
 async function commit(){if(!canEdit||busy||committing.current||locked||completed)return;if(digits===saved.value){if(digits)setLocked(true);return;}committing.current=true;setFailed(false);const ok=await onSave(field,digits);committing.current=false;if(!mounted.current)return;if(ok){setLocked(!!digits);setFailed(false);}else setFailed(true);}
 function unlock(){if(!canEdit||busy||completed)return;reset();setLocked(false);requestAnimationFrame(()=>{input.current?.focus();input.current?.select();});}
 function change(text:string){if(locked||completed||busy||!canEdit)return;const next=normalizeMofaDigits(text);if(text.trim()&&!next)return;reset();setFailed(false);setDigits(next);}
 return <div className={s.referenceField} data-locked={locked||completed} data-completed={completed}>
  <label htmlFor={`${idBase}-${field}`}>{name} <b className={s.required}>*</b></label>
  <div className={`${s.referenceEntry} ${locked?s.locked:''} ${state==='copied'?s.copied:''} ${completed?s.completed:''}`}>
   {prefix&&<span className={s.numberPrefix} aria-hidden="true">{prefix}</span>}
   {completed?<button type="button" id={`${idBase}-${field}`} className={s.completedValue} onClick={()=>void copy(fullValue)} aria-label={`${name}: Payment successfully done`}>Payment successfully done</button>:<input ref={input} id={`${idBase}-${field}`} required aria-required="true" type="text" inputMode="numeric" readOnly={locked||!canEdit} disabled={busy} value={digits} onChange={e=>change(e.target.value)} onBlur={()=>{void commit();}} onClick={()=>{if(locked&&digits)void copy(fullValue);}} onDoubleClick={unlock} onKeyDown={e=>{if(locked&&(e.key==='Enter'||e.key==='F2')){e.preventDefault();unlock();}else if(locked&&e.key===' '){e.preventDefault();void copy(fullValue);}else if(!locked&&e.key==='Enter'){e.preventDefault();void commit();}}} placeholder={bn?'নম্বর লিখুন':'Enter number'} autoComplete="off" aria-label={prefix?`${name} (E prefix)`:name} aria-describedby={`${idBase}-help-${field}`} title={locked?(bn?'ক্লিকে কপি · ডাবল ক্লিকে এডিট':'Click to copy · Double-click to edit'):undefined}/>}
   <span className={s.referenceState} aria-hidden="true">{completed||state==='copied'?<Check size={15}/>:locked?<LockKeyhole size={14}/>:null}</span>
  </div>
  <small id={`${idBase}-help-${field}`} className={s.srOnly}>{completed?(bn?'সম্পন্ন · লক করা':'Completed · Locked'):busy?(bn?'সংরক্ষণ হচ্ছে…':'Saving…'):!canEdit?(bn?'শুধু দেখা যাবে':'Read only'):locked?(bn?'লক করা · ডাবল ক্লিক বা Enter দিয়ে এডিট':'Locked · Double-click or Enter to edit'):(bn?'নম্বর লিখে ঘর ছাড়লে সংরক্ষণ ও লক হবে':'Leave the field to save and lock')}</small>
  {failed&&<button type="button" className={s.retry} disabled={busy} onClick={()=>{void commit();}}>{bn?'আবার সংরক্ষণ করুন':'Retry save'}</button>}
  <span className={state==='error'?s.error:s.srOnly} role="status">{state==='copied'?(bn?'কপি হয়েছে':'Copied'):state==='error'?(bn?'কপি করা যায়নি—আবার চেষ্টা করুন':'Copy failed — try again'):''}</span>
 </div>;
}
function PassengerPhoto({url,bn}:{url:string|null;bn:boolean}){const[failed,setFailed]=useState(false);return <div className={s.portrait}><label>{bn?'যাত্রীর ছবি':'Photo'} <b className={s.required}>*</b></label><div className={s.photoFrame}>{url&&!failed?<img src={url} alt={bn?'যাত্রীর ছবি':'Passenger photo'} onError={()=>setFailed(true)}/>:<span><ImageOff size={24}/>{bn?'ছবি পাওয়া যায়নি':'Photo unavailable'}</span>}</div>{url&&!failed&&<a className={s.photoDownload} href={`${url}&download=1`} download><Download size={14}/>{bn?'ডাউনলোড':'Download'}</a>}</div>;}
export default function MofaWorkflowCard({row,country,language,send=transport,refreshToken=0,onUpdate,updateDisabled=false,storageOrigin=process.env.NEXT_PUBLIC_SUPABASE_URL??''}:Props){
 const bn=language==='bn',[data,setData]=useState<MofaDetails|null>(null),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[referenceChoice,setReferenceChoice]=useState<{version:string;open:boolean}|null>(null);
 const referenceHeading=useRef<HTMLButtonElement>(null);
 const controllers=useRef(new Set<AbortController>()),open=useRef(false),working=useRef(false),loadingRef=useRef(false),requestRef=useRef<{key:string;id:string}|null>(null),fingerRequest=useRef<{date:string;file:File;id:string}|null>(null),alive=useRef(true);
 const path=`/api/mofa-passengers/${row.id}`,scopeKey=JSON.stringify([row.id,row.passportId,row.passportNo,country]),currentScope=useRef(scopeKey);
 useLayoutEffect(()=>{currentScope.current=scopeKey;alive.current=true;const active=controllers.current;return()=>{alive.current=false;for(const c of active)c.abort();};},[scopeKey]);
 const requestJson=useCallback(async(body?:Record<string,unknown>,suffix='')=>{const c=new AbortController();controllers.current.add(c);try{const r=await send(body?`${path}${suffix}`:`${path}?country=${encodeURIComponent(country)}`,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:c.signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const v=await r.json();if(c.signal.aborted||!alive.current||currentScope.current!==scopeKey)throw new DOMException('Aborted','AbortError');if(!r.ok)throw Error(typeof v.error==='string'?v.error:'MOFA_UNAVAILABLE');return v as unknown;}finally{controllers.current.delete(c);}},[send,path,country,scopeKey]);
 const request=useCallback(async(body?:Record<string,unknown>)=>checkedMofaDetails(await requestJson(body),{id:row.id,passportId:row.passportId,passportNo:row.passportNo},country),[requestJson,country,row.id,row.passportId,row.passportNo]);
 const load=useCallback(async()=>{if(working.current||loadingRef.current)return;loadingRef.current=true;setLoading(true);setError('');try{const next=await request();if(alive.current)setData(next);}catch(e){if(alive.current&&!(e instanceof DOMException&&e.name==='AbortError'))setError('MOFA_LOAD_FAILED');}finally{loadingRef.current=false;if(alive.current)setLoading(false);}},[request]);
 useEffect(()=>{if(open.current)void load();},[refreshToken,load]);
 async function save(field:MofaFieldName,value:string){if(!data?.canEdit||!(data.takamolCompleted||data.manualMofa)||working.current||loadingRef.current)return false;working.current=true;setSaving(true);setError('');const key=JSON.stringify([data.revision,field,value]);if(requestRef.current?.key!==key)requestRef.current={key,id:crypto.randomUUID()};try{const next=await request({country,revision:data.revision,requestId:requestRef.current.id,field,value});if(!alive.current)return false;if(next.revision<=data.revision||(!next.fields[field].completedAt&&next.fields[field].value!==value)||(next.fields[field].completedAt&&value!==''))throw Error('MOFA_SAVE_UNCONFIRMED');setData(next);requestRef.current=null;return true;}catch(e){if(alive.current)setError(e instanceof Error?e.message:'MOFA_SAVE_FAILED');return false;}finally{working.current=false;if(alive.current)setSaving(false);}}
 async function uploadFinger(date:string,file:File){
  if(!data?.canUploadFingerSchedule||!(data.takamolCompleted||data.manualMofa)||data.fingerSchedule||working.current||loadingRef.current)return false;
  working.current=true;setSaving(true);setError('');const activeScope=scopeKey,active=()=>alive.current&&currentScope.current===activeScope;
  if(fingerRequest.current?.date!==date||fingerRequest.current?.file!==file)fingerRequest.current={date,file,id:crypto.randomUUID()};
  try{
   const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest('SHA-256',bytes);if(!active())return false;
   const sha256=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
   const body:FingerUploadBody={country,requestId:fingerRequest.current.id,fingerDate:date,mime:'application/pdf',size:bytes.byteLength,sha256};
   const prepared=checkedFingerUpload(await requestJson(body,'/finger-schedule/prepare'),body,row,data.jobId,storageOrigin,data);if(!active())return false;
   if(!prepared.alreadyUploaded){
    const controller=new AbortController();controllers.current.add(controller);
    try{await send(prepared.uploadUrl!,{method:'PUT',body:bytes,headers:{'Content-Type':'application/pdf','x-upsert':'false'},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal});}catch(e){if(controller.signal.aborted||!active()||e instanceof DOMException&&e.name==='AbortError')throw new DOMException('Aborted','AbortError');/* Finalize checks stored bytes after an uncertain direct upload. */}finally{controllers.current.delete(controller);}
   }
   if(!active())return false;
   const next=checkedMofaDetails(await requestJson(body,'/finger-schedule'),row,country);if(!active())return false;
   if(!next.fingerSchedule||next.fingerSchedule.date!==date)throw Error('FINGER_UPLOAD_UNCONFIRMED');setData(next);revealIncompleteReferences(next);fingerRequest.current=null;return true;
  }catch(e){
   if(!active()||e instanceof DOMException&&e.name==='AbortError')return false;
   try{const recovered=await request();if(recovered.fingerSchedule){setData(recovered);revealIncompleteReferences(recovered);fingerRequest.current=null;setError('FINGER_EXISTING_SCHEDULE');return true;}}catch{/* Keep the selection for an explicit retry. */}
   if(active())setError('FINGER_UPLOAD_UNCONFIRMED');return false;
  }finally{working.current=false;if(active())setSaving(false);}
 }
 const referenceVersion=data?referenceStepVersion(data.fields):'000',referencesOpen=!!(error&&!error.startsWith('FINGER_'))||(referenceChoice?.version===referenceVersion?referenceChoice.open:referenceVersion!=='111');
 function revealIncompleteReferences(next:MofaDetails){const version=referenceStepVersion(next.fields);if(version==='111')return;setReferenceChoice({version,open:true});requestAnimationFrame(()=>{if(alive.current&&currentScope.current===scopeKey)referenceHeading.current?.focus();});}
 const errorText=error==='FINGER_EXISTING_SCHEDULE'?(bn?'আগে সংরক্ষিত শিডিউল দেখানো হচ্ছে।':'The existing saved schedule is shown.'):error==='FINGER_UPLOAD_UNCONFIRMED'?(bn?'শিডিউল সংরক্ষণ নিশ্চিত হয়নি। তারিখ ও PDF রাখা আছে; আবার চেষ্টা করুন।':'Schedule upload was not confirmed. Your date and PDF are retained; please retry.'):error==='MOFA_CHANGED'||error==='WORKFLOW_CHANGED'?(bn?'অন্য জায়গা থেকে তথ্য বদলেছে। অবস্থা হালনাগাদ করে আবার দেখুন। আপনার লেখা এখনও এই ঘরে আছে।':'This record changed elsewhere. Refresh its status before retrying. Your entry is still in the field.'):error==='MOFA_LOAD_FAILED'?(bn?'তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।':'Details could not be loaded. Please retry.'):bn?'সংরক্ষণ নিশ্চিত হয়নি। আপনার লেখা রাখা আছে; আবার সংরক্ষণ করুন অথবা অবস্থা হালনাগাদ করুন।':'Saving was not confirmed. Your entry is retained; retry saving or refresh its status.';
 return <details className={s.card} onToggle={e=>{open.current=e.currentTarget.open;if(open.current&&!data&&!loadingRef.current)void load();}}>
  <summary className={`${s.title} ${w.workflowCardHead}`} data-workflow-header="mofa"><div><h2>{row.name}</h2><p>{row.passportNo}<span>·</span>{bn?'দায়িত্বপ্রাপ্ত স্টাফ':'Assigned staff'}: {row.staff||'—'}</p></div>{data?.takamolCompleted?<span className={`${s.complete} ${w.workflowStatus}`} data-tone={workflowStatusTone('Takamol completed')}><ShieldCheck size={15}/>{bn?'তাকামুল সম্পন্ন':'Takamol completed'}</span>:data?.manualMofa?<span className={`${s.status} ${w.workflowStatus}`} data-tone={workflowStatusTone(row.status)}>{bn?'ম্যানুয়ালি যুক্ত':'Manually added'}</span>:<span className={`${s.status} ${w.workflowStatus}`} data-tone={workflowStatusTone(row.status)}>{row.status}</span>}</summary>
  {loading&&<p className={s.message} role="status">{bn?'যাত্রীর তথ্য আনা হচ্ছে…':'Loading passenger details…'}</p>}
  {error&&<div className={s.message}><p className={s.error} role="alert">{errorText}</p><button type="button" disabled={loading||saving} onClick={()=>void load()}>{bn?'অবস্থা হালনাগাদ':'Refresh status'}</button></div>}
  {data&&<><div className={s.content}><PassengerPhoto key={data.photoUrl??'missing'} url={data.photoUrl} bn={bn}/><div className={s.detailsGrid}>{identityFields.map(([key,en,bangla])=><div className={`${s.readField} ${key==='occupation'?s.occupation:''}`} key={key}><label>{bn?bangla:en} <b className={s.required}>*</b></label><MofaCopyValue name={key} caption={bn?bangla:en} value={data.identity[key]} bn={bn}/></div>)}</div></div>
   <section className={s.referenceSection} data-step="references"><h3 className={s.stepHeading}><button ref={referenceHeading} type="button" className={s.stepToggle} aria-expanded={referencesOpen} aria-controls={`mofa-${row.id}-reference-content`} onClick={()=>setReferenceChoice({version:referenceVersion,open:!referencesOpen})}><span>{bn?'আবেদন ও ট্রানজেকশন নম্বর':'Application & transaction numbers'}</span><span className={s.stepMeta}><span>{referenceVersion.replaceAll('0','').length}/3</span><span className={s.stepIndicator} aria-hidden="true">{referencesOpen?'−':'+'}</span></span></button></h3><div id={`mofa-${row.id}-reference-content`} className={s.stepBody} hidden={!referencesOpen}><div className={s.referenceGrid}>{fieldNames.map(([field,name])=><MofaReferenceInput key={`${field}:${data.fields[field].value}:${data.fields[field].completedAt}`} idBase={`mofa-${row.id}`} name={name} field={field} saved={data.fields[field]} bn={bn} canEdit={data.canEdit&&(data.takamolCompleted||data.manualMofa===true)} busy={saving||loading} onSave={save}/>)}</div>{!data.takamolCompleted&&!data.manualMofa&&<p className={s.note}>{bn?'এই যাত্রীর তাকামুল সম্পন্ন হওয়ার তথ্য এখনও নিশ্চিত হয়নি।':'Takamol completion has not yet been confirmed for this passenger.'}</p>}</div></section>
   <MofaFingerSchedule key={data.fingerSchedule?.uploadedAt??'finger-empty'} idBase={`mofa-${row.id}`} bn={bn} saved={data.fingerSchedule} canUpload={data.canUploadFingerSchedule&&(data.takamolCompleted||data.manualMofa===true)} busy={saving||loading} onUpload={uploadFinger}/>
  </>}
  {onUpdate&&<div className={s.actions}><span>{bn?'ওয়ার্কফ্লোর অবস্থা':'Workflow status'}: <span className={w.workflowStatusText} data-tone={workflowStatusTone(row.status)}>{row.status}</span></span><button type="button" disabled={updateDisabled||saving} onClick={onUpdate}>{bn?'অবস্থা পরিবর্তন':'Update status'}</button></div>}
 </details>;
}
