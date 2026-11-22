'use client';

import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Send} from 'lucide-react';
import {usePersistentDraft} from '@/lib/live-chat/use-persistent-draft';
import type {DraftAttempt} from '@/lib/live-chat/draft-store';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';

type Props={actor:string;id:string;version:string;onSent:()=>void};
const endpoint='/api/lead-routing/inbox/mahmuda';

function post(path:string,body:Record<string,string>){
 return fetch(path,{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000),
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
}

// Mounted only for an exact, signed Central thread and a personal WhatsApp reply grant.
export default function CentralInquiryReply({actor,id,version,onSent}:Props){
 const scope=useMemo(()=>({userId:actor,company:'mahmuda' as const}),[actor]);
 const draft=usePersistentDraft(scope,`central-inquiry:${id}:${version}`);
 const mounted=useRef(false),busy=useRef(false);
 const [notice,setNotice]=useState('');
 useLayoutEffect(()=>{
   mounted.current=true;
   return ()=>{mounted.current=false;};
 },[]);
 const pending=draft.entry?.submission?.state==='sending';
 const review=draft.entry?.submission?.state==='needs_review';

 async function submit(){
   if(!mounted.current||busy.current||pending||review||!draft.online||!draft.text.trim())return;
   busy.current=true;
   let attempt:DraftAttempt|undefined;
   try{
     attempt=draft.prepare();
     // A second tab may have submitted this same draft after this form rendered.
     if(attempt.previousUncertain){draft.finish(attempt,'needs_review');return;}
     setNotice('');
     const {requestId,body}=attempt;
     const preparation=await post(endpoint,{id,version,text:body,requestId});
     const prepared=await preparation.json();
     if(!preparation.ok||prepared?.status!=='queued'){
       const denied=[400,401,403,404,409].includes(preparation.status);
       draft.finish(attempt,denied?'failed':'needs_review');
       if(mounted.current&&denied){
         setNotice(prepared?.error==='CUSTOMER_CONTACT_STOPPED'?'This customer has stopped WhatsApp messages.':'Reply unavailable. Check the current assignment and WhatsApp reply window.');
       }
       return;
     }
     if(!mounted.current){draft.finish(attempt,'needs_review');return;}
     // The broker checks the current owner, signed WhatsApp origin and recipient again.
     const response=await post(endpoint+'/send',{id,requestId});
     const result=await response.json();
     const accepted=response.ok&&result?.state==='accepted';
     draft.finish(attempt,accepted?'success':'needs_review');
     if(mounted.current&&accepted){setNotice('WhatsApp accepted your reply.');onSent();}
   }catch(error){
     if(attempt)draft.finish(attempt,'needs_review');
     else if(mounted.current)setNotice(error instanceof Error?error.message:'Could not prepare the reply.');
   }finally{busy.current=false;}
 }

 return <>
   <form className={styles.composer} aria-label="Central WhatsApp reply" onSubmit={e=>{e.preventDefault();void submit();}}>
     <textarea rows={1} maxLength={1900} aria-label="Reply to customer" placeholder="Write a reply" value={draft.text}
       disabled={pending||review} onChange={e=>{setNotice('');draft.write(e.target.value);}}/>
     <button type="submit" className={styles.send} aria-label="Send Central WhatsApp reply"
       disabled={pending||review||!draft.online||!draft.text.trim()}><Send size={22}/></button>
   </form>
   {review?<p className={styles.draftStatus} role="status">Delivery unconfirmed. Review the previous reply before sending again. Reference {draft.entry?.submission?.requestId}</p>:
     <p className={styles.draftStatus} role="status">{pending?'Sending…':notice||draft.status||'Central WhatsApp · +880 1321-586501'}</p>}
 </>;
}
