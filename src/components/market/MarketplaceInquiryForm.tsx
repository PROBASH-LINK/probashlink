'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMarket } from './navigation';

type Selection = { country:string|null; work:string|null; service:string|null; agency:string|null };
type Reply = { body:string; created_at:string; source:string };
type Transfer = { request:string; agency:string; state:'unconfirmed'|'pending'|'approved'|'declined' };
type Saved = { receipt:string; state:string; agency:string|null; interest?:Selection; transfer?:Transfer };
type Option = { id:string; country:string; work:string; service:string; label:string };
type Threads = { active:string|null; items:Saved[] };
const route = '/api/marketplace/inquiries';
const bookmarkEvent = 'probashlink:inquiry-bookmarks';
const states = ['assigned','pending','consent_required','review'];
const empty: Threads = {active:null,items:[]};

function validThread(value: Partial<Saved>): value is Saved {
  return typeof value?.receipt === 'string' && states.includes(value.state || '') &&
    (value.agency === null || typeof value.agency === 'string');
}

function readThreads(raw: string | null): Threads {
  try {
    if (!raw) return empty;
    const data = JSON.parse(raw);
    if (validThread(data)) return {active:data.receipt,items:[data]};
    if (Array.isArray(data.items) && data.items.every(validThread))
      return {active:data.active,items:data.items};
  } catch { /* A missing bookmark leaves the form available. */ }
  return empty;
}

function read(key:string) { try { return sessionStorage.getItem(key); } catch { return null; } }
function write(key:string,value:string) {
  try { sessionStorage.setItem(key,value); window.dispatchEvent(new Event(bookmarkEvent)); } catch { /* Use component state until this tab closes. */ }
}

async function history(receipt:string,signal?:AbortSignal):Promise<Reply[]> {
  const result = await fetch(route+'?receipt='+encodeURIComponent(receipt),{cache:'no-store',signal});
  if (!result.ok) throw Error();
  const json = await result.json();
  if (!Array.isArray(json.replies)) throw Error();
  return json.replies;
}

