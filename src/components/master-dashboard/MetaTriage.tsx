'use client';
import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {AlertCircle,Ban,CheckCircle2,Link2,MessageCircle,MessageSquare,Phone,RefreshCw,Search,ShieldCheck} from 'lucide-react';
import {inquiryLabel,parseBindResult,parseTriageResponse,topicLabel,validTriageEvidence,type BindKind,type MetaTriage as Triage,type TriageInquiry} from '@/lib/lead-routing/meta-triage';
import s from './meta-triage.module.css';

const languageKey='probashlink-master-language';
function readLanguage():'bn'|'en'{try{return localStorage.getItem(languageKey)==='en'?'en':'bn';}catch{return 'bn';}}
function subscribeLanguage(callback:()=>void){window.addEventListener(languageKey,callback);window.addEventListener('storage',callback);return()=>{window.removeEventListener(languageKey,callback);window.removeEventListener('storage',callback);};}

type Draft={inquiry:string;evidence:string};
type Notice={tone:'ok'|'error';code:string;detail?:string};
const emptyDraft:Draft={inquiry:'',evidence:''};
const when=(value:string,language:'bn'|'en')=>new Date(value).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const channelName:Record<string,string>={whatsapp:'WhatsApp',messenger:'Messenger',comment:'Facebook comment',call:'WhatsApp call'};

/** Master-only. Lists Meta messages, comments and calls that no agency inbox can see yet
 * and binds each one to a verified inquiry. The Central RPCs own the decision rules. */
