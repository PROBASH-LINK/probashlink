'use client';

import {useState,type FormEvent} from 'react';
import GovernanceVerification from './GovernanceVerification';
import {workspaceDesks} from '@/lib/security/workspace-desks';
import s from './grand-master-dashboard.module.css';

type Language='bn'|'en';
type Person={subject:string;email:string;role:string;founder:boolean;master:boolean;specialist:boolean;canGrantMaster:boolean;canRevokeMaster:boolean};
type Audit={id:number;at:string;source:string;action:string;subject:string|null;agency:string|null;actor:string|null;reason:string|null};
type Settings={registryWrites:boolean|null;canEditRegistry:boolean};
const endpoint='/api/admin/founder-governance';

export default function FounderGovernance({view,language}:{view:'people'|'audit'|'settings';language:Language}){
  const [data,setData]=useState<Person[]|Audit[]|Settings|null>(null);
  const [subject,setSubject]=useState('');
  const [request,setRequest]=useState({page:1,q:''});
  const [busy,setBusy]=useState(false);
  const [stepUp,setStepUp]=useState(false);
  const [notice,setNotice]=useState('');
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const people=view==='people'&&Array.isArray(data)?(data as Person[]).slice(0,25):[];
  const person=people.find(row=>row.subject===subject&&!row.founder);
  const desk=person?.role==='Staff'?'marketing':person?.role==='HR'?'finance':person?.role==='Operations'?'it':null;
  const settings=view==='settings'&&data&&!Array.isArray(data)?data:null;
  async function fetchData(next:typeof request){
    const params=new URLSearchParams({view,page:String(next.page),...(view==='people'&&next.q?{q:next.q}:{})});
    const response=await fetch(`${endpoint}?${params}`,{cache:'no-store',signal:AbortSignal.timeout(10000)});
    const result=await response.json();
    if(!response.ok){
      setData(null);setStepUp(result.error==='AAL2_REQUIRED');
      setNotice(result.error==='AAL2_REQUIRED'?t('দুই ধাপে পরিচয় যাচাই করুন।','Verify your identity with two factors.'):
        t('Founder অনুমতি বা ব্যাকএন্ড সংযোগ যাচাই করা যায়নি।','Founder access or the backend connection could not be verified.'));
      return false;
    }
    setStepUp(false);setRequest(next);setData(result);
    return true;
  }
  async function load(next=request){
    setBusy(true);setNotice('');setRequest(next);
    try{await fetchData(next);}
    catch{setData(null);setNotice(t('তথ্য আনা যায়নি।','Could not load records.'));}
    finally{setBusy(false);}
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setBusy(true);setNotice('');
    try{
      const input=new FormData(event.currentTarget);
      const [action,value]=String(input.get('action')).split(':');
      const response=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
        body:JSON.stringify({action,reason:input.get('reason'),...(person?{subject:person.subject}:{}),...(value?{value}:{})})});
      if(!response.ok){
        const result=await response.json();
        if(result.error==='AAL2_REQUIRED'){setStepUp(true);setData(null);}
        setNotice(t('পরিবর্তনের অনুমতি বা শর্ত যাচাই হয়নি।','The change was not authorized or its prerequisites were not met.'));
        return;
      }
      if(await fetchData(request))setNotice(t('পরিবর্তন সংরক্ষিত হয়েছে।','Change saved.'));
    }catch{setNotice(t('পরিবর্তনের ফল যাচাই করা যায়নি। আগে তথ্য পুনরায় লোড করুন।','The outcome could not be verified. Reload the records first.'));}
    finally{setBusy(false);}
  }
  return <section className={`${s.governance} space-y-4`} lang={language}>
    {view==='people'?<form className="flex flex-wrap items-end gap-3" onSubmit={event=>{
      event.preventDefault();void load({page:1,q:String(new FormData(event.currentTarget).get('q')??'').trim()});
    }}><label>{t('অ্যাকাউন্টের ইমেইল','Account email')} <input className="rounded border px-2 py-1" type="search" name="q" maxLength={80}/></label>
      <button className="rounded border px-3 py-1" disabled={busy}>{t('যাচাইকৃত অ্যাকাউন্ট দেখুন','Find verified accounts')}</button></form>:
      <button className="rounded border px-3 py-1" type="button" disabled={busy} onClick={()=>void load({page:1,q:''})}>{t('তথ্য লোড করুন','Load records')}</button>}
    {stepUp&&<GovernanceVerification language={language} onVerified={()=>void load(request)}/>}
    {view==='people'&&Array.isArray(data)&&<>
      {people.length>0?<ul className="divide-y">{people.map(row=><li className="flex flex-wrap items-center justify-between gap-2 py-2" key={row.subject}>
        <span className="break-all">{row.email} · {row.founder?t('প্রতিষ্ঠাতা','Founder'):row.master?'Master Admin':row.role}</span>
        {!row.founder&&(row.canGrantMaster||row.canRevokeMaster||['Staff','HR','Operations'].includes(row.role))&&
          <button className="rounded border px-3 py-1" type="button" disabled={busy} aria-pressed={subject===row.subject} onClick={()=>setSubject(row.subject)}>{t('প্রবেশাধিকার পরিচালনা','Manage access')}</button>}
      </li>)}</ul>:<p>{t('মিলে যাওয়া অ্যাকাউন্ট নেই।','No matching accounts.')}</p>}
      {person&&<form key={person.subject} className="grid gap-3" onSubmit={save}>
        <p className="break-all">{person.email}</p>
        <label>{t('পরিবর্তন','Change')} <select name="action" required>
          {person.canRevokeMaster&&<option value="revoke_master">{t('Master অনুমতি প্রত্যাহার','Revoke Master access')}</option>}
          {person.canGrantMaster&&!person.master&&<option value="grant_master">{t('৯০ দিনের Master অনুমতি দিন','Grant Master access for 90 days')}</option>}
          {desk&&<option value={`${person.specialist?'revoke':'grant'}_specialist:${desk}`}>{workspaceDesks[desk][language]} · {person.specialist?t('বাতিল করুন','Revoke'):t('অনুমতি দিন','Grant')}</option>}
        </select></label>
        <label>{t('পরিবর্তনের কারণ','Reason for change')} <textarea className="block w-full rounded border p-2" name="reason" required minLength={8} maxLength={500}/></label>
        <button className="justify-self-start rounded border px-3 py-1" disabled={busy}>{t('পরিবর্তন সেভ করুন','Save change')}</button>
      </form>}
    </>}
    {view==='audit'&&Array.isArray(data)&&<ul className="divide-y">
      {(data as Audit[]).slice(0,25).map(row=><li className="grid gap-1 py-2 sm:grid-cols-3" key={`${row.source}:${row.id}`}>
        <time dateTime={row.at}>{new Date(row.at).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time>
        <span>{row.source} · {row.action}{row.reason&&<small className="block break-words">{row.reason}</small>}</span>
        <div className="min-w-0 break-all text-sm">{row.agency&&<div>{row.agency}</div>}
          {row.subject&&<div>{t('সদস্য','Subject')} {row.subject}</div>}
          {row.actor&&<div>{t('পরিবর্তন করেছেন','Changed by')} {row.actor}</div>}
        </div>
      </li>)}{!data.length&&<li>{t('অডিটে কোনো ঘটনা নেই।','No audit events.')}</li>}
    </ul>}
    {Array.isArray(data)&&(request.page>1||data.length>25)&&<nav className="flex flex-wrap gap-4" aria-label={t('তালিকার পৃষ্ঠা','Record pages')}>
      {request.page>1&&<button type="button" disabled={busy} onClick={()=>void load({...request,page:request.page-1})}>{t('আগের পৃষ্ঠা','Previous')}</button>}
      <span>{request.page}</span>
      {data.length>25&&request.page<400&&<button type="button" disabled={busy} onClick={()=>void load({...request,page:request.page+1})}>{t('পরের পৃষ্ঠা','Next')}</button>}
    </nav>}
    {settings&&<><p>{t('রেজিস্ট্রিতে পরিবর্তনের অনুমতি','Registry writes')} · {settings.registryWrites===null?t('তথ্য অনুপলব্ধ','Unavailable'):settings.registryWrites?t('সক্রিয়','Enabled'):t('বন্ধ','Disabled')}</p>
      {settings.canEditRegistry&&settings.registryWrites!==null&&<form className="grid gap-3" onSubmit={save}>
        <input type="hidden" name="action" value={`registry:${String(!settings.registryWrites)}`}/>
        <label>{t('পরিবর্তনের কারণ','Reason for change')} <textarea className="block w-full rounded border p-2" name="reason" required minLength={8} maxLength={500}/></label>
        <button disabled={busy} className="justify-self-start rounded border px-3 py-1">{settings.registryWrites?t('রেজিস্ট্রি পরিবর্তন স্থগিত করুন','Pause registry writes'):t('রেজিস্ট্রি পরিবর্তন চালু করুন','Enable registry writes')}</button>
      </form>}
    </>}
    {busy&&<p role="status">{t('যাচাই হচ্ছে…','Checking…')}</p>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
