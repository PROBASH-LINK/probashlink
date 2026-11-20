'use client';
import {useEffect,useRef,useState} from 'react';

const purposes={inquiry_ack:'অনুসন্ধান প্রাপ্তির স্বীকৃতি',requested_followup:'অনুরোধ করা ফোনালাপ',document_request:'নথির অনুরোধ',
 application_status:'আবেদনের অবস্থা',appointment_reminder:'সাক্ষাতের রিমাইন্ডার',processing_update:'প্রক্রিয়ার অগ্রগতি'};
type Purpose=keyof typeof purposes;
type Consent={available:boolean;consent_text:string;withdrawal_text:string;choices:string[]};

export default function WhatsAppTemplateReply({id,endpoint}:{id:string;endpoint:string}){
 const [purpose,setPurpose]=useState<Purpose>('inquiry_ack'),[language,setLanguage]=useState('bn');
 const [open,setOpen]=useState(false),[revision,refresh]=useState(0),[consent,setConsent]=useState<Consent|null>(null);
 const [values,setValues]=useState<string[]>([]),[status,setStatus]=useState(''),[sending,setSending]=useState(false);
 const request=useRef(''),busy=useRef(false);
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  void fetch(endpoint+'/wa-template',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
    body:JSON.stringify({id,action:'inspect',purpose,language})}).then(async res=>{
    if(!res.ok)throw Error();const result=await res.json();if(!Array.isArray(result.choices)||typeof result.available!=='boolean')throw Error();
    if(!controller.signal.aborted)setConsent(result);
  }).catch(()=>{if(!controller.signal.aborted){setConsent(null);setStatus('টেমপ্লেট ব্যবস্থাটি এখন পাওয়া যাচ্ছে না।');}});
  return ()=>controller.abort();
 },[id,endpoint,purpose,language,revision,open]);
 const fieldNames=purpose==='inquiry_ack'?[]:purpose==='document_request'?['নথি']:purpose==='application_status'?['নতুন অবস্থা']:
   purpose==='processing_update'?['সম্পন্ন ধাপ','পরবর্তী ধাপ']:purpose==='requested_followup'?['সময় (বাংলাদেশ)']:['সময় (বাংলাদেশ)','সাক্ষাতের স্থান'];
 function change(index:number,value:string){setValues(old=>{const next=old.slice();next[index]=value;return next;});request.current='';setStatus('');}
 function reset(){setValues([]);setConsent(null);setStatus('');request.current='';}
 async function send(){
  if(!consent?.available||busy.current)return;
  busy.current=true;setSending(true);
  try{
   const data=values.slice();
   if(purpose==='appointment_reminder'||purpose==='requested_followup'){
     const date=new Date(data[0]+':00+06:00');if(!Number.isFinite(date.getTime()))throw Error();
     data[0]=date.toISOString().replace('.000Z','Z');
   }
   request.current ||= crypto.randomUUID();
   const res=await fetch(endpoint+'/wa-template',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({action:'send',id,language,purpose,requestId:request.current,values:data})});
   const result=await res.json();
   if(res.ok&&result.state==='accepted'){
     setStatus(result.quality_hold?'Meta বার্তাটি মান পর্যালোচনায় রেখেছে।':'Meta বার্তাটি গ্রহণ করেছে। ডেলিভারি আপডেট কথোপকথনে দেখুন।');
   }else if(result.error==='EXACT_APPROVED_TEMPLATE_REQUIRED')setStatus('এই ভাষায় টেমপ্লেটটির প্রয়োজনীয় Meta অনুমোদন পাওয়া যায়নি।');
   else if(result.state==='review')setStatus('আগের পাঠানোর ফল পর্যালোচনা করুন।');
   else if(result.error==='INVALID_TEMPLATE_VALUES')setStatus('টেমপ্লেটের তথ্য ও নির্ধারিত সময় যাচাই করুন।');
   else setStatus('বর্তমান অনুমতি বা পাঠানোর অবস্থা টেমপ্লেটটির জন্য যথেষ্ট নয়।');
   setConsent(null);refresh(v=>v+1);
  }catch{setStatus('পাঠানোর ফল নিশ্চিত হয়নি। কথোপকথনের অবস্থা দেখুন।');}
  finally{busy.current=false;setSending(false);}
 }
 return <section><button type="button" onClick={()=>setOpen(!open)} aria-expanded={open}>WhatsApp টেমপ্লেট</button>
 {open&&<div><label>বার্তার উদ্দেশ্য <select disabled={sending} value={purpose} onChange={e=>{reset();setPurpose(e.target.value as Purpose);}}>
 {Object.entries(purposes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>ভাষা <select disabled={sending} value={language} onChange={e=>{reset();setLanguage(e.target.value);}}><option value="bn">বাংলা</option><option value="en_US">English</option></select></label>
 {consent&&<><p>{consent.available?'এই উদ্দেশ্যে একবার পাঠানোর সম্মতি পাওয়া গেছে।':'কথোপকথন গ্রহণের পরে গ্রাহক নিজের WhatsApp থেকে নিচের সম্মতিটি পাঠাতে পারেন। এটি সাত দিন পর্যন্ত একবারের জন্য প্রযোজ্য।'}</p>
 <p>{consent.consent_text}</p><p>সম্মতি ফেরানোর বার্তা</p><p>{consent.withdrawal_text}</p>
 {fieldNames.map((field,i)=><label key={field}>{field}{consent.choices.length>0?<select value={values[i]??''} disabled={sending} onChange={e=>change(i,e.target.value)}><option value="">নির্বাচন করুন</option>{consent.choices.map(c=><option key={c}>{c}</option>)}</select>:
 <input type={i===0?'datetime-local':'text'} value={values[i]??''} maxLength={80} disabled={sending} onChange={e=>change(i,e.target.value)}/>}</label>)}
 <button type="button" disabled={sending} onClick={()=>{setConsent(null);refresh(v=>v+1);}}>সম্মতির অবস্থা দেখুন</button>
 <button type="button" disabled={!consent.available||sending||!fieldNames.every((_,i)=>values[i]?.trim())} onClick={()=>void send()}>টেমপ্লেট পাঠান</button></>}
 {status&&<p role="status">{status}</p>}</div>}</section>;
}
