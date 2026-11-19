'use client';
import {useEffect,useRef,useState} from 'react';
import type {CompanyId} from '@/lib/companies/catalog';

type Grant={id:string;staff:string};
type Message={provider_event:string;occurred_at:string;body:string};
type Result={assignments?:Grant[];messages?:Message[];nextBefore?:string|null;next?:{beforeTime:string;beforeEvent:string}|null};

export default function AssignedInbox({company,canSend}:{company:CompanyId;canSend:boolean}){
 const [id,setId]=useState(''),[cursor,setCursor]=useState(''),[revision,reload]=useState(0);
 const [data,setData]=useState<Result|null>(null),[error,setError]=useState(''),[draft,setDraft]=useState(''),[status,setStatus]=useState('');
 const [sending,setSending]=useState(false),requestKey=useRef('');
 const [prepared,setPrepared]=useState(false),[review,setReview]=useState(false);
 const submitting=useRef(false);
 const scope=useRef(0);
 const endpoint='/api/lead-routing/inbox/'+company;
 useEffect(()=>{
  const controller=new AbortController();
  const q=new URLSearchParams(cursor);
  if(id)q.set('id',id);
  async function read(){
   try{
    const result=await fetch(endpoint+'?'+q,{cache:'no-store',signal:controller.signal});
    if(!result.ok)throw Error();
    const current=await result.json();
    if(!controller.signal.aborted){setData(current);setError('');}
   }catch{if(!controller.signal.aborted){setData(null);setError('ইনবক্স খোলা যায়নি। সেশন ও অনুমতি যাচাই করে আবার চেষ্টা করুন।');}}
  }
  void read();
  // Recheck membership/owner on subsequent reads. The server checks every reply independently.
  const refresh=setInterval(read,30000);
  return ()=>{controller.abort();clearInterval(refresh);};
 },[endpoint,id,cursor,revision]);
 function navigate(next:string,after=''){
  if(submitting.current)return;
  scope.current++;setPrepared(false);setReview(false);
  setId(next);setCursor(after);setData(null);setError('');setDraft('');requestKey.current='';setStatus('');setSending(false);
 }
 async function queue(){
  if(!draft.trim()||submitting.current||prepared||review)return;
  submitting.current=true;
  setSending(true);setStatus('');
  requestKey.current ||= crypto.randomUUID();
  const active=scope.current;
  try{
   const result=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,text:draft,requestId:requestKey.current})});
   if(!result.ok || (await result.json()).status!=='queued')throw Error();
   if(scope.current===active){
    if(canSend){setPrepared(true);setStatus('উত্তর প্রস্তুত। WhatsApp-এ পাঠাতে নিচের বোতাম চাপুন।');}
    else {setDraft('');requestKey.current='';setStatus('উত্তর পাঠানোর সারিতে রাখা হয়েছে।');}
   }
  }catch{if(scope.current===active)setStatus('সারিতে রাখা নিশ্চিত করা যায়নি। একই উত্তর আবার চেষ্টা করতে পারেন।');}
  finally{submitting.current=false;if(scope.current===active)setSending(false);}
 }
 async function dispatch(){
  if(!canSend||!prepared||review||!requestKey.current||submitting.current)return;
  submitting.current=true;setSending(true);
  const active=scope.current;
  try{
   const response=await fetch(endpoint+'/send',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id,requestId:requestKey.current})});
   const result=await response.json();
   if(!response.ok||result.state!=='accepted')throw Error();
   if(scope.current===active){setStatus('WhatsApp API উত্তর গ্রহণ করেছে।');setPrepared(false);setDraft('');requestKey.current='';}
  }catch{
   if(scope.current===active){setReview(true);setStatus('পাঠানোর ফল যাচাই বাকি। পর্যালোচনার রেফারেন্স '+requestKey.current);}
  }finally{submitting.current=false;if(scope.current===active)setSending(false);}
 }
 return <section className="space-y-3 rounded-xl border p-4" aria-label="Assigned WhatsApp conversations">
  {id&&<button onClick={()=>navigate('')}>← আমার লিড</button>}
  {error?<p role="alert">{error} <button onClick={()=>reload(n=>n+1)}>আবার চেষ্টা করুন</button></p>:!data?<p role="status">ইনবক্স খোলা হচ্ছে…</p>:!id?<div className="space-y-2">
    {!data.assignments?.length&&<p>এই পাতায় আপনার বরাদ্দ করা লিড নেই।</p>}
    {data.assignments?.map(l=><p key={l.id}><button onClick={()=>navigate(l.id)}>লিড {l.id} · {l.staff}</button></p>)}
    {data.nextBefore&&<button onClick={()=>navigate('',new URLSearchParams({before:data.nextBefore!}).toString())}>আরও লিড</button>}
   </div>:<>
    <h2>লিড {id}</h2>
    {data.messages?.slice().reverse().map(m=><p key={m.provider_event}><time dateTime={m.occurred_at}>{new Date(m.occurred_at).toLocaleString('bn-BD')}</time> · {m.body}</p>)}
    {data.next&&<button onClick={()=>navigate(id,new URLSearchParams(data.next!).toString())}>আগের বার্তা</button>}
    <form className="space-y-2" onSubmit={e=>{e.preventDefault();void queue();}}>
     <label>উত্তর <textarea className="block w-full rounded border p-2" value={draft} maxLength={1900} disabled={sending||prepared||review} required onChange={e=>{setDraft(e.target.value);requestKey.current='';setStatus('');}}/></label>
     {!prepared&&<button disabled={!draft.trim()||sending||review}>{canSend?'উত্তর প্রস্তুত করুন':'উত্তর সারিতে রাখুন'}</button>}
    </form>{canSend&&prepared&&!review&&<button disabled={sending} onClick={()=>void dispatch()}>WhatsApp-এ উত্তর পাঠান</button>}{status&&<p role="status">{status}</p>}
   </>}
 </section>;
}
