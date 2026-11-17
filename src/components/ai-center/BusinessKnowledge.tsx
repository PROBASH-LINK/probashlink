'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useQuery} from '@tanstack/react-query';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import s from './learning-studio.module.css';
type Entry={id:string;scope:string;title:string;content:string;revision:number;published_revision:number|null;published_title:string|null;published_content:string|null};
type Form={id?:string;revision?:number;title:string;content:string};
const blank:Form={title:'',content:''};
const errors:Record<string,string>={KNOWLEDGE_CHANGED:'অন্য জায়গা থেকে লেখাটি বদলেছে। বর্তমান সংস্করণ খুলে আবার দেখুন।',KNOWLEDGE_REVIEW_REQUIRED:'প্রকাশের আগে সাধারণ শিক্ষা ও গোপনীয়তার যাচাই সম্পন্ন করুন।',COMMON_KNOWLEDGE_FACT_OR_CONTACT:'সবার শিক্ষায় কোম্পানির নাম, মূল্য, নম্বর বা লিংক রাখা যাবে না। কোম্পানির অনুমোদিত তথ্য আলাদা রাখুন।',PRIVATE_KNOWLEDGE_INPUT:'গ্রাহকের ফোন, ইমেইল বা পাসপোর্টের তথ্য এখানে রাখবেন না।',SENSITIVE_LEARNING_INPUT:'লেখা থেকে গোপন key বা password বাদ দিন।',KNOWLEDGE_CONTEXT_LIMIT:'এই ভাগের প্রকাশিত লেখার সীমা পূর্ণ হয়েছে। পুরোনো শিক্ষা বন্ধ করুন বা লেখাটি সংক্ষিপ্ত করুন।',KNOWLEDGE_ENTRY_LIMIT:'এই ভাগের খসড়ার সীমা পূর্ণ হয়েছে। আগের কোনো লেখা সম্পাদনা করুন।',KNOWLEDGE_REQUEST_CONFLICT:'এই অনুরোধ আগে ভিন্নভাবে সংরক্ষিত হয়েছে। Refresh করে ফল দেখুন।'};
async function read(scope:string){const r=await fetch(`/api/admin/ai/business-knowledge?scope=${scope}`,{cache:'no-store'}),v=await r.json();if(!r.ok)throw Error(errors[v.error]||v.error||'তথ্য পাওয়া যায়নি।');return v as {scope:string;entries:Entry[]};}
export default function BusinessKnowledge({company}:{company:CompanyId}){
 const [scope,setScope]=useState<string>('common');
 return <div><div className={s.actions} aria-label="শিক্ষার পরিসর"><button aria-pressed={scope==='common'} onClick={()=>setScope('common')}>সব কোম্পানির সাধারণ শিক্ষা</button><button aria-pressed={scope===company} onClick={()=>setScope(company)}>শুধু {companyLabels[company]}</button></div><KnowledgeEditor key={scope} scope={scope} company={company}/></div>;
}
function KnowledgeEditor({scope,company}:{scope:string;company:CompanyId}){
 const state=useQuery({queryKey:['business-knowledge',scope],queryFn:()=>read(scope),retry:false,staleTime:0});
 const [form,setForm]=useState<Form>(blank),[reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const lock=useRef(false),ids=useRef(new Map<string,string>());
 const selected=state.data?.entries.find(e=>e.id===form.id);
 const saved=!!selected&&selected.title===form.title&&selected.content===form.content&&selected.revision===form.revision;
 async function change(operation:string,data:Record<string,unknown>){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const binding=operation+JSON.stringify(data),requestId=ids.current.get(binding)||crypto.randomUUID();ids.current.set(binding,requestId);
   const r=await fetch('/api/admin/ai/business-knowledge',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({scope,operation,requestId,data})}),v=await r.json();
   if(!r.ok)throw Error(errors[v.error]||v.error||'কাজটির ফল নিশ্চিত হয়নি।');
   ids.current.delete(binding);const e=v.entry as Entry;setReviewed(false);
   const fresh=await state.refetch(),current=fresh.data?.entries.find(entry=>entry.id===e.id);
   const latest=current??e;setForm({id:latest.id,revision:latest.revision,title:latest.title,content:latest.content});
   if(fresh.error||!current)setNotice('অনুরোধটি সংরক্ষিত হয়েছে; বর্তমান অবস্থা আবার লোড করে যাচাই করুন।');
   else if(current.revision!==e.revision)setNotice('আগের অনুরোধটি সম্পন্ন হয়েছিল; এরপর লেখাটি বদলেছে। এখানে বর্তমান সংস্করণ দেখানো হচ্ছে।');
   else setNotice(operation==='save'?'খসড়া সংরক্ষিত। এটি পড়ে অনুমোদন দিলে সব সংযুক্ত এজেন্ট ব্যবহার করবে।':operation==='publish'?'প্রকাশিত। পরবর্তী মেসেজ ও নতুন কল থেকে এজেন্টগুলো এই শিক্ষা পাবে।':'প্রকাশ বন্ধ হয়েছে। পরবর্তী নতুন context-এ এই লেখা থাকবে না।');
  }catch(e){setError(e instanceof Error?e.message:'কাজটি সম্পন্ন হয়নি।');}finally{lock.current=false;setBusy(false);}
 }
 function edit(patch:Partial<Form>){setForm(f=>({...f,...patch}));setReviewed(false);setNotice('');}
 function save(e:FormEvent){e.preventDefault();void change('save',form);}
 function open(e:Entry){setForm({id:e.id,revision:e.revision,title:e.title,content:e.content});setReviewed(false);setError('');setNotice('');}
 return <>
 <p className={s.help}>{scope==='common'?'একবার সাধারণ ব্যবসাশিক্ষা প্রকাশ করুন—কল, মেসেজ ও সংযুক্ত পরিকল্পনা এজেন্টগুলো একই উৎস থেকে পড়বে। মূল্য, অফার, কোম্পানির যোগাযোগ বা ব্যক্তিগত তথ্য এখানে লিখবেন না।':`${companyLabels[company]}-এর অনুমোদিত ব্যবসার শিক্ষা শুধু এই কোম্পানির এজেন্টগুলো পাবে। গ্রাহকের ব্যক্তিগত রেকর্ড বর্তমান সুরক্ষিত ব্যবস্থাতেই রাখুন।`}</p>
 <p className={s.note}>কথোপকথন নিজে থেকে সবার শিক্ষা হয় না। খসড়া সংরক্ষণ ও প্রকাশ আলাদা। এই শিক্ষা কোনো এজেন্টের অনুমতি, Staff pause, বিজ্ঞাপন প্রকাশ বা খরচের অধিকার বদলায় না।</p>
 {state.isPending?<p className={s.loading}>শিক্ষাগুলো লোড হচ্ছে…</p>:state.error?<p className={s.error} role="alert">{state.error.message}<button onClick={()=>state.refetch()}>আবার চেষ্টা</button></p>:<div className={s.grid}>
 <section className={s.panel}><h3>{form.id?'শিক্ষা সম্পাদনা':'নতুন ব্যবসাশিক্ষা'}</h3>
 {error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p className={s.notice} role="status">{notice}</p>}
 <form onSubmit={save}><fieldset disabled={busy}><label className={s.label}>শিরোনাম<input value={form.title} onChange={e=>edit({title:e.target.value})} maxLength={160} required/></label><label className={s.label}>এজেন্টকে যা শেখাবেন<textarea value={form.content} onChange={e=>edit({content:e.target.value})} maxLength={1600} required placeholder="গ্রাহকের প্রয়োজন আগে বুঝুন। তথ্য অনিশ্চিত হলে অনুমান না করে যাচাই করতে বলুন।"/></label><button className={s.primary}>খসড়া সংরক্ষণ</button></fieldset></form>
 {selected&&<><p className={s.help}>খসড়া সংস্করণ {selected.revision} · {selected.published_revision?`প্রকাশিত সংস্করণ ${selected.published_revision}`:'এখনো প্রকাশিত নয়'}</p>{selected.published_revision!==null&&selected.published_revision!==selected.revision&&<p className={s.note}>আগের প্রকাশিত লেখাটি এখনো কার্যকর। নতুন খসড়া প্রকাশ করলে সেটি বদলাবে।</p>}
 <label className={s.check}><input type="checkbox" checked={reviewed} disabled={!saved||busy} onChange={e=>setReviewed(e.target.checked)}/>{scope==='common'?'আমি যাচাই করেছি: এটি সাধারণ শিক্ষা; কোনো কোম্পানির মূল্য/অফার বা ব্যক্তিগত তথ্য নেই।':'আমি যাচাই করেছি: তথ্য এই কোম্পানির জন্য অনুমোদিত; গ্রাহকের ব্যক্তিগত তথ্য বা গোপন নির্দেশনা নেই।'}</label>
 <div className={s.actions}><button className={s.primary} disabled={!saved||!reviewed||busy} onClick={()=>change('publish',{id:selected.id,revision:selected.revision,reviewed:true})}>পর্যালোচিত শিক্ষা প্রকাশ</button><button disabled={busy||selected.published_revision===null||!saved} onClick={()=>change('unpublish',{id:selected.id,revision:selected.revision})}>প্রকাশ বন্ধ করুন</button></div></>}
 </section><section className={s.panel}><h3>সংরক্ষিত শিক্ষা</h3><button disabled={busy} onClick={()=>{setForm(blank);setReviewed(false);setError('');setNotice('');}}>নতুন শিক্ষা লিখুন</button>
 {state.data?.entries.length?state.data.entries.map(e=><article className={s.card} key={e.id}><strong>{e.title}</strong><span className={s.badge}>{e.published_revision===null?'শুধু খসড়া':e.published_revision===e.revision?'প্রকাশিত':'নতুন খসড়া • আগের শিক্ষা প্রকাশিত'}</span><p>{e.content}</p>{e.published_revision!==null&&e.published_revision!==e.revision&&<details><summary>বর্তমানে এজেন্ট যা পড়ছে</summary><strong>{e.published_title}</strong><p>{e.published_content}</p></details>}<button disabled={busy} onClick={()=>open(e)}>খুলুন ও পর্যালোচনা করুন</button></article>):<p className={s.empty}>এই ভাগে এখনো কোনো শিক্ষা লেখা হয়নি।</p>}
 </section></div>}
 </>;
}
