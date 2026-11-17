'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {sharedLessonDraft,trainingCommonLesson} from '@/lib/marketing-agent/shared-lesson';
import {BookOpen,Brain,CheckCircle2,ChevronDown,Clock3,Globe,LoaderCircle,Pencil,RefreshCw,Send,ShieldCheck,Sparkles,Trash2,Undo2} from 'lucide-react';
import {trainingTopics,trainingQuota,type TrainingTopic,type TrainingState,type TrainingEntry,type TrainingCustomerQuestion,type TrainingCustomerSource} from '@/lib/marketing-agent/training-model';
import TrainingComposer from './TrainingComposer';
import {composerPrompt,composerReply} from '@/lib/marketing-agent/composer';
import s from './marketing.module.css';
type Recognition={lang:string;interimResults:boolean;continuous:boolean;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onend:(()=>void)|null;onerror:((e:{error:string})=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type SpeechBrowser=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
const errors:Record<string,string>={TRAINING_CUSTOMER_QUESTION_UNAVAILABLE:'এই প্রশ্নটি এখন উত্তর দেওয়ার অপেক্ষায় নেই। Refresh করে তালিকা দেখুন।',TRAINING_HISTORY_EDIT_CHANGED:'এই আলাপের সংশোধিত সংস্করণ আছে। ইতিহাস রিফ্রেশ করে নতুন আলাপটি এডিট করুন।',TRAINING_HISTORY_EDIT_EXPIRED:'সংশোধন সংরক্ষণের সময় শেষ হয়েছে। লেখা রেখে আবার চেষ্টা করুন।',TRAINING_HISTORY_EDIT_REQUIRED:'এই সংশোধন এডিট বাটন দিয়ে সংরক্ষণ করুন।',TRAINING_HISTORY_DELETED:'এই আলাপটি ডিলিট করা হয়েছে। ইতিহাস রিফ্রেশ করে দেখুন।',TRAINING_AUTO_NEEDS_OWNER:'এই প্রশ্নের জন্য আপনার শেখানো তথ্য যথেষ্ট নেই। নিজের উত্তর দিয়ে শেখান, তারপর আবার চালু করুন।',TRAINING_AUTO_UNGROUNDED:'তৈরি উত্তর আপনার শেখানো তথ্যের সঙ্গে যথেষ্ট মেলেনি। চক্র থেমেছে; নিজের উত্তর দিয়ে স্পষ্ট করে শেখাতে পারেন।',TRAINING_AUTO_RESPONSE_INVALID:'সম্পূর্ণ ও ব্যবহারযোগ্য স্বয়ংক্রিয় উত্তর পাওয়া যায়নি। চক্র থেমেছে; পরে আবার শুরু করতে পারেন।',AI_RATE_LIMITED:'AI সেবার বর্তমান সীমা শেষ হয়েছে। চক্র থেমেছে; পরে আবার শুরু করুন।',AI_CREDENTIAL_OR_MODEL_REJECTED:'AI সেবার সংযোগ বা মডেল ব্যবহার করা যাচ্ছে না। সেটআপ পরীক্ষা করে তারপর আবার শুরু করতে হবে।',AI_PROVIDER_UNAVAILABLE:'AI সেবা এখন পাওয়া যাচ্ছে না। চক্র থেমেছে; পরে আবার চেষ্টা করুন।',TRAINING_CONTEXT_TOO_LARGE:'একসঙ্গে ব্যবহার করার জন্য শেখানো তথ্য বেশি হয়ে গেছে। ইতিহাসে অপ্রয়োজনীয় শেখা বন্ধ করে আবার চেষ্টা করুন।',TRAINING_AUTO_FAILED:'স্বয়ংক্রিয় আলাপ সম্পূর্ণ হয়নি। ইতিহাস দেখে আবার শুরু করুন।',TRAINING_AUTO_INSUFFICIENT_FACTS:'এই প্রশ্নের উত্তর দেওয়ার মতো আপনার শেখানো তথ্য যথেষ্ট নেই। আগে নিজের উত্তর দিয়ে শেখান।',TRAINING_AUTO_GROUNDING_FAILED:'তৈরি উত্তর আপনার শেখানো তথ্যের সঙ্গে যথেষ্ট মেলেনি। চক্র থেমেছে; নিজের উত্তর দিয়ে তথ্য যোগ করতে পারেন।',TRAINING_AUTO_CANCELLED:'স্বয়ংক্রিয় উত্তরটি বন্ধ হয়েছে। এটি আর পাঠানো হবে না।',TRAINING_AUTO_NOT_READY:'স্বয়ংক্রিয় উত্তরটি প্রস্তুত হয়নি। ইতিহাস দেখে আবার শুরু করুন।',TRAINING_AUTO_SOURCES_CHANGED:'উত্তরের ভিত্তি হিসেবে থাকা শেখা বদলেছে। ইতিহাস দেখে নতুন করে শুরু করুন।',SIGN_IN_REQUIRED:'সেশন শেষ হয়েছে। আবার মাস্টার অ্যাকাউন্টে লগইন করুন।',TRAINING_BUSY:'একটি উত্তর বা উৎস যাচাই চলছে। কিছুক্ষণ পরে Refresh করুন।',TRAINING_RATE_LIMITED:'পরের অনুরোধের সময় বা ব্যবহারসীমার কারণে অপেক্ষা প্রয়োজন। সময় হলে চালু সেশন আবার চেষ্টা করবে।',TRAINING_CUSTOMER_QUESTIONS_COMPLETE:'নির্বাচিত বিষয়ে সংগ্রহ করা গ্রাহক-প্রশ্নের মধ্যে নতুন কাজ নেই। তথ্য প্রয়োজন এমন প্রশ্ন নিচের তালিকায় আছে।',TRAINING_AUTO_PRACTICE_COMPLETE:'এই বিষয়ে আগে শেখানো তথ্য দিয়ে নতুন অনুশীলনের প্রশ্ন আর পাওয়া যায়নি। নতুন তথ্য শেখালে আবার চালু করতে পারবেন।',TRAINING_RESPONSE_INVALID:'শেখার প্রস্তাব সম্পূর্ণভাবে যাচাই করা যায়নি। পরে আবার বলুন।',TRAINING_RESEARCH_UNAVAILABLE:'বাইরের উৎস পড়ার সেবা পাওয়া যায়নি। গবেষণা ছাড়া আলাপ শুরু করতে পারেন।',TRAINING_RESEARCH_NO_SOURCES:'নির্ধারিত সরকারি উৎস থেকে নিশ্চিত লিংক পাওয়া যায়নি। কোনো উৎস পড়েছে বলে দেখানো হয়নি।',TRAINING_RESEARCH_INCOMPLETE:'উৎস পড়া সম্পূর্ণ হয়নি। আগে থেকে থাকা তথ্য দিয়ে কথা বলা যাবে।',TRAINING_QUESTION_REQUIRED:'আগে এই বিষয়ে একটি প্রশ্ন শুরু করুন।',TRAINING_QUESTION_CHANGED:'এই বিষয়ের প্রশ্ন অন্য ট্যাব বা ডিভাইস থেকে বদলেছে। আপনার লেখা রাখা হয়েছে। Refresh করে বর্তমান প্রশ্ন দেখে উত্তরটি মিলিয়ে নিন।',PREVIEW_READ_ONLY:'এই প্রিভিউতে সংরক্ষণ ও AI অনুরোধ বন্ধ আছে।',TRAINING_PUBLICATION_FAILED:'আলাপ সেভ হয়েছে, তবে গ্রাহকের শেখা চালু হয়নি। ইতিহাস থেকে আবার চেষ্টা করুন।',TRAINING_TEACHING_INVALID:'গ্রাহকের জন্য উপযোগী প্রশ্ন-উত্তর তৈরি হয়নি। আবার চেষ্টা করুন।',TRAINING_ALREADY_WITHDRAWN:'এই শেখা আপনি বন্ধ করেছেন। এটি আবার স্বয়ংক্রিয়ভাবে চালু হবে না।'};
async function trainingApi(method:'GET'|'POST',body?:unknown,page=0,keepalive=false,trash=false){const r=await fetch(`/api/admin/marketing/training?company=alislah&page=${page}${trash?'&view=trash':''}`,{method,cache:'no-store',keepalive,headers:method==='POST'?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok){const retryAfterSeconds=typeof v.retryAfterSeconds==='number'&&Number.isFinite(v.retryAfterSeconds)&&v.retryAfterSeconds>0&&v.retryAfterSeconds<=3600?v.retryAfterSeconds:undefined;const retryAt=typeof v.retryAt==='string'&&Number.isFinite(Date.parse(v.retryAt))?v.retryAt:undefined;const message=v.error==='TRAINING_RATE_LIMITED'&&retryAt?`অ্যাপের আলাপের সীমা পূর্ণ হয়েছে। পরের সুযোগ ${new Date(retryAt).toLocaleTimeString('bn-BD',{timeZone:'Asia/Dhaka'})} (বাংলাদেশ সময়)। নির্ধারিত বিরতি বা এই কাজের ব্যবহারসীমা অনুযায়ী আবার চলবে।`:errors[v.error]||'প্রশিক্ষণের কাজটি নিশ্চিত হয়নি। Refresh করে অবস্থা দেখুন।';throw Object.assign(Error(message),{code:v.error,retryAt,retryAfterSeconds,retryReason:v.retryReason==='pace'?'pace':'hourly',quota:trainingQuota(v.quota)});}return v;}
export default function TrainingCoach({guidanceUnsaved=false,profileRevision=0}:{guidanceUnsaved?:boolean;profileRevision?:number}){
 const [state,setState]=useState<TrainingState|null>(null),[topic,setTopic]=useState<TrainingTopic>('preparation'),[answer,setAnswer]=useState(''),[question,setQuestion]=useState('');
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[listening,setListening]=useState(false);
 const live=useRef(true),lock=useRef(false),recognition=useRef<Recognition|null>(null),backfillAttempted=useRef(new Set<string>()),submissionIds=useRef(new Map<string,string>());
 const [attemptedEntries,setAttemptedEntries]=useState<Set<string>>(()=>new Set());
 function markBackfill(id:string){backfillAttempted.current.add(id);setAttemptedEntries(previous=>new Set(previous).add(id));}
 const [sharedLesson,setSharedLesson]=useState<{entryId:string;title:string;rule:string}|null>(null),[sharedReviewed,setSharedReviewed]=useState(false);
 const sharedRequests=useRef(new Map<string,string>()),activationRequests=useRef(new Map<string,string>()),answerInput=useRef<HTMLTextAreaElement|null>(null),focusQuestion=useRef<string|null>(null);
 const [historyFilter,setHistoryFilter]=useState<'all'|'waiting'|'deleted'>('all');
 const [editDraft,setEditDraft]=useState<{entry:TrainingEntry;question:string;answer:string;requestId:string}|null>(null),editPanel=useRef<HTMLElement|null>(null);
 const editingEntryId=editDraft?.entry.id;
 useEffect(()=>{if(editingEntryId){editPanel.current?.focus();editPanel.current?.scrollIntoView({behavior:'smooth',block:'center'});}},[editingEntryId]);
 const historyView=useRef<'active'|'trash'>('active'),[deleteEntry,setDeleteEntry]=useState<TrainingEntry|null>(null),deletePanel=useRef<HTMLElement|null>(null);
 useEffect(()=>{if(deleteEntry){deletePanel.current?.focus();deletePanel.current?.scrollIntoView({behavior:'smooth',block:'center'});}},[deleteEntry]);
 const load=useCallback(async(page=0)=>{const v=await trainingApi('GET',undefined,page,false,historyView.current==='trash') as TrainingState;if(live.current)setState(v);return v;},[]);
 useEffect(()=>{live.current=true;load().catch(e=>{if(live.current)setError(e.message);});return()=>{live.current=false;recognition.current?.abort();window.speechSynthesis?.cancel();};},[load]);
 const current=state?.latest.find(e=>e.topic===topic),entries=state?.entries??[];
 const waitingEntries=entries.filter(ownerInformationNeeded),visibleEntries=historyFilter==='waiting'?waitingEntries:entries;
 const customerQueue=state?.customerQueue,ownerQuestions=customerQueue?.pending.filter(item=>item.status==='needs_owner')??[];
 useEffect(()=>{if(focusQuestion.current&&current?.id===focusQuestion.current&&!busy){answerInput.current?.focus();focusQuestion.current=null;}},[current?.id,busy]);
 const questionScope=`${current?.id??''}:${current?.output?.question??''}`;
 const [previousQuestionScope,setPreviousQuestionScope]=useState(questionScope);
 if(previousQuestionScope!==questionScope){setPreviousQuestionScope(questionScope);setQuestion(current?.output?.question??'');}
 useEffect(()=>{
  if(!state||lock.current)return;
  const pending=state.entries.filter(entry=>!entry.deleted_at&&entry.kind==='answer'&&entry.answer_source!=='ai_assisted'&&entry.state==='complete'&&entry.publication_state==='unpublished'&&!backfillAttempted.current.has(entry.id));
  if(!pending.length)return;
  lock.current=true;setBusy('publishExisting');setError('');setNotice('');
  void (async()=>{
   let firstError='';
   for(const entry of pending){
    if(!live.current)break;
    markBackfill(entry.id);
    try{await trainingApi('POST',{company:'alislah',operation:'publishExisting',requestId:crypto.randomUUID(),data:{entryId:entry.id}});}
    catch(e){if(!firstError)firstError=e instanceof Error?e.message:'আগের উত্তর থেকে গ্রাহকের শেখা চালু হয়নি।';}
   }
   if(live.current){await load(state.page);if(firstError)setError(firstError);else setNotice('আগের উত্তরগুলোর শেখার অবস্থা হালনাগাদ হয়েছে। নিচের ইতিহাসে দেখুন।');}
  })().catch(e=>{if(live.current)setError(e instanceof Error?e.message:'শেখার অবস্থা আনা যায়নি। Refresh করুন।');}).finally(()=>{lock.current=false;if(live.current)setBusy('');});
 },[state,busy,load]);
 function applyQuota(error:unknown){const quota=error&&typeof error==='object'&&'quota' in error?trainingQuota(error.quota):null;if(live.current&&quota)setState(old=>old?{...old,quota}:old);}

 async function run(label:string,work:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(label);setError('');setNotice('');try{await work();}catch(e){applyQuota(e);if(live.current)setError(e instanceof Error?e.message:'কাজটি সম্পূর্ণ হয়নি।');}finally{lock.current=false;if(live.current)setBusy('');}}
 async function draft(kind:'question'|'answer'){
  if(guidanceUnsaved){setError('আগে ব্যবসার নির্দেশনা সংরক্ষণ করুন।');return;}
  await run(kind==='question'?'draftQuestion':'draftAnswer',async()=>{
   const response=await fetch('/api/admin/marketing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company:'alislah',operation:'generate',requestId:crypto.randomUUID(),data:{mode:'chat',message:composerPrompt(kind,topic,question,answer),startDate:new Date().toISOString().slice(0,10),revision:profileRevision}}),signal:AbortSignal.timeout(95000)});
   const value=await response.json();if(!response.ok)throw Error(errors[value.error]||'খসড়া তৈরি হয়নি। আপনার লেখা রাখা হয়েছে; পরে আবার চেষ্টা করুন।');
   let text;try{text=composerReply(value,kind);}catch{throw Error('সম্পূর্ণ মাপের খসড়া পাওয়া যায়নি। আপনার লেখা রাখা হয়েছে; আবার চেষ্টা করুন।');}
   if(kind==='question')setQuestion(text);else setAnswer(text);
   setNotice(kind==='question'?'সম্ভাব্য প্রশ্নের খসড়া প্রস্তুত। নিজে সংশোধন করে উত্তর দিন।':'উত্তরের খসড়া প্রস্তুত। দেখে সংশোধন করে শেষের বাটনে সরাসরি শেখান।');
  });
 }
 async function teach(){
  if(!question.trim()||!answer.trim()||guidanceUnsaved){setError('প্রশ্ন, উত্তর ও সংরক্ষিত ব্যবসার নির্দেশনা মিলিয়ে নিন।');return;}
  await run('answer',async()=>{
   let questionId=current?.id;
   if(!questionId||current?.output?.question!==question.trim()){
    const binding='question:'+topic+':'+question.trim();let id=submissionIds.current.get(binding);if(!id){id=crypto.randomUUID();submissionIds.current.set(binding,id);}
    const prepared=await trainingApi('POST',{company:'alislah',operation:'interview',requestId:id,data:{topic,kind:'start',answer:'',question:question.trim()}});
    if(prepared.entry?.state!=='complete'||prepared.entry?.output?.question!==question.trim())throw Error('প্রশ্ন সংরক্ষণ নিশ্চিত হয়নি। আপনার লেখা রাখা হয়েছে।');
    questionId=prepared.entry.id;
   }
   const binding='answer:'+questionId+':'+answer.trim();let id=submissionIds.current.get(binding);if(!id){id=crypto.randomUUID();submissionIds.current.set(binding,id);}
   const value=await trainingApi('POST',{company:'alislah',operation:'interview',requestId:id,data:{topic,kind:'answer',answer:answer.trim(),expectedQuestionId:questionId}});
   await load();
   if(value.entry?.state!=='complete')throw Error('উত্তর সংরক্ষণের ফল অপেক্ষমাণ। ইতিহাস দেখে নিন; আপনার লেখা রাখা হয়েছে।');
   setAnswer('');setNotice(value.entry.publication_state==='published'?'আপনার উত্তর সংরক্ষিত হয়েছে এবং AL ISLAH-এর গ্রাহকের শেখা চালু হয়েছে।':'উত্তর সংরক্ষিত হয়েছে। শেখা এখনও চালু হয়নি; ইতিহাসে কারণ ও পরের করণীয় দেখুন।');
  });
 }
 async function takeCustomerQuestion(){
  if(answer.trim()||guidanceUnsaved){setError(answer.trim()?'আগে লেখা উত্তরটি পাঠান অথবা মুছে দিন।':'আগে ব্যবসার নির্দেশনা সংরক্ষণ করুন।');return;}
  await run('customerQuestion',async()=>{
   const v=await trainingApi('POST',{company:'alislah',operation:'autoCustomerQuestion',requestId:crypto.randomUUID(),data:{topic,expectedQuestionId:current?.id??null}});
   const updated=await load();if(updated.latest.find(entry=>entry.topic===topic)?.id!==v.entry?.id)throw Error('বর্তমান প্রশ্ন বদলেছে। Refresh করে প্রশ্ন মিলিয়ে নিন।');
   if(live.current){focusQuestion.current=v.entry.id;setNotice('গ্রাহকের মেসেজ থেকে প্রশ্ন নেওয়া হয়েছে। নিজের তথ্য লিখে বা বলে শেখান।');}
  });
 }
 async function interview(kind:'start'|'answer'|'research'){
  if(guidanceUnsaved){setError('ব্যবসার নির্দেশনায় পরিবর্তন আছে। আগে সেটি সংরক্ষণ করুন।');return;}
  if(kind==='answer'&&!answer.trim())return;
  await run(kind,async()=>{const v=await trainingApi('POST',{company:'alislah',operation:'interview',requestId:crypto.randomUUID(),data:{topic,kind,answer:kind==='answer'?answer:'',...(kind==='answer'?{expectedQuestionId:current?.id}:{})}});await load();if(kind==='answer')setAnswer('');setNotice(v.entry?.state==='complete'?(kind==='answer'?(v.entry.publication_state==='published'?'আপনার উত্তর সংরক্ষিত হয়েছে এবং গ্রাহকের শেখা চালু হয়েছে। পরের প্রশ্নের উত্তর দিন।':'আপনার উত্তর সংরক্ষিত হয়েছে। গ্রাহকের শেখার অবস্থা নিচের ইতিহাসে দেখুন।'):'আলাপ সংরক্ষিত হয়েছে। পরের প্রশ্নের উত্তর দিন।'):'আলাপের ফল অপেক্ষমাণ। Refresh করে দেখুন।');});
 }
 async function activateCustomerQuestion(item:TrainingCustomerQuestion){
  if(answer.trim()||guidanceUnsaved){setError(answer.trim()?'আপনার লেখা উত্তর আছে। সেটি পাঠান অথবা নিজে মুছে তারপর অন্য প্রশ্ন নিন।':'আগে ব্যবসার নির্দেশনা সংরক্ষণ করুন।');return;}
  await run('activateCustomer',async()=>{
   const expectedQuestionId=state?.latest.find(entry=>entry.topic===item.topic)?.id??null,binding=item.id+':'+(expectedQuestionId??'none'),requestId=activationRequests.current.get(binding)??crypto.randomUUID();activationRequests.current.set(binding,requestId);
   const v=await trainingApi('POST',{company:'alislah',operation:'activateCustomerQuestion',requestId,data:{queueId:item.id,expectedQuestionId}});
   if(v.entry?.customer_question_id!==item.id||v.entry?.question_origin!=='customer_message'||v.entry?.state!=='complete'||v.entry?.kind!=='start'||v.entry?.topic!==item.topic)throw Error('নির্বাচিত গ্রাহক-প্রশ্নটি নিশ্চিত হয়নি। Refresh করে আবার দেখুন।');
   const updated=await load();if(updated.latest.find(entry=>entry.topic===item.topic)?.id!==v.entry.id)throw Error('এই বিষয়ের বর্তমান প্রশ্ন বদলেছে। Refresh করে প্রশ্ন মিলিয়ে নিন।');
   if(live.current){focusQuestion.current=v.entry.id;setTopic(item.topic);setNotice('গ্রাহকের প্রশ্নটি উত্তর দেওয়ার জন্য খোলা হয়েছে। নিজের সঠিক তথ্য লিখে বা বলে শেখান।');}
  });
 }
 function dictate(){
  if(recognition.current){recognition.current.stop();return;}
  const browser=window as SpeechBrowser,Constructor=browser.SpeechRecognition||browser.webkitSpeechRecognition;
  if(!Constructor){setError('এই ব্রাউজারে ভয়েস ইনপুট নেই। লিখে উত্তর দিতে পারেন।');return;}
  window.speechSynthesis?.cancel();const r=new Constructor();r.lang='bn-BD';r.interimResults=false;r.continuous=false;
  r.onresult=e=>{const text=Array.from(e.results).map(x=>x[0]?.transcript||'').join(' ').trim();if(text&&live.current)setAnswer(old=>(old.trim()+' '+text).trim().slice(0,2000));};
  r.onerror=e=>{if(live.current)setError(e.error==='not-allowed'?'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। লিখে উত্তর দিন।':'কথা লেখা হয়নি। আবার বলুন অথবা লিখে দিন।');};
  r.onend=()=>{recognition.current=null;if(live.current)setListening(false);};recognition.current=r;setError('');try{r.start();setListening(true);}catch{recognition.current=null;setListening(false);setError('ভয়েস ইনপুট শুরু হয়নি। লিখে উত্তর দিন।');}
 }
 function beginEdit(entry:TrainingEntry){
  if(answer.trim()||guidanceUnsaved||busy||entry.replaced_by)return;
  setDeleteEntry(null);setEditDraft({entry,question:entry.output?.customerTeaching?.question||entry.question||entry.output?.question||'',answer:entry.output?.customerTeaching?.answer||entry.generated_answer||entry.owner_answer||'',requestId:crypto.randomUUID()});
 }
 async function saveEdit(){
  if(!editDraft||busy||!editDraft.question.trim()||!editDraft.answer.trim())return;
  const draft=editDraft;
  await run('editHistory',async()=>{
   try{
    const result=await trainingApi('POST',{company:'alislah',operation:'editHistory',requestId:draft.requestId,data:{entryId:draft.entry.id,question:draft.question.trim(),answer:draft.answer.trim(),communicationRule:draft.entry.output?.customerTeaching?.communicationRule??''}});
    await load();
    if(result.entry?.publication_state==='published'){setEditDraft(null);setNotice('সংশোধিত উত্তর সংরক্ষিত হয়েছে এবং গ্রাহকের জন্য চালু হয়েছে। আগের সংস্করণ ইতিহাসে আছে।');}
    else{setEditDraft(old=>old?{...old,requestId:crypto.randomUUID()}:old);setError('সংশোধন থেকে গ্রাহকের শেখা চালু হয়নি। লেখা রাখা হয়েছে; সঠিক তথ্য দিয়ে আবার চেষ্টা করুন।');}
   }catch(e){if(e&&typeof e==='object'&&'code' in e)setEditDraft(old=>old?{...old,requestId:crypto.randomUUID()}:old);throw e;}
  });
 }
 async function historyTab(view:'all'|'waiting'|'deleted'){
  if(busy)return;
  const target=view==='deleted'?'trash':'active';setHistoryFilter(view);setDeleteEntry(null);
  if(historyView.current!==target){historyView.current=target;await run('history',()=>load().then(()=>undefined));}
 }
 async function changeHistory(entry:TrainingEntry,operation:'deleteHistory'|'restoreHistory'){
  if(answer.trim()||guidanceUnsaved){setError('আগে আপনার চলতি উত্তর বা ব্যবসার নির্দেশনা সংরক্ষণ করুন।');return;}
  await run(operation,async()=>{
   await trainingApi('POST',{company:'alislah',operation,requestId:crypto.randomUUID(),data:{entryId:entry.id}});
   setDeleteEntry(null);
   const updated=await load(state?.page??0);if(!(updated.entries?.length)&&updated.page>0)await load(updated.page-1);
   setNotice(operation==='deleteHistory'?'আলাপটি ডিলিট করা তালিকায় গেছে। এর চালু শেখা ও নির্ভরশীল AI শেখা বন্ধ হয়েছে।':'আলাপটি ইতিহাসে ফিরেছে। গ্রাহকের শেখা বন্ধ আছে; প্রয়োজন হলে নতুন উত্তর দিয়ে শেখান।');
  });
 }
 async function publication(entry:TrainingEntry,operation:'publishExisting'|'retire'){
  await run(operation,async()=>{markBackfill(entry.id);await trainingApi('POST',{company:'alislah',operation,requestId:crypto.randomUUID(),data:{entryId:entry.id}});await load(state?.page??0);setNotice(operation==='retire'?'এই শেখাটি গ্রাহকের উত্তরের জন্য বন্ধ হয়েছে। আপনার মূল আলাপ সংরক্ষিত আছে।':'গ্রাহকের শেখার অবস্থা হালনাগাদ হয়েছে। নিচে দেখুন।');});
 }
 function openSharedLesson(entry:TrainingEntry){
  if(!entry.output)return;
  try{const lesson=trainingCommonLesson({title:trainingTopics[entry.topic],customerTeaching:entry.output.customerTeaching,lesson:entry.output.lesson});setSharedLesson({entryId:entry.id,...lesson});setSharedReviewed(false);setError('');}
  catch{setError('সবার জন্য প্রযোজ্য কথার নিয়ম পাওয়া যায়নি। কোম্পানির তথ্য বা ব্যক্তিগত আলাপ কপি করা হয়নি।');}
 }
 async function shareLesson(){if(!sharedLesson||!sharedReviewed)return;await run('sharedDraft',async()=>{
  const data=sharedLessonDraft(sharedLesson),binding=sharedLesson.entryId+JSON.stringify(data),requestId=sharedRequests.current.get(binding)||crypto.randomUUID();sharedRequests.current.set(binding,requestId);
  const r=await fetch('/api/admin/ai/business-knowledge',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'common',operation:'save',requestId,data})}),v=await r.json();
  if(!r.ok)throw Error(['COMMON_KNOWLEDGE_FACT_OR_CONTACT','PRIVATE_KNOWLEDGE_INPUT','SENSITIVE_LEARNING_INPUT'].includes(v.error)?'সাধারণ শিক্ষা থেকে কোম্পানির মূল্য, পরিচয়, যোগাযোগ বা ব্যক্তিগত তথ্য বাদ দিন।':errors[v.error]||'সাধারণ শিক্ষার খসড়াটি সংরক্ষণ নিশ্চিত হয়নি। আবার চেষ্টা করলে একই অনুরোধ যাচাই হবে।');
  if(v.scope!=='common'||!v.entry?.id)throw Error('সাধারণ শিক্ষার পরিসর যাচাই হয়নি।');
  setNotice('সবার ব্যবসাশিক্ষার খসড়া সংরক্ষিত। Learning Studio → সবার ব্যবসাশিক্ষা থেকে পর্যালোচনা করে প্রকাশ করুন। ব্যক্তিগত আলাপ ও প্রশ্ন-উত্তরের নমুনা কপি হয়নি।');setSharedReviewed(false);
 });}
 return <div className={s.coach}>
  <section className={`${s.panel} ${s.coachOverview}`}>
   <div className={s.sectionTitle}><div><span className={s.eyebrow}>LEARN THROUGH CONVERSATION</span><h2><Brain size={23}/>আপনার ব্যবসার জ্ঞান তৈরি করুন</h2><p>প্রশ্ন লিখুন, আপনার অভিজ্ঞতা যোগ করুন এবং ব্যবহারযোগ্য উত্তর তৈরি করে সরাসরি শেখান।</p></div><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>run('refresh',()=>load(state?.page??0).then(()=>undefined))}><RefreshCw size={15}/>Refresh</button></div>
   <div className={s.coachStats}><span>মোট আলাপ<strong>{(state?.total??0).toLocaleString('bn-BD')}</strong></span><span>গ্রাহকের জন্য চালু শেখা<strong>{(state?.published??0).toLocaleString('bn-BD')}</strong></span><span>এই পাতায় তথ্য না মেলা চেষ্টা<strong>{waitingEntries.length.toLocaleString('bn-BD')}</strong></span></div>
   <div className={s.coachToolbar}><label className={s.inputLabel}>প্রশ্নের বিষয়<select value={topic} disabled={(Boolean(busy)||Boolean(editDraft))||listening} onChange={e=>{setTopic(e.target.value as TrainingTopic);setError('');if(answer.trim())setNotice('বিষয় বদলেছে; আপনার লেখা রাখা হয়েছে। নতুন প্রশ্নের সঙ্গে মিলিয়ে তারপর পাঠান।');window.speechSynthesis?.cancel();}}>{Object.entries(trainingTopics).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
    <div className={s.coachActions}><button className={current?s.outline:s.primary} disabled={(Boolean(busy)||Boolean(editDraft))||listening} onClick={takeCustomerQuestion}>{busy==='customerQuestion'?<LoaderCircle size={16}/>:<MessageIcon/>}গ্রাহকের প্রশ্ন নিন</button><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))||listening} onClick={()=>interview('research')}>{busy==='research'?<LoaderCircle size={16}/>:<Globe size={16}/>}সরকারি উৎস পড়ে প্রশ্ন করুন</button></div>
   </div>
   <div className={s.learningPolicy}><CheckCircle2 size={16}/><span>উত্তর থেকে গ্রাহকের শেখা সরাসরি চালু হবে। আলাদা অনুমোদন লাগবে না।</span></div>
   <details className={s.trainingHelp}><summary>শেখানো, গোপনীয়তা ও সরকারি উৎস সম্পর্কে</summary><p>মূল ব্যক্তিগত আলাপ প্রশিক্ষণের ইতিহাসে থাকবে; গ্রাহকের এজেন্ট তৈরি করা শেখা ব্যবহার করবে। ইতিহাস থেকে যেকোনো শেখা বন্ধ করতে পারবেন। সরকারি উৎসের অনুরোধে পাওয়া প্রাসঙ্গিক লিংক ও সময় দেখানো হয়; ব্যবসার তথ্য আপনার নিজের শেখানো উত্তর থেকে নেওয়া হয়।</p></details>
  </section>
  {error&&<div className={s.error} role="alert">{error}</div>}{notice&&<div className={s.notice} role="status"><CheckCircle2 size={17}/>{notice}</div>}
  {busy&&busy!=='auto'&&<p className={s.notice}><LoaderCircle size={17}/>{busy==='draftQuestion'?'নতুন প্রশ্নের খসড়া তৈরি হচ্ছে…':busy==='draftAnswer'?'আপনার তথ্য ও আইডিয়া মিলিয়ে উত্তরের খসড়া তৈরি হচ্ছে…':busy==='editHistory'?'সংশোধিত উত্তর যাচাই করে গ্রাহকের জন্য চালু করা হচ্ছে…':busy==='deleteHistory'?'আলাপটি ডিলিট করা হচ্ছে…':busy==='restoreHistory'?'আলাপটি ইতিহাসে ফেরানো হচ্ছে…':busy==='activateCustomer'?'গ্রাহকের প্রশ্নটি আপনার উত্তরের জন্য খোলা হচ্ছে…':busy==='research'?'প্রাসঙ্গিক সরকারি উৎস ও নতুন প্রশ্ন প্রস্তুত হচ্ছে…':busy==='publishExisting'?'আগের উত্তর থেকে গ্রাহকের শেখা সরাসরি চালু হচ্ছে…':busy==='retire'?'গ্রাহকের জন্য শেখাটি বন্ধ হচ্ছে…':'আপনার আলাপ থেকে উত্তর ও পরের প্রশ্ন প্রস্তুত হচ্ছে…'}</p>}
  <TrainingComposer question={question} answer={answer} busy={busy} disabled={Boolean(busy)||Boolean(editDraft)||!state} listening={listening} onQuestion={setQuestion} onAnswer={setAnswer} onDraft={draft} onTeach={()=>void teach()} onDictate={dictate} answerRef={answerInput}/>
  <section className={s.panel} aria-label="আপনার তথ্য প্রয়োজন এমন গ্রাহক-প্রশ্ন"><div className={s.sectionTitle}><div><h2><Clock3 size={20}/>আপনার তথ্য প্রয়োজন</h2><p>সব বিষয় মিলিয়ে বর্তমানে {customerQueue?.needsOwnerTotal.toLocaleString('bn-BD')??'—'}টি গ্রাহক-প্রশ্ন আপনার তথ্যের অপেক্ষায়। তালিকার প্রশ্ন খুলে উত্তর দিলে সেটিই শেখার সঙ্গে যুক্ত হবে।</p></div></div>
   {!customerQueue?<p className={s.note}>গ্রাহক-প্রশ্নের বর্তমান তালিকা এখনো পাওয়া যায়নি।</p>:ownerQuestions.length===0?<p className={s.historyEmpty}>এখন আপনার তথ্যের অপেক্ষায় কোনো গ্রাহক-প্রশ্ন নেই।</p>:ownerQuestions.map(item=><details className={`${s.trainingEntry} ${s.historyEntry}`} data-waiting="true" key={item.id}><summary className={s.historyEntrySummary}><span className={s.historySummaryMain}><span className={s.historySummaryMeta}><strong>{trainingTopics[item.topic]}</strong><span>গ্রাহকের মেসেজ থেকে</span></span><span className={s.historyQuestion}>{item.question}</span></span><span className={s.historyState} data-state="waiting">আপনার তথ্য প্রয়োজন</span><ChevronDown size={17} className={s.historyChevron}/></summary><div className={s.historyEntryBody}><CustomerSource source={item}/><p>{item.question}</p><button className={s.primary} disabled={(Boolean(busy)||Boolean(editDraft))||listening||Boolean(answer.trim())||guidanceUnsaved} onClick={()=>activateCustomerQuestion(item)}><Send size={15}/>এই প্রশ্নের উত্তর দিন</button></div></details>)}
  </section>
  <section className={s.panel} id="training-history"><div className={s.sectionTitle}><div><h2>শেখার ইতিহাস</h2><p>একটি আলাপ খুলে উত্তর, তথ্যের ভিত্তি ও গ্রাহকের শেখার অবস্থা দেখুন।</p></div><ShieldCheck size={21}/></div><div className={s.historyToolbar}><div className={s.historyFilters} aria-label="এই পাতার আলাপ বাছাই"><button className={s.outline} aria-pressed={historyFilter==='all'} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>historyTab('all')}>চলতি ইতিহাস · {(state?.total??0).toLocaleString('bn-BD')}</button><button className={s.outline} aria-pressed={historyFilter==='waiting'} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>historyTab('waiting')}><Clock3 size={14}/>তথ্য না মেলা চেষ্টা · {waitingEntries.length.toLocaleString('bn-BD')}</button><button className={s.outline} aria-pressed={historyFilter==='deleted'} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>historyTab('deleted')}><Trash2 size={14}/>ডিলিট করা · {(state?.deletedTotal??0).toLocaleString('bn-BD')}</button></div><small>চলতি ও ডিলিট করা আলাপ আলাদা তালিকায় দেখুন।</small></div>
  {editDraft&&<section ref={editPanel} tabIndex={-1} className={s.confirm} role="dialog" aria-label="শেখার ইতিহাস এডিট করুন"><h3>শেখার ইতিহাস এডিট করুন</h3><p>সংশোধনটি নতুন সংস্করণ হিসেবে সংরক্ষিত হবে। যাচাই করে গ্রাহকের জন্য চালু হলে আগের উত্তর ও তার ওপর নির্ভরশীল AI শেখা বন্ধ হবে।</p><label className={s.inputLabel}>গ্রাহকের প্রশ্ন<textarea rows={3} maxLength={700} disabled={busy!==''} value={editDraft.question} onChange={e=>setEditDraft({...editDraft,question:e.target.value,requestId:crypto.randomUUID()})}/></label><label className={s.inputLabel}>গ্রাহককে দেওয়ার সংশোধিত উত্তর<textarea rows={6} maxLength={2000} disabled={busy!==''} value={editDraft.answer} onChange={e=>setEditDraft({...editDraft,answer:e.target.value,requestId:crypto.randomUUID()})}/></label><div className={s.coachActions}><button className={s.primary} disabled={busy!==''||!editDraft.question.trim()||!editDraft.answer.trim()} onClick={saveEdit}>{busy==='editHistory'?<LoaderCircle size={15}/>:<CheckCircle2 size={15}/>}সংরক্ষণ করে গ্রাহকের জন্য চালু করুন</button><button className={s.outline} disabled={busy!==''} onClick={()=>setEditDraft(null)}>বাতিল</button></div></section>}
  {deleteEntry&&<section ref={deletePanel} tabIndex={-1} className={s.confirm} role="dialog" aria-label="শেখার ইতিহাস ডিলিট নিশ্চিত করুন"><strong>এই আলাপটি ডিলিট করবেন?</strong><p>{deleteEntry.question||deleteEntry.output?.question||'নির্বাচিত আলাপ'}</p><p>মূল ইতিহাস থেকে সরবে। এই আলাপের চালু শেখা ও তার ওপর নির্ভরশীল AI শেখা বন্ধ হবে। ডিলিট করা তালিকা থেকে ইতিহাসে ফেরাতে পারবেন।</p><div className={s.coachActions}><button className={s.primary} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>changeHistory(deleteEntry,'deleteHistory')}><Trash2 size={15}/>হ্যাঁ, ডিলিট করুন</button><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>setDeleteEntry(null)}>বাতিল</button></div></section>}
  {!visibleEntries.length?<p className={s.historyEmpty}>{historyFilter==='deleted'?'ডিলিট করা কোনো আলাপ নেই।':historyFilter==='waiting'?'এই পাতায় তথ্য না মেলা কোনো চেষ্টা নেই।':'আলাপ শুরু হলে এখানে ইতিহাস দেখা যাবে।'}</p>:visibleEntries.map(entry=><details className={`${s.trainingEntry} ${s.historyEntry}`} data-waiting={ownerInformationNeeded(entry)} key={entry.id}><HistorySummary entry={entry}/><div className={s.historyEntryBody}>{entry.question_origin==='customer_message'&&entry.customer_source&&<CustomerSource source={entry.customer_source}/>} {entry.owner_answer&&<div className={s.ownerAnswer}><small>এজেন্টের প্রশ্ন</small><p>{entry.question}</p><strong>আপনার উত্তর</strong><p>{entry.owner_answer}</p></div>}{entry.answer_source==='ai_assisted'&&<div className={`${s.ownerAnswer} ${s.aiHistory}`}><small>এজেন্টের প্রশ্ন</small><p>{entry.question}</p><strong><Sparkles size={14}/>AI-এর তৈরি আগের উত্তর</strong><small>{autoEntryLabel(entry)}</small><p>{entry.generated_answer||'সম্পূর্ণ উত্তর তৈরি হয়নি।'}</p><GroundingSources entry={entry}/></div>}{entry.state==='failed'&&entry.error_code==='TRAINING_AUTO_NEEDS_OWNER'&&<div className={s.confirm}><strong>এই চেষ্টায় প্রয়োজনীয় তথ্য মেলেনি</strong><p>{entry.question}</p><small>এই চেষ্টার উত্তর গ্রাহকের শেখায় যোগ হয়নি। পরে দেওয়া কোনো উত্তর থাকলে তার শেখার অবস্থা আলাদা কার্ডে দেখুন।</small></div>}{entry.output&&<><p>{coachReply(entry)}</p>{entry.output.learned.length>0&&<><h4>যা বুঝেছে</h4><ul>{entry.output.learned.map((x,i)=><li key={i}>{x}</li>)}</ul></>}{entry.output.factsToReview.length>0&&<div className={s.confirm}><strong>তথ্যের সতর্কতা</strong><ul>{entry.output.factsToReview.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}{entry.kind==='answer'&&<div className={s.lessonPreview}><strong>{publicationLabel(entry)}</strong>{entry.published_at&&<p className={s.note}>চালু হয়েছে {new Date(entry.published_at).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</p>}{entry.output.customerTeaching&&<><h4>গ্রাহকের প্রশ্ন</h4><p>{entry.output.customerTeaching.question}</p><h4>গ্রাহককে দেওয়ার উত্তর</h4><p>{entry.output.customerTeaching.answer}</p><h4>কথা বলার নিয়ম</h4><p>{entry.output.customerTeaching.communicationRule}</p></>}{entry.publication_state==='blocked'&&<p>{publicationReason(entry.publication_error)}</p>}{entry.publication_state==='unpublished'&&<p>{entry.answer_source==='ai_assisted'?'এই AI উত্তর গ্রাহকের জন্য চালু হয়নি। নতুন চক্র নিজে থেকে শুরু হবে না।':'এই উত্তর থেকে শেখা স্বয়ংক্রিয়ভাবে চালু করার অপেক্ষায় আছে।'}</p>}{entry.publication_state==='withdrawn'&&<p>এই শেখা গ্রাহকের নতুন উত্তরে ব্যবহার হবে না। আপনার মূল আলাপ ইতিহাসে আছে।</p>}<div className={s.coachActions}>{!entry.deleted_at&&entry.publication_state==='published'&&<button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>publication(entry,'retire')}>গ্রাহকের জন্য বন্ধ করুন</button>}{!entry.deleted_at&&!entry.revision_of&&entry.answer_source!=='ai_assisted'&&(entry.publication_state==='blocked'||(entry.publication_state==='unpublished'&&attemptedEntries.has(entry.id)))&&<button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>publication(entry,'publishExisting')}><RefreshCw size={15}/>আবার চালু করার চেষ্টা করুন</button>}{!entry.deleted_at&&entry.answer_source!=='ai_assisted'&&(entry.output.customerTeaching?.communicationRule?.trim()||entry.output.lesson?.rule?.trim())&&<button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>openSharedLesson(entry)}><BookOpen size={15}/>সবার ব্যবসাশিক্ষার খসড়া দেখুন</button>}</div></div>}</>}<div className={s.coachActions}>{entry.deleted_at?<><small>ডিলিট হয়েছে {new Date(entry.deleted_at).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</small><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))||Boolean(answer.trim())||guidanceUnsaved} onClick={()=>changeHistory(entry,'restoreHistory')}><Undo2 size={15}/>ইতিহাসে ফেরান</button></>:<><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))||Boolean(answer.trim())||guidanceUnsaved||listening||Boolean(entry.replaced_by)} onClick={()=>beginEdit(entry)}><Pencil size={15}/>এডিট</button><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))||Boolean(answer.trim())||guidanceUnsaved||listening} onClick={()=>setDeleteEntry(entry)}><Trash2 size={15}/>আলাপ ডিলিট করুন</button></>}</div></div></details>)}
  {state&&(state.historyTotal??state.total)>12&&<div className={s.pagination}><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))||state.page===0} onClick={()=>run('page',()=>load(state.page-1).then(()=>undefined))}>আগের পৃষ্ঠা</button><span>পৃষ্ঠা {(state.page+1).toLocaleString('bn-BD')}</span><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))||(state.page+1)*12>=(state.historyTotal??state.total)} onClick={()=>run('page',()=>load(state.page+1).then(()=>undefined))}>পরের পৃষ্ঠা</button></div>}
  </section>
  {sharedLesson&&<section className={`${s.panel} ${s.reviewPanel}`}><h2>সবার ব্যবসাশিক্ষার খসড়া</h2><p>এখানে শুধু সাধারণ কথা বলার নিয়ম নেওয়া হয়েছে। ব্যক্তিগত আলাপ, গ্রাহকের প্রশ্ন-উত্তর, কোম্পানির মূল্য ও অফার কপি হয়নি। সব কোম্পানির জন্য প্রযোজ্য কি না দেখে সংশোধন করুন।</p><label className={s.inputLabel}>শেখার নাম<input maxLength={160} value={sharedLesson.title} onChange={e=>{setSharedLesson({...sharedLesson,title:e.target.value});setSharedReviewed(false);}}/></label><label className={s.inputLabel}>সাধারণ কথা বলার নিয়ম<textarea rows={4} maxLength={1000} value={sharedLesson.rule} onChange={e=>{setSharedLesson({...sharedLesson,rule:e.target.value});setSharedReviewed(false);}}/></label><label className={s.reviewCheck}><input type="checkbox" checked={sharedReviewed} onChange={e=>setSharedReviewed(e.target.checked)}/>পর্যালোচনা করেছি: এতে কোম্পানির মূল্য, অফার বা ব্যক্তিগত তথ্য নেই। এটি শুধু সাধারণ ব্যবসাশিক্ষা; কাজের অনুমতি বদলায় না।</label><div className={s.coachActions}><button className={s.primary} disabled={(Boolean(busy)||Boolean(editDraft))||!sharedReviewed} onClick={shareLesson}>সবার ব্যবসাশিক্ষার খসড়া তৈরি করুন</button><button className={s.outline} disabled={(Boolean(busy)||Boolean(editDraft))} onClick={()=>{setSharedLesson(null);setSharedReviewed(false);}}>বন্ধ করুন</button></div><p className={s.note}>এই খসড়া নিজে থেকে প্রকাশ হবে না। <Link href="/admin/ai/control?company=alislah">Learning Studio</Link> → সবার ব্যবসাশিক্ষা থেকে পর্যালোচনা করে প্রকাশ করুন। AL ISLAH-এর বর্তমান গ্রাহক-শেখার অবস্থা আলাদাভাবে আগের মতো কাজ করবে।</p></section>}

 </div>;
}
function MessageIcon(){return <Brain size={16}/>;}
function ownerInformationNeeded(entry:TrainingEntry){return entry.state==='failed'&&entry.error_code==='TRAINING_AUTO_NEEDS_OWNER';}
function HistorySummary({entry}:{entry:TrainingEntry}){
 const waiting=ownerInformationNeeded(entry),status=entry.replaced_by?'সংশোধিত সংস্করণ আছে':waiting?'সেই চেষ্টায় তথ্য মেলেনি':entry.kind==='answer'&&entry.state==='complete'?publicationLabel(entry):entry.state==='complete'?'আলাপ সংরক্ষিত':entry.state==='failed'?'অসম্পূর্ণ':'ফল অপেক্ষমাণ';
 const source=entry.revision_of?'আপনার সংশোধন':entry.answer_source==='ai_assisted'?'AI খসড়া':entry.kind==='answer'?'আপনার উত্তর':entry.question_origin==='customer_message'?'গ্রাহকের মেসেজ':entry.kind==='research'?'সরকারি উৎস':'এজেন্টের প্রশ্ন';
 return <summary className={s.historyEntrySummary}><span className={s.historySummaryMain}><span className={s.historySummaryMeta}><strong>{trainingTopics[entry.topic]}</strong><span>{source}</span><time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</time></span><span className={s.historyQuestion}>{entry.question||entry.output?.question||'আলাপের বিস্তারিত দেখুন'}</span></span><span className={s.historyState} data-state={waiting?'waiting':entry.publication_state==='published'?'published':entry.state}>{waiting?<Clock3 size={13}/>:entry.publication_state==='published'?<CheckCircle2 size={13}/>:null}{status}</span><ChevronDown size={17} className={s.historyChevron}/></summary>;
}
function publicationLabel(entry:TrainingEntry){return entry.publication_state==='published'?'গ্রাহকের জন্য চালু':entry.publication_state==='withdrawn'?'গ্রাহকের জন্য বন্ধ':entry.publication_state==='blocked'?'গ্রাহকের জন্য চালু হয়নি':'সরাসরি শেখানো অপেক্ষমাণ';}
function publicationReason(code:string|null){
 if(code==='TRAINING_PUBLICATION_LIMIT'||code==='TRAINING_CONTEXT_TOO_LARGE')return 'বর্তমান শেখার জায়গায় নতুন উত্তর যোগ করা যায়নি। অপ্রয়োজনীয় পুরোনো শেখা বন্ধ করে আবার চেষ্টা করুন।';
 if(code==='NO_CUSTOMER_TEACHING')return 'এই উত্তর থেকে গ্রাহককে বলার মতো স্পষ্ট কথা পাওয়া যায়নি। নতুন উত্তরে গ্রাহককে কীভাবে বলবেন সেটি লিখুন।';
 if(code&&/RATE_LIMIT|BUSY/.test(code))return 'সেবা এখন ব্যস্ত। আপনার উত্তর সেভ আছে; পরে আবার চালু করার চেষ্টা করুন।';
 if(code&&/PRIVACY|PRIVATE_DATA|PERSONAL|SECRET|SENSITIVE/.test(code))return 'এই উত্তর থেকে ব্যক্তিগত তথ্য বাদ দিয়ে উপযুক্ত শেখা তৈরি করা যায়নি। নতুন উত্তরে শুধু গ্রাহককে বলার বিষয়টি দিন।';
 if(code==='CUSTOMER_TEACHING_UNSUPPORTED_NUMBER')return 'তৈরি উত্তরে এমন অঙ্ক এসেছে যা আপনার মূল উত্তর বা অনুমোদিত তথ্যে পাওয়া যায়নি। আবার চেষ্টা করুন।';
 if(code==='TRAINING_PUBLICATION_SUPERSEDED')return 'একই প্রশ্নের নতুন উত্তর কার্যকর আছে; এই পুরোনো উত্তরটি আর ব্যবহার হবে না।';
 if(code&&/INVALID|INCOMPLETE|RESPONSE/.test(code))return 'গ্রাহকের জন্য সম্পূর্ণ প্রশ্ন-উত্তর তৈরি হয়নি। আবার চেষ্টা করতে পারেন।';
 return 'আপনার উত্তর সেভ আছে, তবে গ্রাহকের জন্য শেখাটি চালু হয়নি। আবার চেষ্টা করতে পারেন।';
}

