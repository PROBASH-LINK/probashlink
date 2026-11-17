'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {supabase,isReadOnlyPreview} from '@/lib/supabase';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import type {KsaFlight} from '@/lib/alislah-ksa-work/client';
import MasterFlightNoticeStatus,{type NoticeState} from './MasterFlightNoticeStatus';
import css from './master-work-ledger.module.css';

type Role='staff'|'passenger';
type SavedPermission={phone:string|null;consent:boolean;proof:string|null;changedAt:string|null;revision:number;canonicalPhone?:string|null;staffUser?:string|null};
type ContactContext={
 key:string;version:number;contacts:Record<Role,SavedPermission>;
 staffCandidates:{userId:string;name:string;phone:string}[];
 ticketReview:{path:string;sha256:string|null;reviewedAt:string|null;reviewed:boolean}|null;
 notifications:NoticeState[];
};
const eligiblePhone=(v:string)=>/^\+[1-9]\d{7,14}$/.test(v);
const blockedPreview=()=>isReadOnlyPreview||process.env.NEXT_PUBLIC_VERCEL_ENV==='preview';

type Props={flight:KsaFlight;onClose:()=>void;onChange:()=>void};
export default function MasterFlightContacts(props:Props){
 return <FlightContactsForm key={`${props.flight.key}:${props.flight.ticketPath}:${props.flight.assignmentVersion}`} {...props}/>;
}
function FlightContactsForm({flight,onClose,onChange}:Props){
 const {language}=useMasterLanguage();const t=(en:string,bn:string)=>language==='en'?en:bn;
 const [role,setRole]=useState<Role>('passenger'),[context,setContext]=useState<ContactContext|null>(null);
 const [draft,setDraft]=useState<{phone:string;person:string;proof:string;consent:boolean}|null>(null);
 const contact=context?.contacts[role];
 const form=draft??{phone:contact?.phone||(role==='passenger'?contact?.canonicalPhone:'')||'',person:role==='staff'?contact?.staffUser||'':'',proof:'',consent:false};
 const {phone,person,proof,consent}=form;
 const setPhone=(phone:string)=>setDraft({...form,phone,consent:false});
 const setPerson=(person:string)=>setDraft({...form,person,consent:false});
 const setProof=(proof:string)=>setDraft({...form,proof});
 const setConsent=(consent:boolean)=>setDraft({...form,consent});
 const [opened,setOpened]=useState(false),[approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const box=useRef<HTMLElement>(null),generation=useRef(0),inProgress=useRef(false);
 const load=useCallback(()=>{
   const generationId=++generation.current;
   return Promise.resolve(supabase.rpc('alislah_ksa_notice_contact_context',{p_key:flight.key})).then(({data,error})=>{
   if(generationId!==generation.current)return;
   if(error||!data||data.key!==flight.key||!data.contacts||!Array.isArray(data.staffCandidates)||!Array.isArray(data.notifications)){
     setContext(null);throw Error('Could not verify notice contacts. · বার্তার অনুমতি যাচাই হয়নি।');
   }
   setContext(data as ContactContext);setDraft(null);
   });
 },[flight.key]);
 const invalidate=useCallback(()=>{generation.current++;},[]);
 useEffect(()=>{void load().catch(e=>setMessage(e.message));box.current?.scrollIntoView({block:'nearest'});return invalidate;},[load,invalidate]);
 async function persist(write:()=>Promise<void>){
   if(inProgress.current||blockedPreview())return;
   inProgress.current=true;setBusy(true);setMessage('');
   try{await write();await load();onChange();setMessage(t('Saved.','সংরক্ষিত হয়েছে।'));}
   catch(cause){setMessage(cause instanceof Error?cause.message:t('Could not confirm.','নিশ্চিত হয়নি।'));}
   finally{inProgress.current=false;setBusy(false);}
 }
 const saved=context?.contacts[role],staff=context?.staffCandidates.find(c=>c.userId===person);
 async function permission(e:FormEvent,allow:boolean){
   e.preventDefault();if(!context)return;
   const number=allow?(role==='staff'?staff?.phone:phone.trim()):saved?.phone;
   const id=role==='staff'?(allow?staff?.userId:saved?.staffUser):null;
   const reason=allow?proof.trim():(proof.trim()||t('Permission revoked by owner','মালিক অনুমতি প্রত্যাহার করেছেন'));
   if(!number||!eligiblePhone(number)||reason.length<3||(allow&&!consent)||(role==='staff'&&!id)){setMessage(t('Choose a verified contact, record how permission was obtained, then confirm.','যাচাই করা পরিচয় ও নম্বর বেছে সম্মতির উৎস লিখে নিশ্চিত করুন।'));return;}
   await persist(async()=>{
     const result=await supabase.rpc('alislah_ksa_notice_contact_update',{p_key:flight.key,p_role:role,p_phone:number,p_staff_user:id||null,p_consent:allow,p_proof:reason,p_expected_revision:saved?.revision??0});
     if(result.error||result.data?.ok!==true)throw Error(t('The record or source number changed. Refresh and check the current contact.','রেকর্ড বা মূল নম্বর বদলেছে। রিফ্রেশ করে যাচাই করুন।'));
   });
 }
 async function review(allow:boolean){
   if(!flight.ticketPath||!flight.assignmentVersion||(allow&&(!opened||!approved)))return;
   await persist(async()=>{
     const r=await fetch('/api/master/alislah-ksa-work/ticket-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:flight.key,version:flight.assignmentVersion,path:flight.ticketPath,approved:allow})});
     const b=await r.json();if(!r.ok||b.ok!==true)throw Error(t('The ticket or its assignment changed. Reopen the current PDF.','বর্তমান টিকিট আবার খুলে যাচাই করুন।'));
     setApproved(false);setOpened(false);
   });
 }
 return <section ref={box} className={css.panel} aria-label={t('WhatsApp permissions','WhatsApp অনুমতি')}>
   <div className={css.heading}><h3>{flight.name} · {t('WhatsApp notices','WhatsApp বার্তা')}</h3><button className={css.button} type="button" disabled={busy} onClick={onClose}>{t('Close','বন্ধ')}</button></div>
   {!context?<button className={css.button} onClick={()=>void load().catch(e=>setMessage(e.message))}>{t('Refresh contacts','যোগাযোগ রিফ্রেশ')}</button>:<>
     <MasterFlightNoticeStatus notices={context.notifications} t={t}/>
     <div className={css.actions}>{(['passenger','staff'] as const).map(r=><button key={r} type="button" disabled={busy} className={css.tab} aria-pressed={r===role} onClick={()=>{setRole(r);setDraft(null);setMessage('');}}>{r==='staff'?t('Assigned staff','অ্যাসাইন স্টাফ'):t('Passenger','যাত্রী')}</button>)}</div>
     <p>{saved?.consent?t('Consent recorded','সম্মতি সংরক্ষিত'):t('Consent pending','সম্মতি বাকি')}{saved?.phone&&<> · {saved.phone}</>}{saved?.changedAt&&<> · {saved.changedAt.slice(0,10)}</>}</p>
     {saved?.proof&&<small>{saved.proof}</small>}
     <form className={css.form} onSubmit={e=>void permission(e,true)}>
       {role==='staff'?<label>{t('Verified assigned staff account','যাচাই করা অ্যাসাইন স্টাফ অ্যাকাউন্ট')}<select value={person} disabled={busy} onChange={e=>{setPerson(e.target.value);}}>
         <option value="">{t('Select staff account','অ্যাকাউন্ট বেছে নিন')}</option>{context.staffCandidates.map(st=><option key={st.userId} value={st.userId}>{st.name} · {st.phone}</option>)}
       </select>{!context.staffCandidates.length&&<small>{t('A verified staff account linked to this passenger is required.','এই যাত্রীর সঙ্গে যুক্ত যাচাই করা স্টাফ অ্যাকাউন্ট প্রয়োজন।')}</small>}</label>
       :<label>{t('Passenger WhatsApp number','যাত্রীর WhatsApp নম্বর')}<input type="tel" autoComplete="off" placeholder="+880…" value={phone} disabled={busy} onChange={e=>{setPhone(e.target.value);}}/>{saved?.canonicalPhone&&<small>{t('Passport List number','পাসপোর্ট লিস্টের নম্বর')} · {saved.canonicalPhone}</small>}</label>}
       <label>{t('How was permission verified?','সম্মতি কীভাবে যাচাই করা হয়েছে?')}<input value={proof} minLength={3} maxLength={500} required disabled={busy} onChange={e=>setProof(e.target.value)}/></label>
       <label className={css.consent}><input type="checkbox" required checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/><span>{t('I confirmed this person owns the number and agreed to receive AL ISLAH flight messages.','আমি নম্বরের মালিকানা যাচাই করেছি এবং তিনি AL ISLAH-এর ফ্লাইট বার্তা পেতে সম্মতি দিয়েছেন।')}</span></label>
       <div className={css.actions}><button className={css.primary} disabled={busy||!consent||role==='staff'&&!staff}>{t('Save permission','অনুমতি সংরক্ষণ')}</button>
       {saved?.consent&&<button type="button" className={css.button} disabled={busy} onClick={e=>void permission(e,false)}>{t('Revoke permission','অনুমতি প্রত্যাহার')}</button>}</div>
     </form>
     {flight.ticketPath&&!!flight.assignmentVersion&&<details><summary>{t('WhatsApp PDF attachment','WhatsApp-এ পিডিএফ সংযুক্তি')}</summary><div className={css.form}>
       <p>{context.ticketReview?.reviewed?t('Reviewed original PDF approved for this assignment.','এই অ্যাসাইনমেন্টের যাচাই করা মূল PDF অনুমোদিত।'):t('An itinerary cover is attached. The original ticket opens from the trip link.','বার্তায় ভ্রমণসূচি থাকে। ট্রিপ লিংক থেকে মূল টিকিট খোলে।')}</p>
       <a href={'/api/master/alislah-ksa-work/ticket?key='+encodeURIComponent(flight.key)} target="_blank" rel="noopener noreferrer" onClick={()=>setOpened(true)}>{t('Open current original PDF for review','বর্তমান মূল PDF খুলে যাচাই করুন')}</a>
       <label className={css.consent}><input type="checkbox" disabled={busy||!opened} checked={approved} onChange={e=>setApproved(e.target.checked)}/><span>{t('I reviewed this exact PDF. It contains no protected passport or ID numbers and may be shared with all three recipients.','আমি এই PDF যাচাই করেছি। এতে সুরক্ষিত পাসপোর্ট বা পরিচয় নম্বর নেই এবং তিন প্রাপকের সঙ্গেই শেয়ার করা যাবে।')}</span></label>
       <div className={css.actions}><button type="button" className={css.button} disabled={!approved||busy} onClick={()=>void review(true)}>{t('Approve original for pending notices','বাকি বার্তার জন্য মূল PDF অনুমোদন')}</button>
       {context.ticketReview?.reviewed&&<button className={css.button} disabled={busy} onClick={()=>void review(false)}>{t('Use itinerary cover','ভ্রমণসূচি ব্যবহার করুন')}</button>}</div>
     </div></details>}
   </>}
   {message&&<p role="status">{message}</p>}
 </section>;
}