export function MarketplaceInquiryForm({selection,options=[],agencies=[],whatsappNumber}:{selection:Selection;options?:Option[];agencies?:{id:string;name:string}[];whatsappNumber?:string}) {
  const {t}=useMarket();
  const [text,setText]=useState('');
  const [busy,setBusy]=useState(false);
  const [replies,setReplies]=useState<Reply[]>([]);
  const [message,setMessage]=useState('');
  const [change,setChange]=useState(false);
  const [choice,setChoice]=useState('');
  const [targetAgency,setTargetAgency]=useState('');
  const [consent,setConsent]=useState(false);
  const [waLink,setWaLink]=useState<{receipt:string;token:string;until:number}|null>(null);
  const [local,setLocal]=useState<Threads|null>(null);
  const retry=useRef<{hash:string;request:string}|null>(null);
  const storageKey='probashlink.web-inquiry.'+JSON.stringify(selection);
  const subscribe=useCallback((notify:()=>void)=>{
    window.addEventListener(bookmarkEvent,notify);
    return ()=>window.removeEventListener(bookmarkEvent,notify);
  },[]);
  const snapshot=useCallback(()=>read(storageKey),[storageKey]);
  const stored=useSyncExternalStore(subscribe,snapshot,()=>null);
  const threads=local ?? readThreads(stored);
  const saved=threads.items.find(item=>item.receipt===threads.active);
  const closed=saved?.transfer?.state==='approved';
  const receipt=saved?.receipt;
  const interest=saved?.interest??selection;
  const available=options.filter(item=>(!interest.country || interest.country===item.country) &&
    (!interest.work || interest.work===item.work));

  function bookmark(next:Threads) {
    setLocal(next);
    write(storageKey,JSON.stringify(next));
  }

  function select(active:string|null) {
    bookmark({...threads,active});
    setMessage('');setChange(false);setChoice('');setTargetAgency('');setConsent(false);setReplies([]);setText('');
  }

  useEffect(()=>{
    if (!receipt) return;
    const controller=new AbortController();
    async function update() {
      if (document.hidden) return;
      try {
        const rows=await history(receipt!,controller.signal);
        if (!controller.signal.aborted) setReplies(rows);
      } catch { /* Manual refresh reports transient failures. */ }
    }
    void update();
    const timer=window.setInterval(update,15000);
    return ()=>{controller.abort(); window.clearInterval(timer);};
  },[receipt]);

  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if (busy || closed || !text.trim()) return;
    setBusy(true);setMessage('');
    try {
      const ready=await fetch(route,{cache:'no-store'});
      if (!ready.ok) throw Error();
      const option=available.find(item=>item.id===choice);
      const confirmed=option?{...interest,country:option.country,work:option.work,service:option.service}:interest;
      const submission={...confirmed,agency:change?null:saved?saved.agency:selection.agency,text:text.trim(),
        parent:receipt??null,confirm:true,confirmPreferenceChange:change,newInquiry:!saved && threads.items.length>0};
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(submission)));
      const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
      const draftKey=storageKey+'.request';
      const previous=read(draftKey);
      const persisted=previous?.startsWith(hash+'.') ? previous.substring(hash.length+1) : null;
      const request=persisted || (retry.current?.hash===hash ? retry.current.request : crypto.randomUUID());
      retry.current={hash,request};write(draftKey,hash+'.'+request);
      const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...submission,request})});
      if (!response.ok) throw Error();
      const data=await response.json();
      if(data.receipt!==request || !states.includes(data.state)) throw Error();
      const next={...saved,receipt:receipt??request,state:data.state,agency:submission.agency,interest:confirmed};
      const items=saved ? threads.items.map(item=>item.receipt===receipt?next:item) : [...threads.items,next];
      bookmark({active:next.receipt,items});
      retry.current=null;write(draftKey,'');setText('');setChange(false);setChoice('');
      setMessage(data.state==='assigned'?t('আপনার বার্তা দায়িত্বপ্রাপ্ত কর্মীর কাছে পৌঁছেছে।','Your message is available to the assigned staff member.'):
        data.state==='consent_required'?t('নির্বাচিত এজেন্সিটি এই মুহূর্তে অনুরোধ নিতে পারছে না। আপনার পছন্দ সংরক্ষিত আছে।','Your preferred agency is unavailable. Your choice has been kept.'):
        t('আপনার অনুরোধ সংরক্ষিত হয়েছে এবং পর্যালোচনার অপেক্ষায় আছে।','Your inquiry was received and is awaiting review.'));
      try {setReplies(await history(next.receipt));} catch { /* The inquiry is already recorded. */ }
    } catch {setMessage(t('জমা নিশ্চিত হয়নি। একই বার্তা আবার চেষ্টা করুন।','Submission was not confirmed. Retry the same message.'));}
    finally {setBusy(false);}
  }

  async function refresh() {
    if (!receipt || busy) return;
    setBusy(true);
    try {
      const rows=await history(receipt);setReplies(rows);
      setMessage(rows.length?'':t('এখনও কোনো উত্তর আসেনি।','There are no replies yet.'));
    } catch {setMessage(t('উত্তর পড়া যাচ্ছে না।','Replies could not be loaded.'));}
    finally {setBusy(false);}
  }

  async function transfer() {
    if (!saved || busy || closed) return;
    const previous=saved.transfer;
    const pending=previous?.state==='pending' || previous?.state==='unconfirmed';
    if (!pending && (!consent || !targetAgency)) return;
    const ticket:Transfer=pending?previous:{request:crypto.randomUUID(),agency:targetAgency,state:'unconfirmed'};
    const replace=(current:Transfer)=>threads.items.map(item=>item.receipt===saved.receipt?{...item,transfer:current}:item);
    bookmark({...threads,items:replace(ticket)});setBusy(true);
    try {
      const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'transfer',receipt:saved.receipt,request:ticket.request,agency:ticket.agency,confirm:true})});
      if (!response.ok) throw Error();
      const data=await response.json();
      const items=replace({...ticket,state:data.state});
      if (data.state==='approved') {
        bookmark({active:ticket.request,items:[...items,{receipt:ticket.request,state:data.inquiryState,agency:ticket.agency,
          interest:{...interest,agency:ticket.agency}}]});
        setText('');setReplies([]);setTargetAgency('');setConsent(false);
        setMessage(t('এজেন্সি পরিবর্তন অনুমোদিত হয়েছে। নতুন অনুসন্ধানটি খোলা হয়েছে।','Your transfer was approved. The new inquiry is open.'));
      } else {
        bookmark({...threads,items});
        setMessage(data.state==='pending'?t('এজেন্সি পরিবর্তনের অনুরোধ পর্যালোচনায় আছে।','Your agency change is awaiting review.'):
          t('এজেন্সি পরিবর্তন অনুমোদিত হয়নি।','The agency change was declined.'));
      }
    } catch {setMessage(t('অনুরোধের অবস্থা নিশ্চিত হয়নি। আবার যাচাই করুন।','The transfer status could not be confirmed. Check again.'));}
    finally {setBusy(false);}
  }

  async function connectWhatsApp() {
    if (!receipt || !whatsappNumber || busy || closed) return;
    setBusy(true);
    try {
      const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'whatsapp_consent',receipt,confirm:true})});
      if (!response.ok) throw Error();
      const data=await response.json();
      setWaLink({receipt,token:data.token,until:Date.now()+data.expiresIn*1000});
    } catch {setMessage(t('WhatsApp সংযোগের লিংক তৈরি হয়নি।','The WhatsApp connection link could not be created.'));}
    finally {setBusy(false);}
  }

  return <form onSubmit={submit}>
    {threads.items.length>0 && <label>{t('আপনার অনুসন্ধান','Your inquiries')}
      <select value={receipt??''} disabled={busy} onChange={event=>select(event.target.value || null)}>
        {threads.items.map((item,i)=><option value={item.receipt} key={item.receipt}>{t('অনুসন্ধান','Inquiry')} {i+1}</option>)}
        <option value="">{t('নতুন অনুসন্ধান','Start a new inquiry')}</option>
      </select></label>}
    <label><strong>{t('ওয়েবসাইটে আপনার অনুসন্ধান পাঠান','Send your inquiry on this website')}</strong>
      <textarea value={text} disabled={closed || busy} onChange={event=>setText(event.target.value)} required maxLength={2000} rows={3}
        aria-label={t('আপনার বার্তা','Your message')}/></label>
    {(!saved || saved.state==='review') && !interest.service && available.length>0 &&
      <label>{t('প্রকাশিত কাজের বিষয়ে জানতে চাইলে বেছে নিন','Choose a published opportunity, if relevant')}
        <select value={choice} disabled={busy} onChange={event=>setChoice(event.target.value)}>
          <option value="">{t('সাধারণ অনুসন্ধান','General inquiry')}</option>
          {available.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
        </select></label>}
    {saved?.state==='consent_required' && <label><input type="checkbox" checked={change} onChange={event=>setChange(event.target.checked)}/>
      {t('এই অনুরোধ অন্য যোগ্য এজেন্সিকে দেওয়ার অনুমতি দিচ্ছি।','I agree to assign this inquiry to a different eligible agency.')}</label>}
    <button type="submit" className="mk-btn" disabled={closed || busy || !text.trim()}>{saved?t('একই অনুসন্ধানে পাঠান','Send in this inquiry'):t('অনুসন্ধান পাঠান','Send inquiry')}</button>
    {saved && <button type="button" onClick={refresh} disabled={busy}>{t('উত্তর দেখুন','Check replies')}</button>}
    {saved?.state==='assigned' && !closed && <details>
      <summary>{t('এজেন্সি পরিবর্তনের অনুরোধ','Request an agency change')}</summary>
      {saved.transfer?.state==='pending' || saved.transfer?.state==='unconfirmed' ?
        <button type="button" disabled={busy} onClick={transfer}>{t('আবেদনের অবস্থা দেখুন','Check transfer status')}</button> :
        <><select aria-label={t('কাঙ্ক্ষিত এজেন্সি','Requested agency')} value={targetAgency} onChange={event=>{setTargetAgency(event.target.value);setConsent(false);}}>
          <option value="">{t('এজেন্সি বাছাই করুন','Select an agency')}</option>
          {agencies.filter(a=>a.id!==saved.agency).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select><label><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>
          {t('আমি নির্বাচিত এজেন্সিতে এই অনুসন্ধানের পরবর্তী ধাপ পরিচালনার অনুমতি দিচ্ছি।','I consent to the selected agency handling this inquiry after approval.')}</label>
        <button type="button" disabled={busy || !consent || !targetAgency} onClick={transfer}>{t('পরিবর্তনের অনুরোধ পাঠান','Submit transfer request')}</button></>}
    </details>}
    {closed && <p>{t('এজেন্সি পরিবর্তন অনুমোদিত হয়েছে। পুরোনো বার্তাগুলো এখানে পড়তে পারবেন।','The transfer was approved. You can read the original conversation here.')}</p>}
    {saved && !closed && whatsappNumber && <details><summary>{t('এই অনুসন্ধানে WhatsApp যুক্ত করুন','Connect WhatsApp to this inquiry')}</summary>
      <p>{t('সংযোগের জন্য সম্মতি দিন। তারপর নিজের WhatsApp থেকে কেন্দ্রীয় নম্বরে লিংকের বার্তাটি পাঠান।','Give consent, then send the prepared message from your WhatsApp account to the central number.')}</p>
      <button type="button" disabled={busy} onClick={connectWhatsApp}>{t('সম্মতি দিয়ে লিংক তৈরি করুন','Consent and create link')}</button>
      {waLink && waLink.receipt===receipt && <a target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
        onClick={event=>{if(Date.now()>=waLink.until){event.preventDefault();setWaLink(null);setMessage(t('লিংকের মেয়াদ শেষ। আবার তৈরি করুন।','The link expired. Create a new link.'));}}}
        href={'https://wa.me/'+whatsappNumber+'?text='+encodeURIComponent('PL-CONNECT '+waLink.token)}>{t('WhatsApp খুলুন · ১০ মিনিটের লিংক','Open WhatsApp · 10-minute link')}</a>}
    </details>}
    <p role="status">{message}</p>
    {replies.map((reply,index)=><p key={reply.created_at+index}><strong>{reply.source==='assistant'?'PROBASH LINK AI':reply.source==='customer'?t('আপনি','You'):t('দায়িত্বপ্রাপ্ত কর্মী','Staff')}</strong> {reply.body}</p>)}
  </form>;
}
