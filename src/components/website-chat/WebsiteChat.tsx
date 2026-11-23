'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {useBrowserLocation} from '@/components/useBrowserLocation';
import {MessageCircle,Send,X} from 'lucide-react';
import {companies,companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {publicChatCompany} from '@/lib/companies/public-chat-company';
import styles from './widget.module.css';
type Message={id:string;content:string;sender_type:string;created_at:string;message_type?:string;audio_source?:string};
export default function WebsiteChat(){
 const path=usePathname(),location=useBrowserLocation(),host=location.hostname.replace(/^www\./,'');const scope=`${host}:${path==='/srp'||path.startsWith('/srp/')?'srp':''}`;const [choice,setChoice]=useState<{scope:string;company:CompanyId}|null>(null);const company=choice?.scope===scope?choice.company:host?publicChatCompany(host,path==='/srp'||path.startsWith('/srp/')?'srp':undefined):null;const setCompany=(company:CompanyId)=>setChoice({scope,company});const selectable=host==='probashlink.com';const [open,setOpen]=useState(false);const [messages,setMessages]=useState<Message[]>([]);const [text,setText]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const pending=useRef<{id:string;text:string;company:CompanyId}|null>(null);const busyRef=useRef(false);const scroll=useRef<HTMLDivElement>(null);const request=useRef<AbortController|null>(null);
 const hidden=/^\/(?:admin|central|agency-admin|staff-dashboard|marketing-dashboard|agency-invitations|management|ksa|agent|remote|auth|upgrade-preview|workspace|login|reset-password|medical-reports|takamol-pay|takamol-account)(?:\/|$)/.test(path)||path==='/app-download'||path==='/privacy-policy'||path==='/mobile/notifications';
 const [previousCompany,setPreviousCompany]=useState(company);
 if(previousCompany!==company){setPreviousCompany(company);setMessages([]);setError('');}
 useEffect(()=>{pending.current=null;return ()=>request.current?.abort();},[company]);
 useEffect(()=>{scroll.current?.scrollTo({top:scroll.current.scrollHeight,behavior:'smooth'});},[messages]);
 const load=useCallback(async()=>{
  if(!company||busyRef.current)return;
  request.current?.abort();const controller=new AbortController();request.current=controller;
  try{const response=await fetch('/api/website-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'read',company}),cache:'no-store',signal:controller.signal});const data=await response.json();if(!response.ok||!data.success)throw Error('CHAT_UNAVAILABLE');if(data.company===company)setMessages(data.messages);setError('');}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError('চ্যাট খোলা যাচ্ছে না। আবার চেষ্টা করুন।');}
 },[company]);
 useEffect(()=>{if(!open||!company||hidden)return;const controller=new AbortController();request.current?.abort();request.current=controller;
  if(!busyRef.current)fetch('/api/website-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'read',company}),cache:'no-store',signal:controller.signal}).then(async response=>{const data=await response.json();if(!response.ok||!data.success||data.company!==company)throw Error('CHAT_UNAVAILABLE');if(!controller.signal.aborted){setMessages(data.messages);setError('');}}).catch(()=>{if(!controller.signal.aborted)setError('চ্যাট খোলা যাচ্ছে না। আবার চেষ্টা করুন।');});
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void load();},15000);return()=>{clearInterval(timer);controller.abort();request.current?.abort();};
 },[open,company,hidden,load]);

 async function send(event:React.FormEvent){
  event.preventDefault();if(!company||busyRef.current||!text.trim())return;
  const draft=text.trim();if(pending.current&&(pending.current.text!==draft||pending.current.company!==company)){setError('আগের মেসেজের ফল যাচাই করতে আগে সেই মেসেজটিই আবার চেষ্টা করুন।');return;}
  const entry=pending.current||{id:crypto.randomUUID(),text:draft,company};pending.current=entry;busyRef.current=true;setBusy(true);setError('');request.current?.abort();
  try{const response=await fetch('/api/website-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'message',company,request_id:entry.id,text:entry.text}),cache:'no-store',signal:AbortSignal.timeout(75000)});const data=await response.json();if(!response.ok||!data.success)throw Error('CHAT_UNAVAILABLE');if(data.company!==company)throw Error('INVALID_COMPANY');setMessages(data.messages);pending.current=null;setText('');}catch{setError('মেসেজের ফল নিশ্চিত হয়নি। লেখা রাখা আছে; আবার চেষ্টা করলে একই মেসেজের ফল যাচাই হবে।');}finally{busyRef.current=false;setBusy(false);}
 }
 if(hidden||!company)return null;
 const phone=companies[company].whatsapp.replace(/\D/g,'');
 return <div className={styles.widget} lang="bn">{open&&<section className={styles.window} aria-label={`${companyLabels[company]} website chat`}>
  <header className={styles.header}><div><strong>{companyLabels[company]}</strong><small>Customer chat · AI ও অফিসের টিম</small></div><button onClick={()=>setOpen(false)} aria-label="চ্যাট বন্ধ করুন"><X size={20}/></button></header>
  {selectable&&<label className={styles.menu}>এজেন্সি <select value={company} disabled={busy} onChange={event=>{request.current?.abort();setCompany(event.target.value as CompanyId);}}>{(Object.keys(companies) as CompanyId[]).map(id=><option key={id} value={id}>{companyLabels[id]}</option>)}</select></label>}
  <div className={styles.messages} ref={scroll} role="log" aria-live="polite">{messages.length===0&&<p>আসসালামু আলাইকুম। আপনার প্রশ্ন লিখুন। পাসপোর্ট কপি, OTP বা payment তথ্য এই চ্যাটে পাঠাবেন না।</p>}{messages.map(message=><div key={message.id} className={message.sender_type==='customer'?styles.outgoing:styles.incoming}>{message.sender_type==='ai'&&<small>AI</small>}{message.message_type==='audio'&&message.audio_source?.startsWith('/api/website-chat/media/')?<audio controls preload="none" src={message.audio_source} aria-label="অফিসের ভয়েজ মেসেজ" style={{maxWidth:'100%'}}/>:message.content}</div>)}</div>
  {error&&<div className={styles.error} role="status">{error}<button type="button" disabled={busy} onClick={()=>void load()}>আবার দেখুন</button></div>}
  <form className={styles.composer} onSubmit={send}><input aria-label="মেসেজ" value={text} maxLength={1900} disabled={busy} onChange={event=>setText(event.target.value)} placeholder="আপনার প্রশ্ন লিখুন"/><button disabled={busy||!text.trim()} aria-label="মেসেজ পাঠান">{busy?'…':<Send size={19}/>}</button></form>
  {phone&&<footer><a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer">নিজের WhatsApp থেকেও যোগাযোগ করুন</a></footer>}
 </section>}<button className={styles.launcher} onClick={()=>setOpen(value=>!value)} aria-expanded={open}><MessageCircle aria-hidden="true"/><span>চ্যাট করুন</span></button></div>;
}
