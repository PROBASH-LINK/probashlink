'use client';
import {AgencyEscalations,CommunicationWorkflow} from './CommunicationWorkflow';
import WhatsAppTemplateReply from './WhatsAppTemplateReply';
import WhatsAppDelivery from '@/components/communication/WhatsAppDelivery';
import Link from 'next/link';
import InquirySearch from './InquirySearch';
import { useRouter } from 'next/navigation';
import InquiryQueue, { AssignmentSummary, inquiryTitle, type Assignment, type QueueData } from './InquiryQueue';
import InquiryWorkPanel, { type InquiryWork } from './InquiryWorkPanel';
import {createClient} from '@/utils/supabase/client';
import InquiryDocuments from "./InquiryDocuments";
import CentralAssistant from "./CentralAssistant";
import { channelName, dhakaTime, ConversationHistory, HandoverCard, type HandoverDetail, type InboxMessage } from "./ConversationHistory";
import {useEffect,useRef,useState} from 'react';
import styles from './messenger.module.css';

type Profile = {
  customer: string | null; channel: string;
  inquiries: { id: string; country: string | null; work: string | null; channel: string; topic_bn?: string | null }[];
  next: string | null;
};
type Activity = { followup: string | null; history: { id: string; decision: string; created_at: string; staff: string }[] };
type Result = QueueData & {
  mode?: 'recorded'; canOpenAssignedReply?: boolean; replyRoutes?: string[];
  linkedWhatsapp?: boolean; handover?: HandoverDetail | null; activity?: Activity; profile?: Profile;
  work?: InquiryWork; lead?: Assignment; messages?: InboxMessage[]; next?: { beforeTime: string; beforeEvent: string } | null;
};

