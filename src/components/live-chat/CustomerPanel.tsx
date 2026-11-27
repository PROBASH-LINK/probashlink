'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {customerSummary,customerDate} from '@/lib/live-chat/customer-summary';
import {leadInboxHref} from '@/lib/leads/navigation';
import {X,UserRound,Clock3,FileText,Paperclip,Plus} from 'lucide-react';
import {chatStages,channelOf,emptyWork,type CustomerContext,type WorkEvent,type WorkState} from '@/lib/live-chat/workspace';

export type CustomerPanelAdapter={request:typeof fetch;leadHref:(id:number)=>string};
type Contact={id:string|null;contact_name:string|null;phone_number:string;assigned_staff?:string|null;assigned_at?:string|null;lead_id?:number|null;last_message_at:string|null};
export function CustomerPanel({contact,cached,onContext,onClose,preview,focusFollowup=false,workspace,organization,onAttachments}:{organization?:string;onAttachments?:()=>void;workspace?:CustomerPanelAdapter;contact:Contact;cached?:CustomerContext;onContext:(id:string,value:CustomerContext)=>void;onClose:()=>void;preview:boolean;focusFollowup?:boolean}){
 const [tab,setTab]=useState<'profile'|'operations'>('profile');
 const [note,setNote]=useState('');
 const [retry,setRetry]=useState(0);
 const [data,setData]=useState<CustomerContext|null>(cached||null),[loading,setLoading]=useState(Boolean(contact.id)&&!cached),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [work,setWork]=useState<WorkState>(cached?.work||emptyWork),[tags,setTags]=useState(cached?.work.tags.join(', ')||'');
 const [creating,setCreating]=useState(false),[name,setName]=useState(contact.contact_name||''),[phone,setPhone]=useState(channelOf(contact.phone_number)==='WhatsApp'?contact.phone_number:''),[country,setCountry]=useState(''),[trade,setTrade]=useState('');
 const callback=useRef(onContext);useLayoutEffect(()=>{callback.current=onContext;},[onContext]);
 const pending=useRef<{key:string;id:string}|null>(null);
 const saving=useRef(false);
 const followup=useRef<HTMLInputElement>(null);
 const [ignoreFollowup,setIgnoreFollowup]=useState(false);
 const operational=tab==='operations'||(focusFollowup&&!ignoreFollowup);
 useEffect(()=>{if(focusFollowup&&operational&&!loading)followup.current?.focus();},[focusFollowup,loading,operational]);
 useEffect(()=>{
  if(!contact.id)return;
  const controller=new AbortController();
  (workspace?.request??fetch)(`/api/live-chat/customer?id=${encodeURIComponent(contact.id)}`,{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error('Could not load customer details. Please try again.');return r.json();}).then(value=>{if(controller.signal.aborted)return;setData(value);if(!cached){setWork(value.work);setTags(value.work.tags.join(', '));}callback.current(contact.id!,value);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 // The panel is keyed by conversation; draft state must survive parent polling.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[contact.id,retry]);
 function accept(value:CustomerContext){setData(value);setWork(value.work);if(contact.id)onContext(contact.id,value);}
 async function save(action:string,fields:Record<string,unknown>){
  if(!data||!contact.id||saving.current)return false;setError('');
  if(action==='customer_save'){
   if((fields.stage==='Follow-up'||fields.followup_at)&&
     (typeof fields.followup_at!=='string'||!Number.isFinite(Date.parse(fields.followup_at)))){setError('Choose a valid follow-up time.');return false;}
   const current=data.work;
   if(current.version>0&&fields.stage===current.stage&&fields.followup_at===current.followup_at&&
      JSON.stringify(fields.tags)===JSON.stringify(current.tags))return true;
  }
  if(preview){
   const event:WorkEvent={id:crypto.randomUUID(),kind:action,body:action==='customer_note'?String(fields.body):action==='customer_lead'?'Lead form প্রস্তুত — preview-তে lead তৈরি হয়নি।':`Status: ${fields.stage}${fields.followup_at?' • Follow-up নির্ধারিত':''}`,actor:'Local preview',created_at:new Date().toISOString()};
   accept({...data,work:action==='customer_save'?{...work,...fields,version:work.version+1} as WorkState:data.work,events:[event,...data.events]});setCreating(false);return true;
  }
  if(!data.enabled){setError('Saving is unavailable. Contact your admin.');return false;}
  saving.current=true;setBusy(true);
  try{
   const key=JSON.stringify([action,contact.id,fields]);if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};
   const r=await (workspace?.request??fetch)('/api/live-chat/customer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data:{id:contact.id,...fields,request_id:pending.current.id}})});
   const value=await r.json();if(!r.ok||value.success===false)throw Error('Could not save. Reopen customer details and retry.');
   accept(value);pending.current=null;setCreating(false);return true;
  }catch(e){setError(e instanceof Error?e.message:'Could not save. Please retry.');return false;}finally{saving.current=false;setBusy(false);}
 }
 const summary=customerSummary(contact,data);
 const field='w-full rounded-lg border border-line-slate-200 bg-[var(--chat-surface)] px-2.5 py-2 text-sm text-ink-slate-900';
 const nextFollowup=work.followup_at?new Date(work.followup_at):null;
 const dateValue=nextFollowup&&Number.isFinite(nextFollowup.getTime())?new Date(nextFollowup.getTime()-nextFollowup.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
 return <aside aria-label="Customer and lead details" className="flex h-full min-h-0 flex-col bg-[var(--chat-surface)] text-ink-slate-900">
  <header className="flex items-center justify-between border-b border-line-slate-200 p-4"><div><h3 className="flex items-center gap-2 font-bold"><UserRound size={17}/>Customer details</h3></div><button onClick={onClose} aria-label="Close customer details" className="rounded-lg p-2"><X size={18}/></button></header>
  <nav aria-label="Customer details sections" className="flex gap-1 border-b border-line-slate-200 px-2 py-1 text-xs">
    <button type="button" aria-pressed={!operational} onClick={()=>{setIgnoreFollowup(true);setTab('profile');}} className="min-h-10 rounded-lg px-2 aria-pressed:bg-[var(--chat-selected)]">Customer profile</button>
    <button type="button" aria-pressed={operational} onClick={()=>setTab('operations')} className="min-h-10 rounded-lg px-2 aria-pressed:bg-[var(--chat-selected)]">Operational details</button>
  </nav>
  <div className="flex-1 space-y-4 overflow-y-auto p-3">
   {preview&&<p className="rounded-lg bg-surface-amber-100 p-2.5 text-xs text-ink-amber-800">Preview only · Changes are not saved.</p>}
   <section className="rounded-2xl border border-line-slate-200 bg-[var(--chat-chrome)] p-4" aria-label="Customer summary">
    <div className="flex items-start gap-3"><span className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-[var(--chat-surface)] px-2 text-sm font-bold text-ink-emerald-700">{summary.leadId?`#${summary.leadId}`:'—'}</span><div className="min-w-0"><h4 className="break-words font-bold">{data?.lead?.name||contact.contact_name||'Customer'}</h4><p className="mt-1 break-all text-xs text-ink-slate-500">{channelOf(contact.phone_number)==='WhatsApp'?contact.phone_number:channelOf(contact.phone_number)}</p></div></div>
    <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 text-xs">
     {organization&&<div className="col-span-2"><dt className="text-ink-slate-500">Organization</dt><dd className="mt-1 break-words font-semibold">{organization}</dd></div>}
     <div><dt className="text-ink-slate-500">Lead ID</dt><dd className="mt-1 font-semibold">{summary.leadId?<Link href={(workspace?.leadHref??leadInboxHref)(summary.leadId)} className="text-ink-emerald-700 underline">#{summary.leadId}</Link>:loading?'Loading…':'Not linked'}</dd></div>
     <div><dt className="text-ink-slate-500">Assigned staff</dt><dd className="mt-1 break-words font-semibold">{summary.owner}</dd></div>
     <div><dt className="text-ink-slate-500">Lead status</dt><dd className="mt-1 font-semibold">{summary.status||(loading?'Loading…':error?'Unavailable':'Not recorded')}</dd></div>
     <div><dt className="text-ink-slate-500">Last message · Dhaka</dt><dd className="mt-1 leading-relaxed">{customerDate(summary.lastActivity)}</dd></div>
    </dl>
    <div className="mt-4 rounded-xl bg-[var(--chat-surface)] p-3"><p className="flex items-center gap-2 text-xs text-ink-slate-500"><Clock3 size={14}/>Next follow-up · Dhaka</p><p className="mt-1 text-sm font-semibold">{summary.nextTask?customerDate(summary.nextTask):loading?'Loading…':error?'Unavailable':'Not scheduled'}</p></div>
    {summary.leadId&&<Link href={(workspace?.leadHref??leadInboxHref)(summary.leadId)} className="mt-3 block rounded-lg border border-line-slate-200 bg-[var(--chat-surface)] px-3 py-2 text-center text-xs font-semibold">Update lead / Call outcome</Link>}
   </section>
   {!operational&&<section aria-label="Customer notes" className="space-y-2">
     <h4 className="flex items-center gap-2 text-sm font-bold"><FileText size={15}/>Customer notes</h4>
     {data?.events?.filter(event=>['note','customer_note'].includes(event.kind)).map(event=><div key={event.id} className="rounded-lg bg-[var(--chat-chrome)] p-2 text-xs">
       <p className="break-words whitespace-pre-wrap">{event.body}</p><small>{event.actor} · {customerDate(event.created_at)}</small>
     </div>)}
     {data?.lead?.notes&&<p className="break-words whitespace-pre-wrap rounded-lg bg-[var(--chat-chrome)] p-2 text-xs">{data.lead.notes}</p>}
     {data&&(preview||data.enabled)&&<form className="space-y-2" onSubmit={async event=>{
       event.preventDefault();
       if(note.trim()&&await save('customer_note',{body:note.trim()}))setNote('');
     }}>
       <textarea className={field} aria-label="New customer note" maxLength={1000} rows={3} value={note} onChange={event=>setNote(event.target.value)}/>
       <button type="submit" disabled={busy||!note.trim()} className="rounded-lg bg-[var(--chat-selected)] px-3 py-2 text-xs font-bold disabled:opacity-50">Save note</button>
     </form>}
     {onAttachments&&<button type="button" className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-line-slate-200 px-3 text-sm" onClick={onAttachments}><Paperclip size={16}/>Attachments & links</button>}
   </section>}
   {loading?<p role="status" className="text-sm">Loading customer details…</p>:<>
    {error&&<div role="alert" className="text-sm text-ink-red-700"><p>{error}</p><button className="mt-2 rounded-lg border px-3 py-1.5" onClick={()=>{setError('');setLoading(!cached);setRetry(n=>n+1);}}>Try again</button></div>}
    {data&&operational&&<>
     <details open={focusFollowup&&operational||undefined} className="space-y-3 border-t border-line-slate-200 pt-4"><summary className="cursor-pointer text-sm font-bold">Chat status & follow-up</summary>{work.version===0&&<p className="text-xs text-ink-slate-500">No chat status saved yet.</p>}<select aria-label="Conversation status" className={field} value={work.stage} onChange={e=>setWork({...work,stage:e.target.value as WorkState['stage']})}>{chatStages.map(s=><option key={s}>{s}</option>)}</select>
      <label className="block text-xs font-semibold">Follow-up · Device time<input ref={followup} aria-label="Follow-up date and time" type="datetime-local" className={`${field} mt-1`} value={dateValue} onChange={e=>setWork({...work,followup_at:e.target.value?new Date(e.target.value).toISOString():null})}/></label>
      <div className="flex gap-2 text-xs">{[0,1].map(days=><button key={days} className="rounded-lg bg-[var(--chat-chrome)] px-3 py-1.5" onClick={()=>{const d=new Date();d.setDate(d.getDate()+days);d.setHours(days?10:d.getHours()+1,0,0,0);setWork({...work,stage:'Follow-up',followup_at:d.toISOString()});}}>{days?'Tomorrow':'Today'}</button>)}<button onClick={()=>setWork({...work,followup_at:null})}>Clear</button></div>
      <label className="block text-xs font-semibold">Tags<input aria-label="Customer tags" className={`${field} mt-1`} value={tags} maxLength={310} placeholder="Saudi, Passport ready" onChange={e=>setTags(e.target.value)}/></label>
      <button disabled={busy||(!preview&&!data.enabled)} onClick={()=>void save('customer_save',{...work,tags:tags.split(',').map(t=>t.trim()).filter(Boolean).slice(0,10)})} className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{preview?'Keep local draft':'Save changes'}</button>
     </details>
     <section className="space-y-3 border-t border-line-slate-200 pt-4"><h4 className="flex items-center gap-2 text-sm font-bold"><FileText size={15}/>Lead profile</h4>
      {data.lead?<><Link className="font-bold text-ink-emerald-700 underline" href={(workspace?.leadHref??leadInboxHref)(data.lead.id)}>View Lead #{data.lead.id}</Link><dl className="grid grid-cols-2 gap-2 text-xs">{[['Stage',data.lead.status],['Country',data.lead.target_country],['Job / service',data.lead.trade],['Source',data.lead.source],['Location',data.lead.city],['Follow-up',data.lead.next_followup_date]].map(([k,v])=><div key={k}><dt className="text-ink-slate-500">{k}</dt><dd className="mt-1 break-words">{v||'—'}</dd></div>)}</dl>{data.lead.notes&&<p className="whitespace-pre-wrap text-xs text-ink-slate-600">{data.lead.notes}</p>}</>:<><button className="flex items-center gap-2 text-sm font-bold text-ink-emerald-700" onClick={()=>setCreating(!creating)}><Plus size={16}/>{data.previousLeads?.length?'Link existing lead':'Create Lead'}</button>{creating&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();void save('customer_lead',{name,phone,country,trade});}}><input required minLength={2} maxLength={120} className={field} aria-label="Lead customer name" value={name} onChange={e=>setName(e.target.value)}/><input required type="tel" pattern="[+0-9 ()-]{8,20}" className={field} aria-label="Lead customer phone" placeholder="WhatsApp phone" value={phone} onChange={e=>setPhone(e.target.value)}/><input maxLength={80} className={field} aria-label="Interested country" placeholder="Country" value={country} onChange={e=>setCountry(e.target.value)}/><input maxLength={120} className={field} aria-label="Job or service" placeholder="Job / service" value={trade} onChange={e=>setTrade(e.target.value)}/><p className="text-xs text-ink-slate-500">Links an existing lead when the phone number matches.</p><button disabled={busy||(!preview&&!data.enabled)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">{preview?'Check lead form':'Create / link lead'}</button></form>}</>}
     </section>
     {data.relatedLeadsAvailable===false&&<p className="text-xs text-ink-slate-500" role="status">Related leads could not be checked. Current customer details remain available.</p>}
     {Boolean(data.previousLeads?.length)&&<section className="space-y-2 border-t border-line-slate-200 pt-4"><h4 className="text-sm font-bold">Related leads</h4>{data.previousLeads?.map(lead=><Link key={lead.id} href={(workspace?.leadHref??leadInboxHref)(lead.id)} className="block rounded-lg bg-[var(--chat-chrome)] p-2 text-xs">#{lead.id} · {lead.name} · {lead.status}</Link>)}<p className="text-xs text-ink-slate-500">Latest matching leads you can access.</p></section>}
    </>}
   </>}
  </div>
 </aside>;
}