function coachReply(entry:TrainingEntry){
 if(!entry.output)return '';
 // Older interviews described the former manual approval workflow. Keep their
 // stored transcript intact, but display the learned content under today's policy.
 if(entry.output.lesson)return entry.output.learned.length?entry.output.learned.join(' '):'আপনার উত্তর প্রশিক্ষণের ইতিহাসে সংরক্ষিত আছে। গ্রাহকের জন্য শেখার বর্তমান অবস্থা নিচে দেখুন।';
 return entry.output.reply;
}

function GroundingSources({entry}:{entry:TrainingEntry}){
 if(!entry.grounding_sources?.length)return null;
 return <details className={s.autoSources}><summary>আপনার আগে শেখানো {entry.grounding_sources.length.toLocaleString('bn-BD')}টি উত্তরের ভিত্তিতে</summary>{entry.grounding_sources.map(source=><div key={source.id}><strong>{source.question}</strong><p>{source.answer}</p>{source.communicationRule&&<small>{source.communicationRule}</small>}</div>)}</details>;
}

function CustomerSource({source}:{source:TrainingCustomerSource}){
 const channelNames={whatsapp:'WhatsApp',messenger:'Messenger',website:'ওয়েবসাইট'};
 return <div className={s.quotaCard}><div><span>গ্রাহকের মেসেজ থেকে তৈরি প্রশ্ন</span><strong>{source.occurrences.toLocaleString('bn-BD')}টি মেসেজ</strong></div><small>{source.channels.map(channel=>channelNames[channel]).join(' · ')} · সর্বশেষ {new Date(source.lastSeenAt).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</small><small>পরিচয় বাদ দিয়ে একই ধরনের মেসেজের প্রশ্ন এক করা হয়েছে।</small></div>;
}

function autoEntryLabel(entry:TrainingEntry){return entry.auto_stage==='complete'?'আলাপ সম্পন্ন':entry.auto_stage==='cancelled'?'পাঠানো বন্ধ':entry.auto_stage==='failed'?'অসম্পূর্ণ':entry.auto_stage==='ready'?'তৈরি আছে, পাঠানো হয়নি':entry.auto_stage==='submitting'?'পাঠানোর ফল অপেক্ষমাণ':'উত্তর তৈরি হচ্ছে';}