type Props = {
  company: string; pageQuery: string; canReply?: boolean; agencyView?: boolean; central?: boolean;
  canSend: boolean; canOpenMedia: boolean; canDraft?: boolean;
};
export default function AssignedInbox({company,pageQuery,canSend,canOpenMedia,canDraft,central,agencyView=false,canReply=true}: Props){
 const router = useRouter();
 const query = new URLSearchParams(pageQuery);
 const id = query.get('id') || '';
 const [cursor,setCursor]=useState(''),[revision,reload]=useState(0);
 const [data,setData]=useState<Result|null>(null),[error,setError]=useState(''),[draft,setDraft]=useState(''),[status,setStatus]=useState('');
 const [sending,setSending]=useState(false),requestKey=useRef(''),draftVersion=useRef('');
 const [prepared,setPrepared]=useState(false),[review,setReview]=useState(false);
 const submitting=useRef(false);

 const [selectedLinked,setLinked]=useState<boolean|null>(null);
 const originalChannel = data?.profile?.channel || data?.lead?.channel;
 const routes = data?.replyRoutes;
 const originalAvailable = routes === undefined || Boolean(originalChannel && routes.includes(originalChannel));
 const linkedAvailable = data?.linkedWhatsapp === true && (routes === undefined || routes.includes('linked_whatsapp'));
 const linked = selectedLinked ?? (!originalAvailable && linkedAvailable);
 const replyAvailable = linked ? linkedAvailable : originalAvailable;
 const [profileCursor,setProfileCursor]=useState('');
 const [channelHandover,setChannelHandover]=useState<{id:string;version?:string;summary:string|null}|null>(null);
 const endpoint='/api/lead-routing/inbox/'+encodeURIComponent(company);
 useEffect(()=>{
  const controller=new AbortController();
  const q = new URLSearchParams(pageQuery);
  if (id) {
    for (const key of ['view', 'status', 'staff', 'before']) q.delete(key);
    for (const [key, value] of new URLSearchParams(cursor)) q.set(key, value);
  }
  if(profileCursor)q.set('profileBefore',profileCursor);
  let busy=false;
  async function read(){
   if(busy||document.visibilityState==='hidden')return;
   busy=true;
   try{
    const result=await fetch(endpoint+'?'+q,{cache:'no-store',signal:controller.signal});
    if (!result.ok) {
      if (!controller.signal.aborted && [401, 403, 404].includes(result.status)) {
        setData(null); setDraft(''); setPrepared(false); setReview(false); setLinked(null); setChannelHandover(null);
        setStatus(''); requestKey.current=''; draftVersion.current='';
      }
      throw Error();
    }
    const current=await result.json();
    if(!controller.signal.aborted){setData(current);setError('');}
   }catch{if(!controller.signal.aborted){setError('ইনবক্স খোলা যায়নি। সেশন ও অনুমতি যাচাই করে আবার চেষ্টা করুন।');}}
   finally{busy=false;}
  }
  void read();
  // Recheck membership/owner on subsequent reads. The server checks every reply independently.
  const refresh=setInterval(read,30000);
  let unsubscribe:undefined|(()=>void);
  if(central&&!cursor&&!profileCursor){
    void createClient().then(db=>{
      if(controller.signal.aborted)return;
      const subscription=db.channel('assigned-inbox-'+company+'-'+crypto.randomUUID()).on('postgres_changes',
        {event:'*',schema:'public',table:'communication_inbox_revision',filter:'agency=eq.'+company},read).subscribe();
      unsubscribe=()=>{void db.removeChannel(subscription);};
    }).catch(()=>{ /* Timed refresh continues if Realtime is unavailable. */ });
  }
  document.addEventListener('visibilitychange',read);
  return ()=>{controller.abort();unsubscribe?.();clearInterval(refresh);document.removeEventListener('visibilitychange',read);};
 },[endpoint,id,cursor,revision,pageQuery,profileCursor,central,company]);
 function href(changes: Record<string, string>) {
   const next = new URLSearchParams(pageQuery);
   for (const [key, value] of Object.entries(changes)) {
     if (value) next.set(key, value);
     else next.delete(key);
   }
   const search = next.toString();
   return '/management/lead-inbox/' + encodeURIComponent(company) + (search ? '?' + search : '');
 }
 async function queue(){
  if(!replyAvailable||data?.mode==='recorded'||!draft.trim()||submitting.current||prepared||review||(linked&&!data?.linkedWhatsapp))return;
  submitting.current=true;
  setSending(true);setStatus('');
  setLinked(linked);
  requestKey.current ||= crypto.randomUUID();
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,text:draft,requestId:requestKey.current,...(central?{version:draftVersion.current}:{}),...(linked?{channel:'linked_whatsapp'}:{})})});
   const {status:replyStatus,error:replyError}=await result.json();
   if (result.status===403 || result.status===409) {
     setPrepared(false); setDraft(''); draftVersion.current=''; requestKey.current='';
     setStatus(replyError==='CUSTOMER_CONTACT_STOPPED'?'গ্রাহক যোগাযোগ বন্ধ রেখেছেন। উত্তর সারিতে রাখা হয়নি।':replyError==='WEBSITE_CONTACT_STOPPED'?'গ্রাহক ওয়েবসাইটে যোগাযোগ বন্ধ রেখেছেন। উত্তর প্রকাশিত হয়নি।':
       replyError==='REPLY_ROUTE_UNAVAILABLE'?'এই মাধ্যমে এখন উত্তর পাঠানো যাবে না। কথোপকথনের বর্তমান অবস্থা দেখুন।':
       'উত্তর সংরক্ষিত হয়নি। বর্তমান বরাদ্দ ও কথোপকথন আবার দেখুন।'); reload(n=>n+1); return;
   }
   if(!result.ok || !['queued','website','messenger','linked_whatsapp'].includes(replyStatus))throw Error();
   if (replyStatus==='website') {
     setPrepared(false); setDraft(''); requestKey.current='';
     setStatus('ওয়েবসাইটে গ্রাহকের অনুসন্ধানে উত্তর সংরক্ষিত হয়েছে।');
   } else if (canSend) {
     setPrepared(true);
     setStatus(replyStatus==='messenger'?'Messenger-এ পাঠানোর জন্য উত্তর প্রস্তুত।':'WhatsApp-এ পাঠানোর জন্য উত্তর প্রস্তুত।');
   } else {
     setDraft(''); requestKey.current=''; setStatus('উত্তর পাঠানোর সারিতে রাখা হয়েছে।');
   }
   reload(n=>n+1);
  }catch{setStatus('সারিতে রাখা নিশ্চিত করা যায়নি। একই উত্তর আবার চেষ্টা করতে পারেন।');}
  finally{submitting.current=false;setSending(false);}
 }
 async function dispatch(){
  if(!replyAvailable||!canSend||!prepared||review||!requestKey.current||submitting.current||(linked&&!data?.linkedWhatsapp))return;
  submitting.current=true;setSending(true);
  try{
   const response=await fetch(endpoint+'/send',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id,requestId:requestKey.current,...(linked?{channel:'linked_whatsapp'}:{})})});
   const result=await response.json();
   if(!response.ok||result.state!=='accepted')throw Error();
   setStatus(channel==='messenger'?'Messenger API উত্তর গ্রহণ করেছে।':'WhatsApp API উত্তর গ্রহণ করেছে।');setPrepared(false);setDraft('');requestKey.current='';reload(n=>n+1);
  }catch{
   setReview(true);setStatus('পাঠানোর ফল যাচাই বাকি। পর্যালোচনার রেফারেন্স '+requestKey.current);
  }finally{submitting.current=false;setSending(false);}
 }
 const recorded = data?.mode === 'recorded';
 const dedicatedTakeover = central && (originalChannel === 'messenger' || originalChannel === 'whatsapp') &&
   (!data?.lead?.channel || data.lead.channel === originalChannel);
 const currentChannelHandover = channelHandover?.id === id && channelHandover.version === data?.lead?.version ? channelHandover : null;
 async function takeOver(){
   if(submitting.current||agencyView||!canReply||!data||(dedicatedTakeover?!canSend:!data.handover))return;
   submitting.current=true;setSending(true);setStatus('');
   try{
     if(dedicatedTakeover){
       const res=await fetch(endpoint+(originalChannel==='whatsapp'?'/whatsapp-takeover':'/page-takeover'),{method:'POST',cache:'no-store',
         headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
       if(!res.ok)throw Error();
       const result=await res.json();
       if(result?.state!=='staff_active')throw Error();
       setChannelHandover({id,version:data.lead?.version,summary:typeof result.summary==='string'?result.summary:null});
     }else{
       const res=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action:'takeover'})});
       if(!res.ok)throw Error();
       const result=await res.json();
       if(result.handover?.state!=='staff_active')throw Error();
       setData(current=>current?{...current,handover:result.handover}:current);
     }
     setStatus('কথোপকথনের দায়িত্ব আপনার কাছে এসেছে।');
   }catch{setStatus('দায়িত্ব হস্তান্তর নিশ্চিত হয়নি। বর্তমান অবস্থা দেখুন।');}
   finally{submitting.current=false;setSending(false);reload(n=>n+1);}
 }
 const intakeOnly = central && (data?.lead?.channel === 'lead_ads' || originalChannel === 'lead_ads');
 const channel = linked ? 'whatsapp' : originalChannel;
 const workflowChannel=originalChannel;
 const showWorkflow=central&&!recorded&&(workflowChannel==='website'||workflowChannel==='whatsapp');
 const provider = !central || channel === 'whatsapp' || channel === 'messenger';
 const showDocuments = !recorded && !agencyView && central && id && !error && data;
 const hasContext = Boolean(showDocuments || (data?.profile && (data.profile.inquiries.length || profileCursor)) ||
   (data?.work && data.lead?.version) || data?.activity?.history.length);
 return <section className="space-y-3 rounded-xl border p-4" aria-label={agencyView?"Agency inbox":"Assigned inquiries"}>
  {!recorded&&central&&agencyView&&!id&&data&&!error&&<AgencyEscalations key={endpoint} endpoint={endpoint} openInquiry={value=>router.push(href({id:value}))}/>}
  {!recorded && central && !id && !error && data && <InquirySearch endpoint={endpoint} agencyView={agencyView} href={found=>href({id:found})}/>}
  {id && <Link prefetch={false} href={href({ id: '' })} className="underline">← {agencyView?'এজেন্সির অনুসন্ধান':'আমার অনুসন্ধান'}</Link>}
  {recorded && !error && <p role="status">বর্তমান বরাদ্দ ও সংরক্ষিত কথোপকথনের ইতিহাস। এই দৃশ্যে উত্তর পাঠানো ও কাজের ফিল্টার অনুপলব্ধ।</p>}
  {error && <p role="alert">{error} <button onClick={() => reload(n => n + 1)}>আবার চেষ্টা করুন</button></p>}
  <div hidden={Boolean(error)} className="space-y-3">
   {!data ? <p role="status">ইনবক্স খোলা হচ্ছে…</p>
   : !id ? <InquiryQueue data={data} central={Boolean(central && !recorded)} agencyView={agencyView}
      view={query.get('view') || ''} staff={query.get('staff') || ''} status={query.get('status') || ''} before={query.get('before') || ''}
      href={href} filter={changes => router.push(href(changes))}/>
   : <>
    <h2 className="text-lg font-semibold">{inquiryTitle(data.lead ?? { id })}</h2>
    {data.lead && <AssignmentSummary lead={data.lead}/>}
    <div className={styles.conversationLayout} data-has-context={hasContext || undefined}>
    <div className={styles.conversationPane}>
    {central && agencyView && canReply && canSend && !intakeOnly && data.canOpenAssignedReply===true && data.lead?.id===id &&
      <Link prefetch={false} className="inline-flex items-center py-2 font-medium underline"
        href={'/management/lead-inbox/'+encodeURIComponent(company)+'?'+new URLSearchParams({id})}>
        আমার বরাদ্দ ইনবক্সে উত্তর খুলুন
      </Link>}
    {central && !agencyView && canSend && canReply && !recorded && data.lead?.open !== false && originalChannel === 'whatsapp' &&
      <WhatsAppTemplateReply key={company+':'+id} id={id} endpoint={endpoint}/>}
    {central && !agencyView && data.profile && (originalChannel === 'whatsapp' || data.linkedWhatsapp) &&
      <WhatsAppDelivery key={company+':'+id} agency={company} inquiry={id}/>}
    {showWorkflow&&<CommunicationWorkflow key={company+id} endpoint={endpoint} id={id} editable={!agencyView&&canReply&&data.lead?.open!==false} canSend={canSend}/>}
    {!showWorkflow && data.handover && <HandoverCard detail={dedicatedTakeover && currentChannelHandover ?
      {...data.handover,state:'staff_active',summary:currentChannelHandover.summary ?? data.handover.summary} : data.handover}
      busy={sending} onTakeover={!dedicatedTakeover&&!agencyView&&canReply?takeOver:undefined}/>}
    {!recorded&&!showWorkflow&&dedicatedTakeover&&!agencyView&&canSend&&canReply&&<section>
      {currentChannelHandover ? !data.handover&&<><p role="status">কথোপকথন গ্রহণ করেছেন। AI-এর স্বয়ংক্রিয় উত্তর বন্ধ।</p>
        {currentChannelHandover.summary&&<p>হস্তান্তরের সারাংশ · {currentChannelHandover.summary}</p>}</> :
        <button type="button" disabled={sending} onClick={()=>void takeOver()}>
          {data.handover?.state==='staff_active'||data.activity?.history.some(item=>item.decision===(originalChannel==='whatsapp'?'official_whatsapp_staff_takeover':'official_page_staff_takeover'))?
            'হস্তান্তরের সারাংশ দেখুন':'কথোপকথন গ্রহণ করুন'}
        </button>}
    </section>}
    {data.messages&&<ConversationHistory messages={data.messages} mediaUrl={!recorded&&!agencyView&&canOpenMedia?(event)=>endpoint+'/media?'+new URLSearchParams({id,event}):undefined}/>}
    {data.next&&<button onClick={()=>setCursor(new URLSearchParams(data.next!).toString())}>আগের বার্তা</button>}{cursor&&<button onClick={()=>setCursor('')}>সাম্প্রতিক বার্তা</button>}
    {intakeOnly&&<p className="text-sm">Facebook Lead Ads ফর্ম থেকে পাওয়া অনুসন্ধান। ফর্মের উত্তরে প্রযোজ্য সম্মতি দেখে পরবর্তী যোগাযোগের মাধ্যম নির্ধারণ করুন।</p>}
    {!recorded&&!intakeOnly&&!agencyView&&canReply&&!replyAvailable&&<p role="status">এই কথোপকথনে বর্তমানে সাধারণ উত্তর পাঠানোর অনুমতি নেই।</p>}
    {!recorded&&!intakeOnly&&!agencyView&&canReply&&replyAvailable&&<form aria-label="গ্রাহককে উত্তর" className="space-y-2 rounded-lg border p-3" onSubmit={e=>{e.preventDefault();void queue();}}>
     <h3 className="font-semibold">গ্রাহককে উত্তর</h3>
     {central && <p className="text-sm">{channel==='website'?'এই অনুসন্ধানের ওয়েবসাইট রসিদে প্রকাশ হবে।':
       channel==='messenger'?'এই গ্রাহকের Messenger Page কথোপকথনে পাঠানো হবে।':
       channel==='whatsapp'?'কেন্দ্রীয় WhatsApp +880 1321-586501 থেকে এই গ্রাহকের কাছে পাঠানো হবে।':null}</p>}
     {originalAvailable&&linkedAvailable&&<label>উত্তরের মাধ্যম <select value={linked?'whatsapp':'original'} disabled={sending||prepared||review}
       onChange={event=>{setLinked(event.target.value==='whatsapp');requestKey.current='';setStatus('');}}>
       <option value="original">{channelName(originalChannel)}</option>
       <option value="whatsapp">গ্রাহকের সম্মত WhatsApp</option></select></label>}
     {canDraft && id && !error && data.lead?.open===true && data.lead.version && !currentChannelHandover &&
       (!data.handover || data.handover.state==='ai') &&
       <CentralAssistant key={company+':'+id+':'+data.lead.version} company={company} id={id} version={data.lead.version}
         canApply={!draft.trim()&&!sending&&!prepared&&!review} onApply={suggestion=>{
           if(draft.trim()||sending||prepared||review)return;
           draftVersion.current=data.lead?.version??'';
           requestKey.current='';setStatus('');setDraft(suggestion);
         }}/>}
     <label>উত্তর <textarea className="block w-full rounded border p-2" value={draft} maxLength={1900} disabled={sending||prepared||review} required onChange={e=>{if(!draft.trim())draftVersion.current=data.lead?.version??'';setDraft(e.target.value);requestKey.current='';setStatus('');}}/></label>
     {!prepared&&<button disabled={!draft.trim()||sending||review||(linked&&!data.linkedWhatsapp)}>{channel==='website'?'ওয়েবসাইটে উত্তর দিন':canSend&&provider?'উত্তর প্রস্তুত করুন':'উত্তর সারিতে রাখুন'}</button>}
    </form>}{!recorded&&!agencyView&&replyAvailable&&provider&&canSend&&prepared&&!review&&<button disabled={sending} onClick={()=>void dispatch()}>{channel==='messenger'?'Messenger-এ উত্তর পাঠান':'WhatsApp-এ উত্তর পাঠান'}</button>}{status&&<p role="status">{status}</p>}
    </div>
    {hasContext && <aside className={styles.contextPane} aria-label="গ্রাহকের কাজ ও নথি">
      <h3 className="font-semibold">গ্রাহকের কাজ ও নথি</h3>
      {data.profile && (data.profile.inquiries.length > 0 || profileCursor) && <details className="rounded border p-3">
        <summary>এই গ্রাহকের অনুসন্ধান</summary>
        <ul className="space-y-1">{data.profile.inquiries.map(item => <li key={item.id}>
          {item.id === id ? <strong>{inquiryTitle(item)}</strong> : <Link prefetch={false} className="underline" href={href({ id: item.id })}>
            {inquiryTitle(item)}</Link>} · {channelName(item.channel)}
        </li>)}</ul>
        {data.profile.next && <button className="underline" onClick={() => setProfileCursor(data.profile!.next!)}>আরও অনুসন্ধান</button>}
        {profileCursor && <button className="ml-2 underline" onClick={() => setProfileCursor('')}>সাম্প্রতিক অনুসন্ধান</button>}
      </details>}
      {data.work && data.lead?.version && <InquiryWorkPanel key={id + ':' + data.lead.version} work={data.work}
        id={id} version={data.lead.version} endpoint={endpoint} editable={!agencyView && canReply && data.lead.open !== false}
        refresh={() => reload(n => n+1)} onSaved={work => {
          setData(current => current ? {...current, work} : current);
          reload(n => n+1);
        }}/>}
      {!!data.activity?.history.length && <details className="rounded border p-3"><summary>বরাদ্দ ও পরিবর্তনের ইতিহাস</summary>
        <ul>{data.activity.history.map(h => <li key={h.id}>
          <time dateTime={h.created_at}>{dhakaTime(h.created_at)} (ঢাকা)</time> · {h.staff} · {h.decision.replaceAll('_', ' ')}
        </li>)}</ul>
      </details>}
      {showDocuments && <InquiryDocuments key={company+":"+id} company={company} id={id}/>}
    </aside>}
    </div>
   </>}
  </div>
 </section>;
}
