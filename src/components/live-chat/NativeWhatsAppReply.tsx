'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Send} from 'lucide-react';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';
import {companyReplyResponse} from '@/lib/companies/chat-delivery-fetch';
import {textSendOutcome} from '@/lib/live-chat/send-outcome';
import {submitComposerOnEnter} from '@/lib/live-chat/mobile-layout';
import type {usePersistentDraft} from '@/lib/live-chat/use-persistent-draft';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';

export type NativeWhatsAppScope = {company:IsolatedCompanyId;actorId?:string};
type Access='checking'|'allowed'|'denied'|'unavailable';
type Props = {
  company:IsolatedCompanyId; conversation:string; isCurrent:()=>boolean;
  draft:ReturnType<typeof usePersistentDraft>; assignedInboxLink?:ReactNode; onSent:()=>void;
};

// The parent keys this component by the verified Auth user, agency, thread and route.
export default function NativeWhatsAppReply({company,conversation,isCurrent,draft,assignedInboxLink,onSent}:Props) {
  const [access,setAccess]=useState<Access>('checking');
  const [revision,recheck]=useState(0);
  const [notice,setNotice]=useState('');
  const [sending,setSending]=useState(false);
  const inFlight=useRef(false);
  const endpoint='/api/companies/'+company+'/send';
  useEffect(()=>{
    const abort=new AbortController();
    async function check(){
      if (!isCurrent()) return;
      try {
        const response=await fetch(endpoint+'?'+new URLSearchParams({conversation}),{
          cache:'no-store',redirect:'error',signal:AbortSignal.any([abort.signal,AbortSignal.timeout(10000)]),
        });
        const value=await response.json();
        if (abort.signal.aborted || !isCurrent()) return;
        if (response.ok && value?.company===company && value.conversationId===conversation && typeof value.canReply==='boolean') {
          setAccess(value.canReply?'allowed':'denied');
        } else {
          setAccess([401,403,404].includes(response.status)?'denied':'unavailable');
        }
      } catch {
        if (!abort.signal.aborted && isCurrent()) setAccess('unavailable');
      }
    }
    void check();
    return ()=>abort.abort();
  },[company,conversation,endpoint,isCurrent,revision]);

  async function submit(review=false){
    if (access!=='allowed' || !isCurrent() || !draft.online || inFlight.current) return;
    if (draft.entry?.submission?.state==='sending' || (!review && draft.entry?.submission?.state==='needs_review')) return;
    let attempt;
    try {attempt=draft.prepare(review);} catch(error){setNotice((error as Error).message);return;}
    inFlight.current=true;
    setSending(true);
    setNotice('');
    try {
      const response=await fetch(endpoint,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(55000),headers:{'Content-Type':'application/json'},
        body:JSON.stringify({conversationId:conversation,requestId:attempt.requestId,body:attempt.body}),
      });
      const normalized=await companyReplyResponse(response,company,'whatsapp');
      const outcome=textSendOutcome(normalized.ok,await normalized.json(),attempt.previousUncertain);
      draft.finish(attempt,outcome);
      if (!isCurrent()) return;
      if (outcome==='success') {setNotice('WhatsApp accepted your reply.');onSent();}
      else setNotice(outcome==='needs_review'?'Send status is uncertain. Check this message before sending another reply.':'Message was not sent. Your draft is kept.');
      if (response.status===401 || response.status===403) setAccess('denied');
    } catch {
      draft.finish(attempt,'needs_review');
      if (isCurrent()) setNotice('Send status is uncertain. Check this message before sending another reply.');
    } finally {
      inFlight.current=false;
      if (isCurrent()) setSending(false);
    }
  }

  if (access!=='allowed') return <>
    <p className={styles.teamNotice} role="status">{access==='checking'?'Checking WhatsApp reply access…':
      access==='denied'?'This conversation history is read-only.':'Could not verify WhatsApp reply access.'}
      {access==='unavailable' && <button type="button" className="ml-2 underline" onClick={()=>{setAccess('checking');recheck(n=>n+1);}}>Retry</button>}
    </p>
    {draft.entry?.submission?.state==='needs_review' && <p className={styles.draftStatus} role="status">Delivery of your previous reply is unconfirmed.</p>}
    {assignedInboxLink}
  </>;
  const needsReview=draft.entry?.submission?.state==='needs_review';
  const pending=sending||draft.entry?.submission?.state==='sending';
  return <>
    <form className={styles.composer} aria-label="WhatsApp text reply" onSubmit={event=>{event.preventDefault();void submit();}}>
      <textarea rows={1} maxLength={1900} aria-label="Reply to customer" placeholder="Write a reply" value={draft.text}
        onChange={event=>{setNotice('');draft.write(event.target.value);}}
        onKeyDown={event=>{
          if (submitComposerOnEnter({key:event.key,shiftKey:event.shiftKey,isComposing:event.nativeEvent.isComposing},window.matchMedia('(max-width: 767px)').matches)) {
            event.preventDefault();
            if (!needsReview) event.currentTarget.form?.requestSubmit();
          }
        }}/>
      <button type="submit" className={styles.send} aria-label="Send WhatsApp reply"
        disabled={pending||needsReview||!draft.online||!draft.text.trim()}><Send size={22}/></button>
    </form>
    {needsReview && <div className={styles.outbox} role="status"><span>{draft.entry?.submission?.body}</span>
      <small>Delivery unconfirmed</small><button type="button" disabled={sending||!draft.online}
        onClick={()=>void submit(true)}>Check previous message</button></div>}
    {(pending||notice||draft.status) && <p className={styles.draftStatus} role="status">{pending?'Sending…':notice||draft.status}</p>}
  </>;
}
