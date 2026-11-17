'use client';
import {useRef,useState} from 'react';
import {Sparkles,Loader2} from 'lucide-react';
import {aiRequest} from './client';
type Result={ok:boolean;code?:string;status?:string};
const errors:Record<string,string>={TEMPLATE_REQUIRED:'২৪ ঘণ্টার reply window শেষ। অনুমোদিত template প্রয়োজন।',NO_CONVERSATION:'এই নম্বরের যাচাইকৃত conversation পাওয়া যায়নি।',INVALID_PHONE:'WhatsApp নম্বরটি সঠিক নয়।',RATE_LIMITED:'কিছুক্ষণ পরে চেষ্টা করুন।',INVALID_MEDIA:'সঠিক JPG, PNG বা PDF দিন (সর্বোচ্চ ৫ MB)।',MEDIA_UPLOAD_FAILED:'ফাইল upload হয়নি।',META_API_ERROR:'Meta মেসেজটি গ্রহণ করেনি।',SEND_OUTCOME_UNKNOWN:'পাঠানোর ফল নিশ্চিত নয়। Live Chat-এ যাচাই করুন; আবার পাঠাবেন না।',IDEMPOTENCY_CONFLICT:'আগের অনুরোধের ফল Live Chat-এ যাচাই করুন।'};
export function WhatsAppAgentSend({to,conversationId,defaultOpen=false}:{to:string;conversationId:string;defaultOpen?:boolean}){
 const [open,setOpen]=useState(defaultOpen),[command,setCommand]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[result,setResult]=useState('');
 const action=useRef<{key:string;id:string;attachment?:{type:string;media_id:string;filename?:string}}|null>(null);
 async function send(){
  if(busy||!command.trim())return;
  setBusy(true);setResult('');
  try{
   if(file&&(!['image/png','image/jpeg','application/pdf'].includes(file.type)||file.size>5_000_000))throw new Error(errors.INVALID_MEDIA);
   const key=JSON.stringify([to,conversationId,command,file?.name,file?.size,file?.lastModified]);
   if(action.current?.key!==key)action.current={key,id:crypto.randomUUID()};
   if(file&&!action.current.attachment){
    const response=await fetch('/api/whatsapp-official/media',{method:'POST',headers:{'Content-Type':file.type},body:file});
    const data=await response.json();if(!response.ok||!data.ok)throw new Error(errors[data.code]||'ফাইল upload হয়নি।');
    action.current.attachment={type:file.type==='application/pdf'?'document':'image',media_id:data.media_id,...(file.type==='application/pdf'?{filename:file.name}:{})};
   }
   const response=await aiRequest<Result>('whatsapp-agent','POST',{command,to,conversation_id:conversationId,request_id:action.current.id,attachment:action.current.attachment});
   setResult(response.ok?(response.status==='read'?'মেসেজটি পড়া হয়েছে।':response.status==='delivered'?'মেসেজটি পৌঁছেছে।':'Meta মেসেজটি গ্রহণ করেছে। Delivery status চ্যাটে দেখুন।'):errors[response.code||'']||'মেসেজ পাঠানো হয়নি। Live Chat-এ ফল যাচাই করুন।');
  }catch(e){setResult(e instanceof Error?e.message:'অনুরোধ সম্পন্ন হয়নি।');}finally{setBusy(false);}
 }
 return <div className="border-t border-line-slate-200 bg-surface-slate-100 px-3 py-2">
  <button type="button" className="flex items-center gap-2 text-xs font-semibold text-emerald-800" onClick={()=>setOpen(!open)}><Sparkles size={14}/>AI দিয়ে মেসেজ পাঠান</button>
  {open&&<div className="mt-2 space-y-2">
   <p className="text-xs text-ink-slate-600">প্রাপক: {to}</p>
   <textarea aria-label="AI-কে মেসেজ পাঠানোর নির্দেশ" value={command} onChange={e=>setCommand(e.target.value)} disabled={busy} maxLength={4000} placeholder="যেমন: কাল সকাল ১০টায় অফিসে আসতে বলো" className="w-full rounded-lg bg-surface-white p-2 text-sm" rows={2}/>
   <div className="flex flex-wrap items-center gap-2"><input aria-label="ছবি অথবা PDF সংযুক্ত করুন" type="file" accept="image/png,image/jpeg,application/pdf" disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)} className="max-w-full text-xs"/><button type="button" disabled={busy||!command.trim()} onClick={()=>void send()} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy?<Loader2 size={16} className="animate-spin"/>:'AI তৈরি করে পাঠাবে'}</button></div>
   {result&&<p role="status" className="text-xs text-ink-slate-700">{result}</p>}
  </div>}
 </div>;
}
