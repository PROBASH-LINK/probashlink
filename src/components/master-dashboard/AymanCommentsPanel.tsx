'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {MessageCircle,RefreshCw,ShieldCheck} from 'lucide-react';
import {aymanCommentsState,type AymanCommentsState} from '@/lib/master-ai/ayman-comments-contract';
import s from './master-ai.module.css';
const labels:Record<string,string>={queued:'অপেক্ষমাণ',processing:'উত্তর তৈরি হচ্ছে',sending:'পাঠানোর ফলের অপেক্ষায়',sent:'পাঠানো হয়েছে',review:'পর্যালোচনা প্রয়োজন',paused:'স্থগিত'};
async function request(body?:{enabled:boolean;expected:boolean}):Promise<AymanCommentsState>{
 const response=await fetch('/api/admin/ai/ayman/comments',{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok)throw Error(data.error==='RECORD_CHANGED'?'অবস্থা পরিবর্তিত হয়েছে। রিফ্রেশ করে আবার চেষ্টা করুন।':data.error==='COMMENT_SETUP_REQUIRED'?'প্রথমে AYMAN-এর AI, অনুমোদিত প্রকাশযোগ্য তথ্য ও Facebook Page সংযোগ প্রস্তুত করুন।':data.error==='PREVIEW_READ_ONLY'?'এটি প্রিভিউ। পরিবর্তন সংরক্ষণ বন্ধ আছে।':'কমেন্ট রিপ্লাইয়ের অবস্থা নিশ্চিত করা যায়নি। রিফ্রেশ করে আবার চেষ্টা করুন।');
 return aymanCommentsState(data);
}
export default function AymanCommentsPanel(){
 const query=useQuery({queryKey:['master-ai','ayman','comments'],queryFn:()=>request(),retry:false});
 const [review,setReview]=useState<{enabled:boolean;expected:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function save(){if(!review||busy)return;setBusy(true);setError('');try{const result=await request(review);setReview(null);setNotice(result.configuredEnabled?'AYMAN Page-এর AI কমেন্ট রিপ্লাই চালু করা হয়েছে।':'AYMAN Page-এর AI কমেন্ট রিপ্লাই স্থগিত করা হয়েছে।');await query.refetch();}catch(e){setError(e instanceof Error?e.message:'পরিবর্তন নিশ্চিত হয়নি।');}finally{setBusy(false);}}
 const data=query.data;
 return <section className={s.panel} aria-labelledby="ayman-comments-title"><h2 id="ayman-comments-title"><MessageCircle size={20}/> AYMAN Facebook Page · AI কমেন্ট রিপ্লাই</h2>
 <p>পেজের নতুন কমেন্টে আয়মানের অনুমোদিত প্রকাশযোগ্য তথ্য দিয়ে উত্তর দেওয়া হবে। ব্যক্তিগত বিষয়ে ইনবক্সে কথা বলতে বলা হবে।</p>
 {query.isPending?<p>কমেন্ট রিপ্লাইয়ের অবস্থা লোড হচ্ছে…</p>:query.isError||!data?<p role="alert">কমেন্ট রিপ্লাইয়ের অবস্থা পাওয়া যায়নি।</p>:<><p>নির্বাচিত অবস্থা: <strong>{data.configuredEnabled?'চালু':'স্থগিত'}</strong> · সিস্টেম প্রস্তুতি: <strong>{data.ready?'প্রস্তুত':'চালুর প্রয়োজনীয় সেটআপ সক্রিয় নেই'}</strong></p><p>{Object.entries(data.queue).map(([state,count])=>`${labels[state]}: ${count}`).join(' · ')||'এখনো কোনো কমেন্ট নেই।'}</p></>}
 <p>সংরক্ষিত সফল পরীক্ষা: ২৩ অক্টোবর ২০২৬-এ একটি নতুন কমেন্টের signed event, job, provider result ও Page-এ দৃশ্যমান reply মিলেছে। এটি আগের পরীক্ষার ফল; বর্তমান সেটআপ ও নতুন কমেন্টের ফল আলাদা যাচাই করতে হবে।</p>
 <div className={s.actions}><button disabled={!data||query.isFetching||busy||Boolean(review)} onClick={()=>{if(data){setReview({enabled:!data.configuredEnabled,expected:data.configuredEnabled});setError('');setNotice('');}}}>{data?.configuredEnabled?'কমেন্ট রিপ্লাই স্থগিত করুন':'কমেন্ট রিপ্লাই চালু করুন'}</button><button disabled={busy} onClick={()=>query.refetch()}><RefreshCw size={14}/> রিফ্রেশ</button></div>
 {review&&<div role="region" aria-label="AYMAN কমেন্ট রিপ্লাই পরিবর্তন পর্যালোচনা"><h3><ShieldCheck size={18}/> পরিবর্তন পর্যালোচনা</h3><p>{review.enabled?'চালু করলে AYMAN পেজের নতুন যোগ্য কমেন্টে AI প্রকাশ্যে উত্তর দিতে পারবে।':'স্থগিত করলে নতুন স্বয়ংক্রিয় কমেন্ট রিপ্লাই বন্ধ থাকবে। ইতোমধ্যে পাঠানো উত্তর থাকবে।'}</p><div className={s.actions}><button disabled={busy} onClick={save}>{busy?'সংরক্ষণ হচ্ছে…':'পরিবর্তন নিশ্চিত করুন'}</button><button disabled={busy} onClick={()=>setReview(null)}>বাতিল</button></div></div>}
 {error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>;
}
