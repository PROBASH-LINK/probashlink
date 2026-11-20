'use client';
import {AgencyEscalations,CommunicationWorkflow} from './CommunicationWorkflow';
import WhatsAppTemplateReply from './WhatsAppTemplateReply';
import WhatsAppDelivery from '@/components/communication/WhatsAppDelivery';
import {createClient} from '@/utils/supabase/client';
import CentralAssistant from "./CentralAssistant";
import {useEffect,useRef,useState} from 'react';

type Grant={id:string;staff:string;channel?:string;country?:string;work?:string;open?:boolean};
type Profile={customer:string|null;channel:string;inquiries:{id:string;country:string|null;work:string|null;channel:string}[];next:string|null};
type Message={provider_event:string;occurred_at:string;body:string;kind:string};
type Activity={followup:string|null;history:{id:string;decision:string;created_at:string;staff:string}[]};
type Result={linkedWhatsapp?:boolean;activity?:Activity;profile?:Profile;lead?:Grant;assignments?:Grant[];messages?:Message[];nextBefore?:string|null;next?:{beforeTime:string;beforeEvent:string}|null};

export default function AssignedInbox({company,canSend,canOpenMedia,canDraft,central,agencyView=false,canReply=true}:{company:string;canReply?:boolean;agencyView?:boolean;central?:boolean;canSend:boolean;canOpenMedia:boolean;canDraft?:boolean}){
 const [id,setId]=useState(''),[cursor,setCursor]=useState(''),[revision,reload]=useState(0);
 const [data,setData]=useState<Result|null>(null),[error,setError]=useState(''),[draft,setDraft]=useState(''),[status,setStatus]=useState('');
 const [sending,setSending]=useState(false),requestKey=useRef('');
 const [prepared,setPrepared]=useState(false),[review,setReview]=useState(false);
 const submitting=useRef(false);
 const scope=useRef(0);
 const [linked,setLinked]=useState(false);
 const [profileCursor,setProfileCursor]=useState('');
 const [handover,setHandover]=useState<{summary:string|null}|null>(null);
 const endpoint='/api/lead-routing/inbox/'+company;
 useEffect(()=>{
  const controller=new AbortController();
  const q=new URLSearchParams(cursor);
  if(id)q.set('id',id);
  if(agencyView)q.set('scope','agency');
  if(profileCursor)q.set('profileBefore',profileCursor);
  let busy=false;
  async function read(){
   if(busy||document.visibilityState==='hidden')return;
   busy=true;
   try{
    const result=await fetch(endpoint+'?'+q,{cache:'no-store',signal:controller.signal});
    if(!result.ok)throw Error();
    const current=await result.json();
    if(!controller.signal.aborted){setData(current);setError('');}
   }catch{if(!controller.signal.aborted){setData(null);setError('ইনবক্স খোলা যায়নি। সেশন ও অনুমতি যাচাই করে আবার চেষ্টা করুন।');}}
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
 },[endpoint,id,cursor,revision,agencyView,profileCursor,central,company]);
 function navigate(next:string,after=''){
  if(submitting.current)return;
  scope.current++;setPrepared(false);setReview(false);setHandover(null);
  setProfileCursor('');setLinked(false);setId(next);setCursor(after);setData(null);setError('');setDraft('');requestKey.current='';setStatus('');setSending(false);
 }
 async function queue(){
  if(!draft.trim()||submitting.current||prepared||review||(linked&&!data?.linkedWhatsapp))return;
  submitting.current=true;
  setSending(true);setStatus('');
  requestKey.current ||= crypto.randomUUID();
  const active=scope.current;
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,text:draft,requestId:requestKey.current,...(linked?{channel:'linked_whatsapp'}:{})})});
   const {status:replyStatus}=await result.json();
   if(!result.ok || !['queued','website','messenger','linked_whatsapp'].includes(replyStatus))throw Error();
   if(scope.current===active){
    if(replyStatus==='website'){setPrepared(false);setDraft('');requestKey.current='';setStatus('ওয়েবসাইটে গ্রাহকের অনুসন্ধানে উত্তর সংরক্ষিত হয়েছে।');reload(n=>n+1);}
    else if(canSend){setPrepared(true);setStatus(replyStatus==='messenger'?'Messenger-এ পাঠানোর জন্য উত্তর প্রস্তুত।':'WhatsApp-এ পাঠানোর জন্য উত্তর প্রস্তুত।');}
    else {setDraft('');requestKey.current='';setStatus('উত্তর পাঠানোর সারিতে রাখা হয়েছে।');}
   }
  }catch{if(scope.current===active)setStatus('সারিতে রাখা নিশ্চিত করা যায়নি। একই উত্তর আবার চেষ্টা করতে পারেন।');}
  finally{submitting.current=false;if(scope.current===active)setSending(false);}
 }
 async function dispatch(){
  if(!canSend||!prepared||review||!requestKey.current||submitting.current||(linked&&!data?.linkedWhatsapp))return;
  submitting.current=true;setSending(true);
  const active=scope.current;
  try{
   const response=await fetch(endpoint+'/send',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id,requestId:requestKey.current,...(linked?{channel:'linked_whatsapp'}:{})})});
   const result=await response.json();
   if(!response.ok||result.state!=='accepted')throw Error();
   if(scope.current===active){setStatus(channel==='messenger'?'Messenger API উত্তর গ্রহণ করেছে।':'WhatsApp API উত্তর গ্রহণ করেছে।');setPrepared(false);setDraft('');requestKey.current='';}
  }catch{
   if(scope.current===active){setReview(true);setStatus('পাঠানোর ফল যাচাই বাকি। পর্যালোচনার রেফারেন্স '+requestKey.current);}
  }finally{submitting.current=false;if(scope.current===active)setSending(false);}
 }
 const takeoverChannel=data?.profile?.channel;
 const canTakeOverChannel=takeoverChannel==='messenger'||takeoverChannel==='whatsapp';
 async function takeOverChannel(){
   if(submitting.current||!central||agencyView||!canSend||!canReply||!canTakeOverChannel)return;
   submitting.current=true;
   setSending(true);
   setStatus('');
   const active=scope.current;
   try{
     const response=await fetch(endpoint+(takeoverChannel==='whatsapp'?'/whatsapp-takeover':'/page-takeover'),{method:'POST',cache:'no-store',
       headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
     if(!response.ok)throw Error();
     const result=await response.json();
     if(result?.state!=='staff_active')throw Error();
     if(scope.current===active){
       setHandover({summary:typeof result.summary==='string'?result.summary:null});
       reload(n=>n+1);
     }
   }catch{
     if(scope.current===active)setStatus('কথোপকথন গ্রহণ নিশ্চিত করা যায়নি। বর্তমান বরাদ্দ ও সংযোগ যাচাই করুন।');
   }finally{
     submitting.current=false;
     if(scope.current===active)setSending(false);
   }
 }
 async function setFollowup(due:string|null){
   if(submitting.current||!data?.activity)return;
   submitting.current=true;setSending(true);
   try{
     const res=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({id,due,expected:data.activity.followup})});
     if(!res.ok)throw Error();reload(v=>v+1);setStatus(due?'ফলো-আপ সংরক্ষিত হয়েছে।':'ফলো-আপ সরানো হয়েছে।');
   }catch{setStatus('ফলো-আপ সংরক্ষণ নিশ্চিত হয়নি। সর্বশেষ তথ্য দেখে আবার চেষ্টা করুন।');reload(v=>v+1);}
   finally{submitting.current=false;setSending(false);}
 }
 const channel=linked?'whatsapp':data?.profile?.channel||data?.lead?.channel;
 const workflowChannel=data?.profile?.channel||data?.lead?.channel;
 const showWorkflow=central&&(workflowChannel==='website'||workflowChannel==='whatsapp');
 const provider=!central||channel==='whatsapp'||channel==='messenger';
 return <section className="space-y-3 rounded-xl border p-4" aria-label={agencyView?"Agency inbox":"Assigned inquiries"}>
  {central&&agencyView&&!id&&data&&!error&&<AgencyEscalations key={endpoint} endpoint={endpoint} openInquiry={value=>navigate(value)}/>}
  {id&&<button onClick={()=>navigate('')}>← {agencyView?'এজেন্সির লিড':'আমার লিড'}</button>}
  {error?<p role="alert">{error} <button onClick={()=>reload(n=>n+1)}>আবার চেষ্টা করুন</button></p>:!data?<p role="status">ইনবক্স খোলা হচ্ছে…</p>:!id?<div className="space-y-2">
    {!data.assignments?.length&&<p>{agencyView?'এই পাতায় এজেন্সির লিড নেই।':'এই পাতায় আপনার বরাদ্দ করা লিড নেই।'}</p>}
    {data.assignments?.map(l=><p key={l.id}><button onClick={()=>navigate(l.id)}>লিড {l.id} · {l.staff}{[l.channel,l.country,l.work].filter(Boolean).map((v,i)=><span key={i}> · {v}</span>)}</button></p>)}
    {data.nextBefore&&<button onClick={()=>navigate('',new URLSearchParams({before:data.nextBefore!}).toString())}>আরও লিড</button>}
   </div>:<>
    <h2>লিড {id}</h2>
    {showWorkflow&&<CommunicationWorkflow key={company+id} endpoint={endpoint} id={id} editable={!agencyView&&canReply} canSend={canSend}/>}
    {data.lead&&<p>{[data.lead.channel,data.lead.country,data.lead.work,data.lead.staff].filter(Boolean).join(' · ')}</p>}
    {central && !agencyView && canSend && canReply && data.profile && takeoverChannel === 'whatsapp' &&
      <WhatsAppTemplateReply key={company+':'+id} id={id} endpoint={endpoint}/>}
    {central && !agencyView && data.profile && (takeoverChannel === 'whatsapp' || data.linkedWhatsapp) &&
      <WhatsAppDelivery key={company+':'+id} agency={company} inquiry={id}/>}
    {!showWorkflow&&central&&!agencyView&&canSend&&canReply&&canTakeOverChannel&&<section>
      {handover?<><p role="status">কথোপকথন গ্রহণ করেছেন। AI-এর স্বয়ংক্রিয় উত্তর বন্ধ।</p>
        {handover.summary&&<p>হস্তান্তরের সারাংশ · {handover.summary}</p>}</>:
        <button type="button" disabled={sending} onClick={()=>void takeOverChannel()}>
          {data.activity?.history.some(item=>item.decision===(takeoverChannel==='whatsapp'?'official_whatsapp_staff_takeover':'official_page_staff_takeover'))?
            'হস্তান্তরের সারাংশ দেখুন':'কথোপকথন গ্রহণ করুন'}
        </button>}
    </section>}
    {data.profile?.customer&&<details><summary>গ্রাহকের প্রোফাইল · {data.profile.customer.slice(0,12)}</summary>
      <p>আপনার বরাদ্দ করা অনুসন্ধান</p>
      {data.profile.inquiries.map(item=><p key={item.id}><button disabled={item.id===id} onClick={()=>navigate(item.id)}>
        {[item.id,item.channel,item.country,item.work].filter(Boolean).join(' · ')}</button></p>)}
      {data.profile.next&&<button onClick={()=>setProfileCursor(data.profile!.next!)}>আরও অনুসন্ধান</button>}
      {profileCursor&&<button onClick={()=>setProfileCursor('')}>সাম্প্রতিক অনুসন্ধান</button>}
    </details>}
    {data.activity&&<details><summary>ফলো-আপ ও বরাদ্দের ইতিহাস</summary>
      <p>{data.activity.followup?new Date(data.activity.followup).toLocaleString('bn-BD'):'ফলো-আপ নির্ধারিত নেই।'}</p>
      {canReply&&<form onSubmit={event=>{event.preventDefault();const value=new FormData(event.currentTarget).get('due');
        if(typeof value==='string'&&Number.isFinite(Date.parse(value)))void setFollowup(new Date(value).toISOString());}}>
        <label>ফলো-আপের স্থানীয় সময় <input name="due" type="datetime-local" required/></label>
        <button disabled={sending}>সংরক্ষণ করুন</button>{data.activity.followup&&<button type="button" disabled={sending} onClick={()=>setFollowup(null)}>সরান</button>}
      </form>}
      {data.activity.history.map(h=><p key={h.id}>{new Date(h.created_at).toLocaleString('bn-BD')} · {h.staff} · {h.decision.replaceAll('_',' ')}</p>)}
    </details>}
    {data.messages?.slice().reverse().map(m=><p key={m.provider_event}><time dateTime={m.occurred_at}>{new Date(m.occurred_at).toLocaleString('bn-BD')}</time> · {m.kind==='linked_whatsapp_reply'?'স্টাফ · WhatsApp · ':m.kind==='linked_whatsapp_draft'?'WhatsApp খসড়া · ':m.kind==='staff_reply'?'স্টাফ · ':m.kind==='staff_draft'?'স্টাফের খসড়া · ':m.kind==='assistant'?'AI · ':'গ্রাহক · '}{!agencyView&&canOpenMedia&&['document','image','audio','video','sticker'].includes(m.kind)
      ? <a href={endpoint+'/media?'+new URLSearchParams({id,event:m.provider_event})} target="_blank" rel="noopener noreferrer">{m.body}</a>
      : m.body}</p>)}
    {data.next&&<button onClick={()=>navigate(id,new URLSearchParams(data.next!).toString())}>আগের বার্তা</button>}{cursor&&<button onClick={()=>navigate(id)}>সাম্প্রতিক বার্তা</button>}
    {!agencyView&&canReply&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void queue();}}>
     {data.linkedWhatsapp&&<label>উত্তরের মাধ্যম <select value={linked?'whatsapp':'original'} disabled={sending||prepared||review}
       onChange={event=>{setLinked(event.target.value==='whatsapp');requestKey.current='';setStatus('');}}>
       <option value="original">{data.profile?.channel==='messenger'?'Facebook Messenger':'ওয়েবসাইট'}</option>
       <option value="whatsapp">গ্রাহকের সম্মত WhatsApp</option></select></label>}
     <label>উত্তর <textarea className="block w-full rounded border p-2" value={draft} maxLength={1900} disabled={sending||prepared||review} required onChange={e=>{setDraft(e.target.value);requestKey.current='';setStatus('');}}/></label>
     {!prepared&&<button disabled={!draft.trim()||sending||review||(linked&&!data.linkedWhatsapp)}>{channel==='website'?'ওয়েবসাইটে উত্তর দিন':canSend&&provider?'উত্তর প্রস্তুত করুন':'উত্তর সারিতে রাখুন'}</button>}
    </form>}{!agencyView&&provider&&canSend&&prepared&&!review&&<button disabled={sending} onClick={()=>void dispatch()}>{channel==='messenger'?'Messenger-এ উত্তর পাঠান':'WhatsApp-এ উত্তর পাঠান'}</button>}{status&&<p role="status">{status}</p>}
   </>}
  {!agencyView && canDraft && id && !error && data && <CentralAssistant key={company+":"+id} company={company} id={id}/>}
 </section>;
}
