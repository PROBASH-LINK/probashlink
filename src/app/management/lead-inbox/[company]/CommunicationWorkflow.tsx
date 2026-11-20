'use client';

import {useEffect,useState} from 'react';

const states={
  ai_active:'AI উত্তর দিচ্ছে',handover_requested:'মানব সহায়তা চাওয়া হয়েছে',
  waiting_for_staff:'Staff-এর গ্রহণের অপেক্ষায়',staff_active:'Staff দায়িত্বে আছেন',resolved:'সমাধান হয়েছে',
};
const labels:Record<string,string>={
  unassigned:'বরাদ্দ বাকি',waiting_acceptance:'দায়িত্ব গ্রহণ বাকি',overdue_followup:'ফলো-আপের সময় পেরিয়েছে',
  unanswered:'গ্রাহকের উত্তর বাকি',failed_outgoing:'বার্তা পাঠানো ব্যর্থ',handover_pending:'হস্তান্তর বাকি',
  no_eligible_staff:'যোগ্য Staff নেই',missing_information:'প্রয়োজনীয় তথ্য চাইতে হবে',
  pending_assignment:'বরাদ্দ পর্যালোচনা',staff_followup:'নির্ধারিত ফলো-আপ',new_inquiry_ack:'অনুসন্ধান প্রাপ্তি জানানো',
  handover:'মানব সহায়তা',clarification:'আরও তথ্য প্রয়োজন',acknowledged:'অনুসন্ধান গৃহীত',
};
const formatDate=new Intl.DateTimeFormat('bn-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'});
type Workflow={state:keyof typeof states;channel:'website'|'whatsapp';version:string;event_revision:string;
  agency:string;staff:string|null;requested_at:string|null;accepted_at:string|null;resolved_at:string|null;
  country:string|null;work:string|null;preference:string|null;disposition:string|null};
type Operations={conditions:string[];reminders:string[];escalations:string[];followupTasks?:{kind:string}[]};
type Status={detail:Workflow;operations:Operations|null};

function taskNames(values:string[]) {
  return [...new Set(values)].map(v=>labels[v]??v).join(' · ');
}

