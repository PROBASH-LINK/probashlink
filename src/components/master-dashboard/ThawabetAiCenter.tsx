'use client';
import {companyLabels,type IsolatedCompanyId} from '@/lib/companies/catalog';
import Link from 'next/link';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Bot,RefreshCw,ShieldCheck} from 'lucide-react';
import {aiErrorMessage} from '@/components/ai-center/client';
import CommandConsole from '@/components/ai-center/CommandConsole';
import LearningStudio from '@/components/ai-center/LearningStudio';
import MedicalCheckPanel from '@/components/ai-center/MedicalCheckPanel';
import {type AiSection} from '@/lib/ai-center/navigation';
import s from './master-ai.module.css';
import AymanCommentsPanel from './AymanCommentsPanel';
import AymanProviderSelftestPanel from './AymanProviderSelftestPanel';
type Knowledge={id:string;kind:string;title:string;content:unknown;audience:string;approval_status:string;version:number};
type State={company:IsolatedCompanyId;settings:{enabled?:boolean;model?:string;staff_reply_pause_minutes?:number};knowledge:Knowledge[];readiness:Record<string,unknown>};
async function request<T>(company:IsolatedCompanyId,resource:string,method='GET',body?:unknown):Promise<T>{
 const response=await fetch(`/api/admin/ai/${company}/${resource}`,{method,cache:'no-store',headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const result=await response.json();
 if(!response.ok)throw Error(result.error==='PREVIEW_READ_ONLY'?'Preview only. Your draft is kept; sending and saving are disabled.':result.error==='RECORD_CHANGED'?'This record changed. Refresh before trying again.':aiErrorMessage(result.error));return result;
}
export default function ThawabetAiCenter({section,company='thawabet'}:{section:AiSection;company?:IsolatedCompanyId}){
 const [advanced,setAdvanced]=useState(false);
 const [medicalRefresh,setMedicalRefresh]=useState('');
 return <>{section==='workspace'||section==='control'?<>{section==='workspace'&&<MedicalCheckPanel key={company} company={company} refreshToken={medicalRefresh}/>}<LearningStudio company={company}/><details onToggle={e=>setAdvanced(e.currentTarget.open)}><summary>Business knowledge, সংযোগ ও পুরোনো operational tools</summary>{advanced&&<><nav className={s.tabs}><Link href={`/admin/ai/workspace?company=${company}`}>Business assistant</Link><Link href={`/admin/ai/ai-info?company=${company}`}>Business knowledge & controls</Link></nav>{section==='workspace'?<CommandConsole key={company} onMedicalRefresh={setMedicalRefresh} request={<T,>(resource:string,method?:string,body?:unknown)=>request<T>(company,resource,method,body)} company={company}/>:<Controls company={company}/>}</>}</details></>:<Controls company={company}/>}</>;
}
function readableContent(value:unknown):string {
 if(typeof value==='string')return value;
 if(Array.isArray(value))return value.map(readableContent).join('\n\n');
 if(value&&typeof value==='object')return Object.entries(value).map(([key,content])=>`${key.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase())}: ${typeof content==='object'?'\n':''}${readableContent(content)}`).join('\n');
 return String(value??'');
}
function Controls({company}:{company:IsolatedCompanyId}){
 const label=companyLabels[company];
 const query=useQuery({queryKey:['master-ai',company,'state'],queryFn:()=>request<State>(company,'state'),retry:false});
 const [draft,setDraft]=useState<Knowledge|null>(null),[content,setContent]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [review,setReview]=useState<{operation:string;input:Record<string,unknown>;label:string;requestId:string}|null>(null);
 const data=query.data;
 function propose(operation:string,input:Record<string,unknown>,label:string){setReview({operation,input,label,requestId:crypto.randomUUID()});setError('');setNotice('');}
 async function save(){if(!review||busy)return;setBusy(true);setError('');try{await request(company,'manage','POST',{requestId:review.requestId,operation:review.operation,input:review.input});setReview(null);setDraft(null);setNotice(`${label} changes saved.`);await query.refetch();}catch(e){setError(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}}
 if(query.isPending)return <div className={s.loading}>Loading {label} AI controls…</div>;
 if(query.isError||!data)return <div className={s.error}>Could not load {label} controls. <button onClick={()=>query.refetch()}>Retry</button></div>;
 if(data.knowledge.length>200)return <div className={s.error}>The knowledge collection needs pagination before editing.</div>;
 return <>
 <section className={s.panel}><h2><Bot size={20}/> {label} AI Agent</h2><p>Customer auto-reply: <strong>{data.settings.enabled?'Enabled':'Paused'}</strong> · Model: {data.settings.model||'Not configured'} · Staff-reply pause: {data.settings.staff_reply_pause_minutes??'Unavailable'} minutes</p><div className={s.actions}><button disabled={busy||Boolean(review)} onClick={()=>propose('mode',{expected:data.settings.enabled===true,enabled:data.settings.enabled!==true},data.settings.enabled?`Pause ${label} customer auto-replies`:`Enable ${label} customer auto-replies`)}>{data.settings.enabled?'Pause auto-reply':'Enable auto-reply'}</button><button disabled={busy} onClick={()=>query.refetch()}><RefreshCw size={14}/> Refresh</button></div></section>
 {company==='ayman'&&<AymanCommentsPanel/>}
 {company==='ayman'&&<AymanProviderSelftestPanel/>}
 <section className={s.panel}><h2>Business knowledge</h2><p>Each entry belongs to {label}. Save as a draft, review the information, then approve. Only approved customer entries are used for public replies.</p><div className={s.actions}><button disabled={busy||Boolean(review)} onClick={()=>{setDraft({id:'',kind:'company',title:'',content:'',audience:'internal',approval_status:'draft',version:0});setContent('');}}>Add knowledge</button></div>
 {data.knowledge.map(row=><article key={row.id} className={s.row}><strong>{row.title}</strong> <span className={s.status}>{row.approval_status} · {row.audience}</span><pre>{readableContent(row.content)}</pre><div className={s.actions}><button disabled={busy||Boolean(review)} onClick={()=>{setDraft(row);setContent(typeof row.content==='string'?row.content:JSON.stringify(row.content,null,2));}}>Edit</button>{row.approval_status!=='approved'&&<button disabled={busy||Boolean(review)} onClick={()=>propose('knowledge.approve',{id:row.id,version:row.version},`Approve “${row.title}” for ${row.audience==='customer'?'customer replies':'internal owner reference'}`)}>Review & approve</button>}{row.approval_status!=='retired'&&<button disabled={busy||Boolean(review)} onClick={()=>propose('knowledge.retire',{id:row.id,version:row.version},`Retire “${row.title}” from AI knowledge`)}>Retire</button>}</div></article>)}
 {!data.knowledge.length&&<p>No knowledge entries yet.</p>}</section>
 {draft&&<section className={s.panel}><h2>{draft.id?'Edit knowledge':'New knowledge'}</h2><label>Title<input value={draft.title} maxLength={200} disabled={busy} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>Category<select value={draft.kind} disabled={busy} onChange={e=>setDraft({...draft,kind:e.target.value})}>{['company','faq','job','instruction','document'].map(k=><option key={k}>{k}</option>)}</select></label><label>Audience<select value={draft.audience} disabled={busy} onChange={e=>setDraft({...draft,audience:e.target.value})}><option value="internal">Internal owner reference</option><option value="customer">Customer replies</option></select></label><label>Content<textarea value={content} maxLength={20000} disabled={busy} onChange={e=>setContent(e.target.value)}/></label><div className={s.actions}><button disabled={busy||Boolean(review)||!draft.title.trim()||!content.trim()} onClick={()=>{let value:unknown=content;if(typeof draft.content==='object'){try{value=JSON.parse(content);}catch{setError('Keep the existing structured content as valid JSON.');return;}}propose('knowledge.save',{...(draft.id?{id:draft.id,version:draft.version}:{}),kind:draft.kind,title:draft.title,audience:draft.audience,content:value},`Save this ${label} entry as a draft; it will need approval before use.`);}}>Review draft</button><button disabled={busy} onClick={()=>setDraft(null)}>Cancel</button></div></section>}
 {review&&<section className={s.panel} role="region" aria-label={`Review ${label} change`}><h2><ShieldCheck size={20}/> Review change · {label}</h2><p>{review.label}</p><div className={s.actions}><button disabled={busy} onClick={save}>{busy?'Saving…':'Confirm change'}</button><button disabled={busy} onClick={()=>setReview(null)}>Cancel</button></div></section>}
 {error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </>;
}
