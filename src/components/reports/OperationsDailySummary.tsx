'use client';

import { useEffect, useRef, useState } from 'react';
import { Banknote, ClipboardList, CreditCard, FileCheck2, MessageCircle, RefreshCw, Route } from 'lucide-react';
import { usePaymentLanguage } from '@/components/medical-payments/usePaymentLanguage';
import { createClient } from '@/utils/supabase/client';
import type { LeadReportFilters } from '@/lib/reports/lead-performance';
import { validateDailyOperationsReport, type DailyOperationsReport } from '@/lib/reports/daily-operations';
import css from './OperationsDailySummary.module.css';

type Labels = [string, string];
const sections: Record<string, { title: Labels; description: Labels; icon: typeof Banknote }> = {
 generic_receipts: { title: ['অর্থ ও রসিদ', 'Finance & receipts'], description: ['রসিদের তারিখ অনুযায়ী হিসাব', 'By the recorded receipt date'], icon: Banknote },
 medical_payments: { title: ['মেডিকেল পেমেন্ট', 'Medical payments'], description: ['মাস্টারের অনুমোদনের হিসাব', 'Master payment approvals'], icon: FileCheck2 },
 takamol_payments: { title: ['তাকামুল পেমেন্ট', 'Takamol payments'], description: ['তাকামুল ফি যাচাই ও অনুমোদন', 'Takamol fee verification & approval'], icon: CreditCard },
 passports: { title: ['পাসপোর্ট', 'Passports'], description: ['নিবন্ধন ও বর্তমান রেকর্ড', 'Registration & current records'], icon: ClipboardList },
 workflow: { title: ['ওয়ার্কফ্লো', 'Workflow'], description: ['নথিবদ্ধ অগ্রগতি ও বর্তমান ধাপ', 'Recorded progress & current stages'], icon: Route },
 messaging: { title: ['ইনবক্স ও মেসেজ', 'Inbox & messages'], description: ['গ্রাহক, স্টাফ ও স্বয়ংক্রিয় বার্তা', 'Customer, staff & automated messages'], icon: MessageCircle },
};
const metrics: Record<string, Labels> = {
 approved_count: ['অনুমোদিত পেমেন্ট / রসিদ', 'Approved payments / receipts'], approved_amount_minor: ['অনুমোদিত অঙ্ক', 'Approved amount'], pending_count: ['যাচাইয়ের অপেক্ষায়', 'Pending verification'],
 registered_count: ['নিবন্ধিত পাসপোর্ট', 'Registered passports'], undated_count: ['নিবন্ধনের তারিখ নেই', 'Missing registration date'], records_added: ['ওয়ার্কফ্লোতে যোগ হয়েছে', 'Workflow records added'], recorded_changes: ['নথিবদ্ধ পরিবর্তন', 'Recorded changes'],
 takamol_started: ['তাকামুল শুরু', 'Takamol started'], accounts_submitted: ['অ্যাকাউন্ট তথ্য জমা', 'Accounts submitted'], schedules_uploaded: ['শিডিউল জমা', 'Schedules uploaded'], results_passed: ['পাস নথিবদ্ধ', 'Pass results recorded'], results_failed: ['ফেল নথিবদ্ধ', 'Fail results recorded'], certificates_uploaded: ['সার্টিফিকেট জমা', 'Certificates uploaded'],
 medical_current: ['মেডিকেল রেকর্ড', 'Medical records'], takamol_current: ['তাকামুল রেকর্ড', 'Takamol records'], mofa_current: ['মোফা ও ফিঙ্গার রেকর্ড', 'MOFA & Finger records'], okala_current: ['ওকালা রেকর্ড', 'Okala records'], visa_current: ['ভিসা রেকর্ড', 'Visa records'], manpower_current: ['ম্যানপাওয়ার রেকর্ড', 'Manpower records'],
 incoming: ['গ্রাহকের আসা বার্তা', 'Customer messages'], staff_sent: ['স্টাফের পাঠানো বার্তা', 'Staff messages sent'], staff_failed: ['স্টাফের ব্যর্থ বার্তা', 'Failed staff messages'], staff_pending: ['স্টাফের অপেক্ষমাণ বার্তা', 'Pending staff messages'], ai_sent: ['AI-এর পাঠানো বার্তা', 'AI messages sent'], system_sent: ['স্বয়ংক্রিয় বার্তা', 'System messages sent'],
 whatsapp_incoming: ['WhatsApp-এ এসেছে', 'Incoming WhatsApp'], messenger_incoming: ['Messenger-এ এসেছে', 'Incoming Messenger'], website_incoming: ['ওয়েবসাইটে এসেছে', 'Incoming website'], other_incoming: ['অন্যান্য চ্যানেলে এসেছে', 'Other incoming channels'],
};
const notes: Record<string, Labels> = {
 financial_sections_may_overlap_do_not_add: ['একই লেনদেন একাধিক খাতের রসিদে থাকতে পারে। এই খাতগুলোর অঙ্ক যোগ করে মোট আদায় ধরবেন না।', 'One transaction may appear in more than one receipt category. Do not add these categories as total collections.'],
 receipt_business_date_not_approval_time: ['এটি রসিদে লেখা তারিখের হিসাব; অনুমোদন দেওয়ার সময়ের হিসাব নয়।', 'Uses the date recorded on the receipt, not the time it was approved.'],
 medical_completed_timestamp: ['মাস্টার যে সময়ে মেডিকেল পেমেন্ট সম্পন্ন করেছেন, সেই সময় অনুযায়ী।', 'Counted by the time the Master completed the medical payment.'],
 takamol_approved_timestamp: ['তাকামুল পেমেন্ট অনুমোদনের সংরক্ষিত সময় অনুযায়ী।', 'Counted by the stored Takamol payment approval time.'],
 current_passport_country: ['দেশের ফিল্টার পাসপোর্টের বর্তমান দেশ অনুযায়ী।', 'The country filter uses the passport’s current country.'],
 registration_business_date_not_creation_time: ['পাসপোর্টে লেখা নিবন্ধনের তারিখ ব্যবহার করা হয়েছে; সিস্টেমে তৈরির মুহূর্ত নয়।', 'Uses the recorded passport registration date, not an immutable creation timestamp.'],
 test_passports_excluded: ['চিহ্নিত পরীক্ষার পাসপোর্ট বাদ দেওয়া হয়েছে।', 'Identified test passports are excluded.'],
 undated_passports_not_in_period: ['তারিখ না থাকা পাসপোর্ট নির্বাচিত দিনের নিবন্ধন হিসেবে ধরা হয়নি।', 'Passports without a date are excluded from the selected registration period.'],
 workflow_audit_changes_not_completed_cases: ['নথিবদ্ধ পরিবর্তনের সংখ্যা দেখায়; একজনের একাধিক পরিবর্তন হতে পারে। এটি সম্পন্ন যাত্রীর সংখ্যা নয়।', 'Counts recorded changes. One passenger can have multiple changes; this is not a count of completed passengers.'],
 workflow_snapshots_are_current_not_historical: ['ধাপের সংখ্যা বর্তমান রেকর্ডের হিসাব; একই যাত্রীর একাধিক ধাপের রেকর্ড থাকতে পারে। এগুলো যোগ করে যাত্রী গণনা করবেন না। এটি অতীত দিনের শেষ অবস্থা নয়।', 'Stage counts are current records; one passenger may have records in several stages. Do not add them as unique passengers. Past closing stages are not reconstructed.'],
 known_takamol_events_only: ['সংরক্ষিত তাকামুল কাজের ইতিহাসই গণনা হয়। ইতিহাসবিহীন পুরোনো কাজ এতে থাকে না।', 'Counts recorded Takamol events only. Older activity without history is not included.'],
 messages_are_records_not_people: ['প্রতিটি বার্তা একটি রেকর্ড; একই ব্যক্তির একাধিক বার্তা থাকতে পারে।', 'Counts message records, not people. One contact may have several messages.'],
 sent_is_provider_accepted_not_delivered: ['পাঠানো বার্তা মানেই ফোনে পৌঁছানো বা পড়া নিশ্চিত নয়।', 'Sent messages do not establish delivery to the phone or that they were read.'],
 staff_excludes_ai_and_system: ['স্টাফের হিসাব থেকে AI ও স্বয়ংক্রিয় বার্তা বাদ থাকে।', 'Staff counts exclude AI and system messages.'],
 country_uses_current_linked_lead_unlinked_excluded: ['নির্দিষ্ট দেশের মেসেজে সংযুক্ত লিডের বর্তমান দেশ ব্যবহৃত হয়। লিডের সঙ্গে না মেলা চ্যাট বাদ থাকে; সব দেশ নিলে সেগুলোও আসে।', 'A country filter uses the linked lead’s current country. Unlinked chats are excluded; select All countries to include them.'],
 unknown_channels_separate: ['চ্যানেল নিশ্চিত না হলে অন্যান্য হিসেবে আলাদা দেখানো হয়।', 'Unidentified channels are counted separately under Other.'],
};
export default function OperationsDailySummary({ filters, refreshRevision = 0 }: { filters: LeadReportFilters; refreshRevision?: number }) {
 const { language, t } = usePaymentLanguage();
 const params = new URLSearchParams({ from: filters.from, to: filters.to });
 if(filters.country)params.set('country',filters.country);
 const query=params.toString();
 const [auth, setAuth] = useState<{ identity: string | null; revision: number } | null>(null);
 const [authAttempt, setAuthAttempt] = useState(0);
 const identity=useRef<string | null | undefined>(undefined);
 const [retry, setRetry] = useState(0);
 const [state, setState] = useState<{ scope: string; data: DailyOperationsReport | null; error: boolean }>({ scope: '', data: null, error: false });
 const requestId=useRef(0);
 const scope=`${auth?.revision ?? 'pending'}|${query}|${refreshRevision}|${retry}`;
 useEffect(()=>{
  let active=true,unsubscribe:(()=>void)|undefined;
  void createClient().then(client=>{
   if(!active)return;
   const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
    if(!active)return;
    const next=session?.user.id||null;
    if(next===identity.current&&!['INITIAL_SESSION','TOKEN_REFRESHED','USER_UPDATED'].includes(event))return;
    identity.current=next;
    requestId.current++;
    setState({scope:'',data:null,error:false});
    setAuth(previous=>({identity:next,revision:(previous?.revision||0)+1}));
   });
   unsubscribe=()=>subscription.unsubscribe();
  }).catch(()=>{if(active){setState({scope:'',data:null,error:true});setAuth({identity:null,revision:1});}});
  return()=>{active=false;unsubscribe?.();};
 },[authAttempt]);
 useEffect(()=>{
  if(!auth?.identity)return;
  const controller=new AbortController(),id=++requestId.current;
  let active=true;
  const timer=setTimeout(()=>controller.abort(),30000);
  void fetch(`/api/admin/reports/daily?${query}`,{cache:'no-store',credentials:'same-origin',signal:controller.signal}).then(async response=>{
   if(!response.ok)throw Error('UNAVAILABLE');
   const value:DailyOperationsReport=await response.json();
   if(!validateDailyOperationsReport(value,{from:filters.from,to:filters.to,country:filters.country}))throw Error('INVALID_SCOPE');
   if(active&&requestId.current===id)setState({scope,data:value,error:false});
  }).catch(()=>{if(active&&requestId.current===id)setState({scope,data:null,error:true});}).finally(()=>clearTimeout(timer));
  return()=>{active=false;clearTimeout(timer);controller.abort();};
 },[auth,query,scope,filters.from,filters.to,filters.country]);
 const data=state.scope===scope?state.data:null;
 const failed=(state.scope===scope&&state.error)||auth?.identity===null;
 const pick=(pair:Labels|undefined,fallback:string)=>pair?pair[language==='bn'?0:1]:fallback.replaceAll('_',' ');
 const value=(n:number,unit:string)=>unit==='BDT_MINOR'?new Intl.NumberFormat(language==='bn'?'bn-BD':'en-GB',{style:'currency',currency:'BDT',minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100):n.toLocaleString(language==='bn'?'bn-BD':'en-GB');
 return <section className={css.root} aria-labelledby="operations-daily-heading">
  <div className={css.heading}><div><span>{t('বিভাগের সারসংক্ষেপ','Department summary')}</span><h2 id="operations-daily-heading">{t('এক জায়গায় প্রতিদিনের কাজ','Every department, in one view')}</h2><p>{t('নির্বাচিত তারিখ ও দেশ প্রযোজ্য। স্টাফ ও উৎসের ফিল্টার নিচের লিড রিপোর্টের জন্য।','Uses the selected dates and country. Staff and source filters apply to the lead report below.')}</p></div>{data&&<small>{t('হালনাগাদ','Updated')} {new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'}).format(new Date(data.window.asOf))}</small>}</div>
  <p className={css.accountingNote}>{t('রসিদ, মেডিকেল ও তাকামুলের অঙ্ক আলাদা খাতের হিসাব। একই লেনদেন একাধিক খাতে থাকতে পারে—অঙ্কগুলো যোগ করে মোট আদায় ধরবেন না।','Receipts, Medical and Takamol are separate accounting categories. The same transaction may appear in more than one category; do not add them as total collections.')}</p>
  {failed?<div className={css.failure} role="alert"><strong>{t('বিভাগের সম্পূর্ণ হিসাব পাওয়া যায়নি','The complete department report is unavailable')}</strong><p>{t('আগের বা আংশিক অঙ্ক দেখানো হচ্ছে না। আবার চেষ্টা করুন।','Previous or partial amounts are not shown. Please retry.')}</p><button onClick={()=>auth?.identity?setRetry(n=>n+1):setAuthAttempt(n=>n+1)}><RefreshCw size={16}/>{t('আবার চেষ্টা','Retry')}</button></div>:!data?<div className={css.loading} role="status"><RefreshCw size={19}/>{t('বিভাগগুলোর হিসাব তৈরি হচ্ছে…','Preparing department totals…')}</div>:<div className={css.grid}>{data.sections.map(section=>{
   const definition=sections[section.key],Icon=definition?.icon||ClipboardList;
   return <article key={section.key} className={css.card} data-section={section.key}><header><span className={css.icon}><Icon size={20}/></span><div><h3>{pick(definition?.title,section.key)}</h3><p>{pick(definition?.description,section.key)}</p></div></header>
   {!section.available?<p className={css.unavailable}>{t('এই বিভাগের তথ্য পাওয়া যায়নি','This department is unavailable')}</p>:<dl>{section.metrics.map(metric=><div key={metric.key} data-basis={metric.basis}><dt>{pick(metrics[metric.key],metric.key)}<small>{metric.basis==='snapshot'?t('বর্তমান অবস্থা','Current snapshot'):metric.basis==='recorded_date'?t('নথির তারিখ অনুযায়ী','By record date'):t('নির্বাচিত সময়','Selected period')}</small></dt><dd>{value(metric.value,metric.unit)}</dd></div>)}</dl>}
   {section.notes.length>0&&<details><summary>{t('হিসাবের ব্যাখ্যা','How this is counted')}</summary>{section.notes.map(note=><p key={note}>{pick(notes[note],note)}</p>)}</details>}
   </article>;
  })}</div>}
 </section>;
}