export function CommunicationWorkflow({endpoint,id,editable,canSend}:{endpoint:string;id:string;editable:boolean;canSend:boolean}){
  const [status,setStatus]=useState<Status|null>(null),[refresh,setRefresh]=useState(0);
  const [failed,setFailed]=useState(false),[sending,setSending]=useState(false),[notice,setNotice]=useState('');
  const url=endpoint+'?'+new URLSearchParams({workflow:'status',id});
  useEffect(()=>{
    const controller=new AbortController();let busy=false;
    async function read(){
      if(busy||document.visibilityState==='hidden')return;
      busy=true;
      try{
        const res=await fetch(url,{cache:'no-store',signal:controller.signal});
        if(!res.ok)throw Error();
        const next:Status=await res.json();
        if(!next.detail||!Object.hasOwn(states,next.detail.state))throw Error();
        if(!controller.signal.aborted){setStatus(next);setFailed(false);}
      }catch{if(!controller.signal.aborted){setStatus(null);setFailed(true);}}
      finally{busy=false;}
    }
    void read();
    const timer=setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',read);};
  },[url,refresh]);
  async function transition(action:'accept'|'resolve'){
    if(!status||sending||!editable)return;
    const detail=status.detail;
    const whatsapp=action==='accept'&&detail.channel==='whatsapp';
    if(whatsapp&&!canSend)return;
    setSending(true);setNotice('');
    try{
      const result=await fetch(whatsapp?endpoint+'/whatsapp-takeover':url,{method:whatsapp?'POST':'PATCH',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(whatsapp?{id}:{
          action:action==='accept'?'accept_website':'resolve',revision:detail.event_revision,version:detail.version})});
      if(!result.ok)throw Error();
      const saved=await result.json();
      if(saved?.state!==(action==='accept'?'staff_active':'resolved'))throw Error();
      setNotice(action==='accept'?'দায়িত্ব গ্রহণ করা হয়েছে।':'সমাধান নথিভুক্ত হয়েছে।');
    }catch{setNotice('পরিবর্তন নিশ্চিত হয়নি। সর্বশেষ অবস্থা দেখে আবার চেষ্টা করুন।');}
    finally{setSending(false);setRefresh(n=>n+1);}
  }
  if(failed)return <p role="alert">হস্তান্তরের অবস্থা পাওয়া যায়নি। <button type="button" onClick={()=>setRefresh(n=>n+1)}>আবার দেখুন</button></p>;
  if(!status)return <p role="status">হস্তান্তরের অবস্থা লোড হচ্ছে…</p>;
  const {detail,operations}=status;
  return <section aria-label="কথোপকথনের দায়িত্ব" className="space-y-1 rounded border p-3">
    <h3 className="font-semibold">{states[detail.state]}</h3>
    <p>{[detail.agency,detail.staff].filter(Boolean).join(' · ')}</p>
    {Boolean(detail.country||detail.work||detail.preference||detail.disposition)&&
      <p>অনুসন্ধানের সারাংশ · {[detail.country,detail.work,detail.preference,detail.disposition&&labels[detail.disposition]].filter(Boolean).join(' · ')}</p>}
    <dl>{([['সহায়তা চাওয়া হয়েছে',detail.requested_at],['দায়িত্ব গ্রহণ',detail.accepted_at],
      ['সমাধান',detail.state==='resolved'?detail.resolved_at:null]] as const).map(([title,value])=>
      value&&<div key={title}><dt className="inline">{title} · </dt><dd className="inline">{formatDate.format(new Date(value))} (ঢাকা)</dd></div>)}</dl>
    {!operations?<p>কাজ ও এসকেলেশনের হিসাব পাওয়া যায়নি।</p>:<>
      {!!operations.conditions?.length&&<p>বর্তমান অবস্থা · {taskNames(operations.conditions)}</p>}
      {!!operations.followupTasks?.length&&<p>পর্যালোচনার কাজ · {taskNames(operations.followupTasks.map(t=>t.kind))}</p>}
      {!!operations.reminders?.length&&<p>স্মরণবার্তা · {taskNames(operations.reminders)}</p>}
      {!!operations.escalations?.length&&<p>ম্যানেজারের নজরে · {taskNames(operations.escalations)}</p>}
    </>}
    {editable&&detail.state!=='resolved'&&(detail.channel==='website'||canSend)&&
      <button type="button" className="rounded border px-3 py-1" disabled={sending}
        onClick={()=>void transition(detail.state==='staff_active'?'resolve':'accept')}>
        {detail.state==='staff_active'?'সমাধান নথিভুক্ত করুন':'কথোপকথন গ্রহণ করুন'}</button>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}

type AgencyRow={id:string;conversation:string;kind:string;openedAt:string};
export function AgencyEscalations({endpoint,openInquiry}:{endpoint:string;openInquiry:(id:string)=>void}){
  const [open,setOpen]=useState(false),[before,setBefore]=useState(''),[refresh,setRefresh]=useState(0);
  const [page,setPage]=useState<{rows:AgencyRow[];more:boolean}|null>(null),[failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    const params=new URLSearchParams({workflow:'escalations'});if(before)params.set('before',before);
    const read=async()=>{
      try{
        const res=await fetch(endpoint+'?'+params,{signal:controller.signal,cache:'no-store'});
        if(!res.ok)throw Error();
        const next=await res.json();if(!Array.isArray(next.rows))throw Error();
        if(!controller.signal.aborted){setPage(next);setFailed(false);}
      }catch{if(!controller.signal.aborted){setPage(null);setFailed(true);}}
    };
    void read();
    return ()=>controller.abort();
  },[open,endpoint,before,refresh]);
  const move=(cursor:string)=>{setPage(null);setBefore(cursor);};
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>ম্যানেজারের পর্যালোচনায়</summary>
    {open&&(failed?<p role="alert">তালিকা পাওয়া যায়নি। <button onClick={()=>setRefresh(n=>n+1)}>আবার দেখুন</button></p>:
      !page?<p role="status">লোড হচ্ছে…</p>:<>
        {!page.rows.length&&<p>বর্তমানে কোনো এসকেলেশন নেই।</p>}
        {page.rows.map(row=><p key={row.id}><button className="underline" onClick={()=>openInquiry(row.conversation)}>
          অনুসন্ধান {row.conversation} · {labels[row.kind]??row.kind}</button> · {formatDate.format(new Date(row.openedAt))}</p>)}
        {page.more&&page.rows.length>0&&<button onClick={()=>move(page.rows[page.rows.length-1].id)}>পরবর্তী পাতা</button>}
        {before&&<button onClick={()=>move('')}>প্রথম পাতা</button>}
        <button onClick={()=>setRefresh(n=>n+1)}>হালনাগাদ করুন</button>
      </>)}
  </details>;
}