export default function MetaTriage() {
 const language=useSyncExternalStore(subscribeLanguage,readLanguage,()=>'bn' as const),t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [data,setData]=useState<(Triage&{readOnly:boolean})|null>(null),[loadError,setLoadError]=useState(''),[revision,setRevision]=useState(0),[settled,setSettled]=useState(-1);
 const [drafts,setDrafts]=useState<Record<string,Draft>>({}),[busy,setBusy]=useState(''),[notice,setNotice]=useState<Notice|null>(null),[filter,setFilter]=useState('');
 const loading=settled!==revision;
 const decisionLock=useRef(false);

 useEffect(()=>{
  const abort=new AbortController();
  fetch('/api/admin/meta-triage',{cache:'no-store',signal:abort.signal}).then(async response=>{
   const body:unknown=await response.json().catch(()=>null);
   const code=typeof body==='object'&&body!==null&&'error' in body&&typeof body.error==='string'?body.error:'';
   if(!response.ok)throw Error(code||'META_TRIAGE_UNAVAILABLE');
   const parsed=parseTriageResponse(body);
   if(!parsed)throw Error('META_TRIAGE_UNAVAILABLE');
   if(abort.signal.aborted)return;
   setData(parsed);
   setLoadError('');
  }).catch((error:Error)=>{if(!abort.signal.aborted)setLoadError(error.message||'META_TRIAGE_UNAVAILABLE');})
   .finally(()=>{if(!abort.signal.aborted)setSettled(revision);});
  return ()=>abort.abort();
 },[revision]);

 const inquiries=useMemo(()=>{
  const rows=data?.inquiries??[],needle=filter.trim().toLowerCase();
  if(!needle)return rows;
  return rows.filter(row=>[row.id,row.agency,row.staff,topicLabel(row.topic)??'',row.peers??''].join(' ').toLowerCase().includes(needle));
 },[data,filter]);

 const describe=(code:string)=>({
  META_TRIAGE_DENIED:t('এই কাজের জন্য যাচাই করা Master অ্যাক্সেস দরকার।','Verified Master access is required for this action.'),
  PREVIEW_READ_ONLY:t('এই পরিবেশে শুধু দেখা যায়; বাঁধা যায় না।','This environment is read-only; binding is disabled.'),
  META_TRIAGE_STATE_CHANGED:t('রেকর্ডটি ইতিমধ্যে বদলেছে বা বাঁধা হয়েছে। হালনাগাদ করুন।','The record already changed or was bound. Refresh the list.'),
  META_TRIAGE_RECORD_NOT_FOUND:t('রেকর্ডটি আর triage-এ নেই।','The record is no longer in triage.'),
  INVALID_TRIAGE:t('অনুরোধটি অসম্পূর্ণ। inquiry ও evidence দিন।','The request is incomplete. Choose an inquiry and add evidence.'),
  CENTRAL_AUTH_NOT_CONFIGURED:t('এই সার্ভার Central-এর সাথে যুক্ত নয়।','This server is not connected to Central.'),
  EVIDENCE_REQUIRED:t('সিদ্ধান্তের কারণ লিখুন: বার্তার জন্য অন্তত ৫ অক্ষর।','Add decision evidence: at least 5 characters for messages.'),
  INQUIRY_REQUIRED:t('প্রথমে একটি inquiry বেছে নিন।','Choose an inquiry first.'),
  BOUND:t('অনুমোদিত inquiry-তে যুক্ত হয়েছে। Staff access ও reply বিদ্যমান permission-এর অধীন।','Approved and bound to the existing assignment. Staff access and replies follow existing permissions.'),
  DISMISSED:t('এই বার্তা বাতিল হিসেবে audit-এ সংরক্ষিত; নতুন assignment হয়নি।','This event was dismissed and audited; no assignment was created.'),
 } as Record<string,string>)[code]??t('Central এখন সাড়া দিচ্ছে না। একটু পরে আবার চেষ্টা করুন।','Central is not responding. Try again shortly.');

 const draftKey=(kind:Exclude<BindKind,'dismiss'>,id:string)=>`${kind}:${id}`;
 const draftOf=(key:string)=>drafts[key]??emptyDraft;
 const setDraft=(key:string,patch:Partial<Draft>)=>setDrafts(current=>({...current,[key]:{...draftOf(key),...patch}}));

 async function decide(kind:BindKind,id:string) {
  if(!data||busy||decisionLock.current||data.readOnly||loading||loadError)return;
  const key=draftKey(kind==='dismiss'?'message':kind,id),draft=draftOf(key),evidence=draft.evidence.trim();
  const inquiry:TriageInquiry|null=kind==='dismiss'?null:data.inquiries.find(row=>row.id===draft.inquiry)??null;
  if(kind!=='dismiss'&&!inquiry){setNotice({tone:'error',code:'INQUIRY_REQUIRED'});return;}
  if(!validTriageEvidence(kind,evidence)){setNotice({tone:'error',code:'EVIDENCE_REQUIRED'});return;}
  decisionLock.current=true;setBusy(key);setNotice(null);
  try {
   const response=await fetch('/api/admin/meta-triage',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({kind,id,inquiry:inquiry?.id??null,version:inquiry?.version??null,evidence})});
   const body:unknown=await response.json().catch(()=>null);
   const code=typeof body==='object'&&body!==null&&'error' in body&&typeof body.error==='string'?body.error:'';
   if(!response.ok)throw Error(code||'META_TRIAGE_UNAVAILABLE');
   if(!parseBindResult(body,{kind,id,inquiry:inquiry?.id??null,version:inquiry?.version??null,evidence}))throw Error('META_TRIAGE_UNAVAILABLE');
   setData(current=>current?{...current,
    messages:kind==='message'||kind==='dismiss'?current.messages.filter(row=>row.id!==id):current.messages,
    interactions:kind==='comment'||kind==='call'?current.interactions.filter(row=>!(row.surface===kind&&row.id===id)):current.interactions}:current);
   setDrafts(current=>{const next={...current};delete next[key];return next;});
   setNotice({tone:'ok',code:kind==='dismiss'?'DISMISSED':'BOUND',detail:inquiry?inquiryLabel(inquiry):undefined});
   setRevision(value=>value+1);
  } catch(error) {
   setNotice({tone:'error',code:error instanceof Error?error.message:'META_TRIAGE_UNAVAILABLE'});
   if(error instanceof Error&&error.message==='META_TRIAGE_STATE_CHANGED')setRevision(value=>value+1);
  } finally {decisionLock.current=false;setBusy('');}
 }

 function decision(kind:Exclude<BindKind,'dismiss'>,id:string,allowDismiss:boolean) {
  const key=draftKey(kind,id),draft=draftOf(key),disabled=Boolean(busy)||Boolean(data?.readOnly)||loading||Boolean(loadError);
  return <div className={s.decision}>
   <label><span>{t('Inquiry','Inquiry')}</span>
    <select value={draft.inquiry} disabled={disabled} onChange={event=>setDraft(key,{inquiry:event.target.value})}>
     <option value="">{inquiries.length?t('বেছে নিন…','Choose…'):t('মিলে এমন inquiry নেই','No matching inquiry')}</option>
     {inquiries.map(row=><option key={row.id} value={row.id}>{inquiryLabel(row)}{row.peers?` · ${row.peers}`:''}</option>)}
    </select></label>
   <label><span>{t('Evidence','Evidence')}</span>
    <input value={draft.evidence} maxLength={500} disabled={disabled} placeholder={t('যেমন: একই নম্বর থেকে #28-এর কাস্টমার','e.g. same number as the customer of #28')}
     onChange={event=>setDraft(key,{evidence:event.target.value})}/></label>
   <div className={s.buttons}>
    <button type="button" className={s.primary} disabled={disabled} onClick={()=>void decide(kind,id)}><Link2 size={14}/>{busy===key?t('বাঁধা হচ্ছে…','Binding…'):kind==='message'?t('অনুমোদন ও inquiry-তে যুক্ত করুন','Approve & bind'):t('Inquiry-তে বাঁধুন','Bind to inquiry')}</button>
    {allowDismiss&&<button type="button" className={s.ghost} disabled={disabled} onClick={()=>void decide('dismiss',id)}><Ban size={14}/>{t('প্রত্যাখ্যান','Reject')}</button>}
   </div>
  </div>;
 }

 const total=(data?.messages.length??0)+(data?.interactions.length??0);
 return <section className={s.triage} aria-labelledby="meta-triage-title">
  <header className={s.heading}>
   <div>
    <p className={s.eyebrow}>Master · Central</p>
    <h1 id="meta-triage-title">{t('Master অনুমোদন কিউ','Master approval queue')}{data&&<span className={s.count}>{total}</span>}</h1>
    <p className={s.lead}>{t('নতুন নম্বর বা অচেনা কমেন্ট প্রথমে এখানে আসে। সঠিক inquiry-তে না বাঁধা পর্যন্ত কোনো স্টাফ এগুলো দেখতে পায় না।','New numbers and unknown comments land here first. No staff member can see them until they are bound to the right inquiry.')}</p>
   </div>
   <button type="button" className={s.secondary} disabled={loading} onClick={()=>setRevision(value=>value+1)}><RefreshCw size={15} className={loading?s.spinning:undefined}/>{t('হালনাগাদ','Refresh')}</button>
  </header>

  <p className={s.banner}>{t('Hold: সিদ্ধান্ত না হওয়া বার্তা Central-এ থাকে। আলাদা audited Hold action এই contract-এ নেই; অনুমোদন কেবল আগে থেকে বরাদ্দ করা inquiry-তে যুক্ত করে, নতুন lead বা routing তৈরি করে না।','Hold: undecided messages remain in Central. This contract has no separate audited Hold action; approval binds an existing assigned inquiry and does not create leads or activate routing.')}</p>
  {data?.readOnly&&<p className={s.banner}><ShieldCheck size={15}/>{describe('PREVIEW_READ_ONLY')}</p>}
  {loadError&&<p className={`${s.banner} ${s.bannerError}`} role="alert"><AlertCircle size={15}/>{describe(loadError)}</p>}
  {notice&&<p className={`${s.banner} ${notice.tone==='error'?s.bannerError:s.bannerOk}`} role="status">{notice.tone==='ok'?<CheckCircle2 size={15}/>:<AlertCircle size={15}/>}{describe(notice.code)}{notice.detail?` (${notice.detail})`:''}</p>}

  <div className={s.toolbar}>
   <label className={s.search}><Search size={15}/><input value={filter} onChange={event=>setFilter(event.target.value)} placeholder={t('Inquiry খুঁজুন: নম্বর, এজেন্সি, স্টাফ, বিষয়','Find an inquiry: id, agency, staff, topic')} aria-label={t('Inquiry খুঁজুন','Find inquiry')}/></label>
   <span className={s.meta}>{data?t(`${inquiries.length}টি খোলা inquiry বাছাইযোগ্য`,`${inquiries.length} open inquiries available`):loading?t('আসছে…','Loading…'):''}</span>
  </div>

  <section className={s.card} aria-labelledby="meta-triage-messages">
   <h2 id="meta-triage-messages"><MessageSquare size={17}/>{t('WhatsApp ও Messenger বার্তা','WhatsApp and Messenger messages')}<span className={s.count}>{data?data.messages.length:'—'}</span></h2>
   {loading&&!data?<p className={s.empty} role="status">{t('Central থেকে আনা হচ্ছে…','Loading from Central…')}</p>:
    !data?<p className={s.empty}>{t('তথ্য পাওয়া যায়নি।','Data unavailable.')}</p>:
    !data.messages.length?<p className={s.empty}>{t('কোনো অমীমাংসিত বার্তা নেই।','No unbound messages.')}</p>:
    <ul className={s.rows}>{data.messages.map(row=><li key={row.id} className={s.row}>
     <div className={s.summary}>
      <span className={s.pill} data-channel={row.channel}>{channelName[row.channel]??row.channel}</span>
      <strong>{row.peer}</strong>
      <time dateTime={row.receivedAt}>{when(row.receivedAt,language)}</time>
      <small>{t('ইভেন্ট','event')} #{row.id} · {t('অ্যাকাউন্ট','account')} {row.account}</small>
      <p className={s.body}>{row.preview??t('(লেখা ছাড়া বার্তা: মিডিয়া বা স্টিকার)','(message without text: media or sticker)')}</p>
     </div>
     {decision('message',row.id,true)}
    </li>)}</ul>}
  </section>

  <section className={s.card} aria-labelledby="meta-triage-interactions">
   <h2 id="meta-triage-interactions"><MessageCircle size={17}/>{t('Page কমেন্ট ও কল','Page comments and calls')}<span className={s.count}>{data?data.interactions.length:'—'}</span></h2>
   {loading&&!data?<p className={s.empty} role="status">{t('Central থেকে আনা হচ্ছে…','Loading from Central…')}</p>:
    !data?<p className={s.empty}>{t('তথ্য পাওয়া যায়নি।','Data unavailable.')}</p>:
    !data.interactions.length?<p className={s.empty}>{t('কোনো অমীমাংসিত কমেন্ট বা কল নেই।','No unbound comments or calls.')}</p>:
    <ul className={s.rows}>{data.interactions.map(row=><li key={`${row.surface}:${row.id}`} className={s.row}>
     <div className={s.summary}>
      <span className={s.pill} data-channel={row.surface}>{row.surface==='call'?<Phone size={12}/>:<MessageCircle size={12}/>}{channelName[row.surface]}</span>
      <strong>{row.surface==='call'?row.peer??row.id:row.post?`${t('পোস্ট','post')} ${row.post}`:row.id}</strong>
      <time dateTime={row.observedAt}>{when(row.observedAt,language)}</time>
      <small>{row.surface==='comment'?`${t('কমেন্ট','comment')} ${row.id}${row.parent?` · ${t('উত্তর','reply to')} ${row.parent}`:''}`:row.id} · {row.state}</small>
      {row.body&&<p className={s.body}>{row.body}</p>}
     </div>
     {decision(row.surface,row.id,false)}
    </li>)}</ul>}
  </section>
 </section>;
}
