'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMarket } from './navigation';

type Selection = { country:string|null; work:string|null; service:string|null; agency:string|null };
type Reply = { body:string; created_at:string; source:string };
type Conversation = {replies:Reply[];state?:string;interest?:Selection;closed?:boolean;contactStopped?:boolean;assignedAgency?:string|null;requestedAgency?:string|null;waitReason?:string|null};
type Transfer = { request:string; agency:string; state:'unconfirmed'|'pending'|'approved'|'declined' };
type Saved = { receipt:string; state:string; agency:string|null; interest?:Selection; transfer?:Transfer; titleBn?:string|null; titleEn?:string|null };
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

async function history(receipt:string,signal?:AbortSignal):Promise<Conversation> {
  const result = await fetch(route+'?receipt='+encodeURIComponent(receipt),{cache:'no-store',signal});
  if (!result.ok) throw Error();
  const json = await result.json();
  if (!Array.isArray(json.replies)) throw Error();
  return json;
}

export function MarketplaceInquiryForm({selection,options=[],agencies=[],whatsappNumber,onReceiptChange}:{selection:Selection;options?:Option[];agencies?:{id:string;name:string}[];whatsappNumber?:string;onReceiptChange?:(receipt:string|null)=>void}) {
  const {t}=useMarket();
  const [text,setText]=useState('');
  const [busy,setBusy]=useState(false);
  const [conversation,setConversation]=useState<{receipt:string;value:Conversation}|null>(null);
  const [message,setMessage]=useState('');
  const [change,setChange]=useState(false);
  const [choice,setChoice]=useState('');
  const [targetAgency,setTargetAgency]=useState('');
  const [preferredAgency,setPreferredAgency]=useState(selection.agency??'');
  const [choosing,setChoosing]=useState(false);
  const [startNew,setStartNew]=useState(false);
  const [nextPage,setNextPage]=useState<string|null>(null);
  const [openReceipts,setOpenReceipts]=useState<string[]|null>(null);
  const [consent,setConsent]=useState(false);
  const [waLink,setWaLink]=useState<{receipt:string;token:string;until:number}|null>(null);
  const preferenceRequest=useRef<{receipt:string;stop:boolean;request:string}|null>(null);
  const [local,setLocal]=useState<Threads|null>(null);
  const retry=useRef<{hash:string;request:string}|null>(null);
  const submitting=useRef(false);
  const storageKey='probashlink.web-inquiry.'+JSON.stringify(selection);
  const subscribe=useCallback((notify:()=>void)=>{
    window.addEventListener(bookmarkEvent,notify);
    return ()=>window.removeEventListener(bookmarkEvent,notify);
  },[]);
  const snapshot=useCallback(()=>read(storageKey),[storageKey]);
  const stored=useSyncExternalStore(subscribe,snapshot,()=>null);
  const threads=local ?? readThreads(stored);
  const needsChoice=choosing || (!local && threads.items.length>1);
  const saved=needsChoice ? undefined : threads.items.find(item=>item.receipt===threads.active);
  const receipt=saved?.receipt;
  useEffect(()=>{onReceiptChange?.(receipt??null);},[onReceiptChange,receipt]);
  const current=conversation && conversation.receipt===receipt ? conversation.value : null;
  const state=current?.state??saved?.state;
  const closed=saved?.transfer?.state==='approved' || current?.closed;
  const newTopic=startNew?{country:null,work:null,service:null}:selection;
  const interest=current?.interest??saved?.interest??{...newTopic,agency:preferredAgency||null};
  const available=options.filter(item=>(!interest.country || interest.country===item.country) &&
    (!interest.work || interest.work===item.work));

  function bookmark(next:Threads) {
    setLocal(next);
    write(storageKey,JSON.stringify(next));
  }

  function select(active:string|null) {
    bookmark({...threads,active});
    setChoosing(false);setStartNew(!active);if (!active) setPreferredAgency('');
    setMessage('');setChange(false);setChoice('');
    setTargetAgency('');setConsent(false);setConversation(null);if (!needsChoice) setText('');setWaLink(null);
  }

  async function openThreads(before:string|null=null) {
    const response=await fetch(route+'?threads=open'+(before?'&before='+encodeURIComponent(before):''),{cache:'no-store'});
    if (!response.ok) throw Error();
    const page=await response.json();
    if (!Array.isArray(page.items) || !page.items.every(validThread)) throw Error();
    const merged=new Map(threads.items.map(item=>[item.receipt,item]));
    for (const item of page.items as Saved[]) merged.set(item.receipt,{...merged.get(item.receipt),...item});
    const displayed=[...(before ? openReceipts??[] : []),...page.items.map((item:Saved)=>item.receipt)];
    setOpenReceipts(displayed);
    bookmark({active:null,items:[...merged.values()]});setNextPage(page.next??null);
    setChoosing(displayed.length>0);setStartNew(false);setConversation(null);
    setMessage(displayed.length?t('বার্তাটি কোন অনুসন্ধানের জন্য, সেটি বেছে নিন।','Choose the inquiry this message belongs to.'):
      t('এই ব্রাউজারে কোনো খোলা অনুসন্ধান পাওয়া যায়নি।','There are no open inquiries in this browser session.'));
  }

  async function showOpenThreads(before:string|null=null) {
    setBusy(true);
    try {await openThreads(before);}
    catch {setMessage(t('অনুসন্ধানের তালিকা খুলতে পারিনি। আবার চেষ্টা করুন।','Could not load your inquiries. Please try again.'));}
    finally {setBusy(false);}
  }

  function topicLabel(item:Saved) {
    const i=item.interest;
    const option=options.find(row=>row.service===i?.service && row.country===i?.country && row.work===i?.work);
    const title=option?.label || t(item.titleBn??'',item.titleEn??'') ||
      [i?.country,i?.work].filter(Boolean).join(' · ') || t('সাধারণ অনুসন্ধান','General inquiry');
    const agency=agencies.find(a=>a.id===item.agency)?.name;
    return [title,agency,item.receipt.slice(0,8)].filter(Boolean).join(' · ');
  }

  useEffect(()=>{
    if (!receipt) return;
    const controller=new AbortController();
    async function update() {
      if (document.hidden) return;
      try {
        const value=await history(receipt!,controller.signal);
        if (!controller.signal.aborted) setConversation({receipt:receipt!,value});
      } catch { /* Manual refresh reports transient failures. */ }
    }
    void update();
    const timer=window.setInterval(update,15000);
    return ()=>{controller.abort(); window.clearInterval(timer);};
  },[receipt]);

  async function submit(event:React.FormEvent) {
    event.preventDefault();
    if (submitting.current || busy || closed || needsChoice || (!text.trim() && !change)) return;
    submitting.current=true;
    setBusy(true);setMessage('');
    try {
      const ready=await fetch(route,{cache:'no-store'});
      if (!ready.ok) throw Error();
      const option=available.find(item=>item.id===choice);
      const confirmed=option?{...interest,country:option.country,work:option.work,service:option.service}:interest;
      const body=text.trim() || t('এই অনুসন্ধান অন্য যোগ্য এজেন্সিকে দেওয়ার অনুমতি দিচ্ছি।','I consent to another eligible agency receiving this inquiry.');
      const submission=saved && !option && !change
        ? {replyOnly:true,parent:receipt,text:text.trim(),confirm:true}
        : {...confirmed,agency:change?null:confirmed.agency,text:body,
          parent:receipt??null,confirm:true,confirmPreferenceChange:change,newInquiry:!saved && startNew};
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(submission)));
      const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
      const draftKey=storageKey+'.request';
      const previous=read(draftKey);
      const persisted=previous?.startsWith(hash+'.') ? previous.substring(hash.length+1) : null;
      const request=persisted || (retry.current?.hash===hash ? retry.current.request : crypto.randomUUID());
      retry.current={hash,request};write(draftKey,hash+'.'+request);
      const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...submission,request})});
      const data=await response.json();
      if (response.status===409 && data.error==='CHOOSE_INQUIRY') {
        setChoosing(true);await openThreads();return;
      }
      if (response.status===409 && change && receipt) {
        const value=await history(receipt);
        setConversation({receipt,value});
        if (value.state==='assigned') {
          setChange(false);
          setMessage(t('এর মধ্যেই আপনার অনুসন্ধান বরাদ্দ হয়েছে। বরাদ্দপ্রাপ্ত এজেন্সির নাম নিচে দেখুন।','Your inquiry has already been assigned. Its agency is shown below.'));
          return;
        }
      }
      if (!response.ok) throw Error();
      if(data.receipt!==request || !states.includes(data.state)) throw Error();
      const nextInterest=change ? {...confirmed,agency:null} : confirmed;
      const destination=data.threadReceipt??receipt??request;
      const priorThread=threads.items.find(item=>item.receipt===destination);
      const next={...priorThread,receipt:destination,state:data.state,agency:nextInterest.agency,interest:nextInterest};
      const items=[...threads.items.filter(item=>item.receipt!==destination),next];
      bookmark({active:next.receipt,items});
      setStartNew(false);
      retry.current=null;write(draftKey,'');setText('');setChange(false);setChoice('');
      setMessage(data.state==='assigned'?t('আপনার বার্তা দায়িত্বপ্রাপ্ত কর্মীর কাছে পৌঁছেছে।','Your message is available to the assigned staff member.'):
        data.state==='consent_required'?t('নির্বাচিত এজেন্সিটি এই মুহূর্তে অনুরোধ নিতে পারছে না। আপনার পছন্দ সংরক্ষিত আছে।','Your preferred agency is unavailable. Your choice has been kept.'):
        t('আপনার অনুরোধ সংরক্ষিত হয়েছে এবং পর্যালোচনার অপেক্ষায় আছে।','Your inquiry was received and is awaiting review.'));
      try {
        const value=await history(next.receipt);
        setConversation({receipt:next.receipt,value});
        if (value.interest) {
          const updated={...next,interest:value.interest,agency:value.interest.agency};
          bookmark({active:destination,items:items.map(item=>item.receipt===destination?updated:item)});
        }
      } catch { /* The inquiry is already recorded. */ }
    } catch {setMessage(t('জমা নিশ্চিত হয়নি। একই বার্তা আবার চেষ্টা করুন।','Submission was not confirmed. Retry the same message.'));}
    finally {submitting.current=false;setBusy(false);}
  }

  async function refresh() {
    if (!receipt || busy) return;
    setBusy(true);
    try {
      const value=await history(receipt);setConversation({receipt,value});
      setMessage(value.replies.length?'':t('এখনও কোনো উত্তর আসেনি।','There are no replies yet.'));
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
        setText('');setConversation(null);setTargetAgency('');setConsent(false);setWaLink(null);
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
    setWaLink(null);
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

  async function changeContactPreference() {
    if (!receipt || busy || typeof current?.contactStopped!=='boolean') return;
    const stop=!current.contactStopped;
    const prior=preferenceRequest.current;
    const request=prior?.receipt===receipt && prior.stop===stop ? prior.request : crypto.randomUUID();
    preferenceRequest.current={receipt,stop,request};
    setBusy(true);
    try {
      const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'website_contact_preference',receipt,request,stop})});
      if (!response.ok) throw Error();
      const {contactStopped}=await response.json();
      if (typeof contactStopped!=='boolean') throw Error();
      preferenceRequest.current=null;
      setConversation({receipt,value:{...current,contactStopped}});
      if (contactStopped) setWaLink(null);
      setMessage(contactStopped?t('এই ব্রাউজারের অনুসন্ধানগুলোতে ওয়েবসাইটের উত্তর বন্ধ হয়েছে।','Website replies are paused for inquiries in this browser session.'):
        t('ওয়েবসাইটে আবার উত্তর পাবেন।','Website replies have resumed.'));
    } catch {setMessage(t('যোগাযোগের পছন্দ সংরক্ষণ নিশ্চিত হয়নি। আবার চেষ্টা করুন।','Could not confirm your contact preference. Please try again.'));}
    finally {setBusy(false);}
  }

  return <form onSubmit={submit}>
    <button type="button" disabled={busy} onClick={()=>showOpenThreads()}>{t('আমার খোলা অনুসন্ধানগুলো দেখুন','Show my open inquiries')}</button>
    {nextPage && needsChoice && <button type="button" disabled={busy} onClick={()=>showOpenThreads(nextPage)}>{t('আরও অনুসন্ধান দেখুন','Show more inquiries')}</button>}
    {threads.items.length>0 && <label>{t('আপনার অনুসন্ধান','Your inquiries')}
      <select value={receipt??(startNew?'new':'')} disabled={busy} onChange={event=>select(event.target.value==='new'?null:event.target.value)}>
        <option value="" disabled>{t('বার্তাটি কোন বিষয়ে?','Which inquiry is this about?')}</option>
        {threads.items.filter(item=>!needsChoice || !openReceipts || openReceipts.includes(item.receipt))
          .map(item=><option value={item.receipt} key={item.receipt}>{topicLabel(item)}</option>)}
        <option value="new">{t('নতুন অনুসন্ধান','Start a new inquiry')}</option>
      </select></label>}
    {!saved && !needsChoice && <label>{t('পছন্দের এজেন্সি','Preferred agency')}
      <select value={preferredAgency} disabled={busy} onChange={event=>setPreferredAgency(event.target.value)}>
        <option value="">{t('পছন্দ নেই · স্বয়ংক্রিয় বরাদ্দ','No preference · automatic assignment')}</option>
        {agencies.map(agency=><option key={agency.id} value={agency.id}>{agency.name}</option>)}
      </select></label>}
    <label><strong>{t('ওয়েবসাইটে আপনার অনুসন্ধান পাঠান','Send your inquiry on this website')}</strong>
      <textarea value={text} disabled={closed || busy} onChange={event=>setText(event.target.value)} required={!change} maxLength={2000} rows={3}
        aria-label={t('আপনার বার্তা','Your message')}/></label>
    {(!saved || state==='review') && !interest.service && available.length>0 &&
      <label>{t('কোন কাজ সম্পর্কে জানতে চান?','Which work would you like to ask about?')}
        <select value={choice} disabled={busy} onChange={event=>setChoice(event.target.value)}>
          <option value="">{t('সাধারণ অনুসন্ধান','General inquiry')}</option>
          {available.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
        </select></label>}
    {current?.requestedAgency && <p>{t('আপনার পছন্দের এজেন্সি','Your requested agency')} · {agencies.find(a=>a.id===current.requestedAgency)?.name??current.requestedAgency}</p>}
    {current?.assignedAgency && <p>{t('বরাদ্দপ্রাপ্ত এজেন্সি','Assigned agency')} · {agencies.find(a=>a.id===current.assignedAgency)?.name??current.assignedAgency}</p>}
    {current?.waitReason && <p role="status">{current.waitReason==='topic_not_covered' ?
      t('এই বিষয়ে এজেন্সির সেবা বর্তমানে চালু নেই।','Agency coverage is currently unavailable for this topic.') :
      current.waitReason==='agency_unavailable' ? t('এখন নতুন বরাদ্দ বন্ধ আছে। আপনার অনুসন্ধান অপেক্ষমাণ আছে।','New assignments are paused. Your inquiry is waiting.') :
      current.waitReason==='staff_off_duty' ? t('এই বিষয়ে Lead নেওয়ার যোগ্য Staff এখন ডিউটিতে নেই।','No eligible staff member is on duty for this topic.') :
      current.waitReason==='staff_capacity_full' ? t('যোগ্য Staff এখন তাঁদের সর্বোচ্চ সংখ্যক Lead সামলাচ্ছেন।','Eligible staff have reached their open lead limit.') :
      t('এই বিষয়ের জন্য Lead নিতে পারবেন এমন Staff-এর অপেক্ষায় আছে।','Your inquiry is waiting for an eligible staff member to take it.')}</p>}
    {state==='consent_required' && <label><input type="checkbox" checked={change} disabled={busy} onChange={event=>setChange(event.target.checked)}/>
      {t('এই অনুরোধ অন্য যোগ্য এজেন্সিকে দেওয়ার অনুমতি দিচ্ছি।','I agree to assign this inquiry to a different eligible agency.')}</label>}
    <button type="submit" className="mk-btn" disabled={closed || busy || needsChoice || (!text.trim() && !change)}>{change?t('সম্মতি নিশ্চিত করুন','Confirm consent'):saved?t('একই অনুসন্ধানে পাঠান','Send in this inquiry'):t('অনুসন্ধান পাঠান','Send inquiry')}</button>
    {saved && <button type="button" onClick={refresh} disabled={busy}>{t('উত্তর দেখুন','Check replies')}</button>}
    {typeof current?.contactStopped==='boolean' && <button type="button" onClick={changeContactPreference} disabled={busy}>
      {current.contactStopped?t('এই ব্রাউজারে ওয়েবসাইটের উত্তর আবার চালু করুন','Resume website replies in this browser'):
        t('এই ব্রাউজারে ওয়েবসাইটের উত্তর বন্ধ করুন','Stop website replies in this browser')}
    </button>}
    {saved && state==='assigned' && !closed && <details>
      <summary>{t('এজেন্সি পরিবর্তনের অনুরোধ','Request an agency change')}</summary>
      {saved.transfer?.state==='pending' || saved.transfer?.state==='unconfirmed' ?
        <button type="button" disabled={busy} onClick={transfer}>{t('আবেদনের অবস্থা দেখুন','Check transfer status')}</button> :
        <><select aria-label={t('কাঙ্ক্ষিত এজেন্সি','Requested agency')} value={targetAgency} onChange={event=>{setTargetAgency(event.target.value);setConsent(false);}}>
          <option value="">{t('এজেন্সি বাছাই করুন','Select an agency')}</option>
          {agencies.filter(a=>a.id!==(current?.assignedAgency??saved.agency)).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select><label><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>
          {t('আমি নির্বাচিত এজেন্সিতে এই অনুসন্ধানের পরবর্তী ধাপ পরিচালনার অনুমতি দিচ্ছি।','I consent to the selected agency handling this inquiry after approval.')}</label>
        <button type="button" disabled={busy || !consent || !targetAgency} onClick={transfer}>{t('পরিবর্তনের অনুরোধ পাঠান','Submit transfer request')}</button></>}
    </details>}
    {closed && <p>{saved?.transfer?.state==='approved'
      ? t('এজেন্সি পরিবর্তন অনুমোদিত হয়েছে। পুরোনো বার্তাগুলো এখানে পড়তে পারবেন।','The transfer was approved. You can read the original conversation here.')
      : t('এই অনুসন্ধানটি বন্ধ হয়েছে। এখানে আগের বার্তাগুলো পড়তে পারবেন।','This inquiry is closed. You can read its previous messages here.')}</p>}
    {saved && !closed && !current?.contactStopped && whatsappNumber && <details><summary>{t('এই অনুসন্ধানে WhatsApp যুক্ত করুন','Connect WhatsApp to this inquiry')}</summary>
      <p>{t('সংযোগের জন্য সম্মতি দিন। তারপর নিজের WhatsApp থেকে কেন্দ্রীয় নম্বরে লিংকের বার্তাটি পাঠান।','Give consent, then send the prepared message from your WhatsApp account to the central number.')}</p>
      <button type="button" disabled={busy} onClick={connectWhatsApp}>{t('সম্মতি দিয়ে লিংক তৈরি করুন','Consent and create link')}</button>
      {waLink && waLink.receipt===receipt && <a target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
        onClick={event=>{if(Date.now()>=waLink.until){event.preventDefault();setWaLink(null);setMessage(t('লিংকের মেয়াদ শেষ। আবার তৈরি করুন।','The link expired. Create a new link.'));}}}
        href={'https://wa.me/'+whatsappNumber+'?text='+encodeURIComponent('PL-CONNECT '+waLink.token)}>{t('WhatsApp খুলুন · ১০ মিনিটের লিংক','Open WhatsApp · 10-minute link')}</a>}
    </details>}
    <p role="status">{message}</p>
    {current?.replies.map((reply,index)=><p key={reply.created_at+index}><strong>{reply.source==='assistant'?'PROBASH LINK AI':reply.source==='customer'?t('আপনি','You'):t('দায়িত্বপ্রাপ্ত কর্মী','Staff')}</strong> {reply.body}</p>)}
  </form>;
}
