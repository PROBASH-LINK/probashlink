'use client';

import {useState,type FormEvent} from 'react';
import {isWorkspaceDesk,workspaceDesks} from '@/lib/security/workspace-desks';
import s from './agency-dashboard.module.css';

type Member={subject:string;email:string;role:string;desk:string|null;canAssign:boolean};

export default function OrganizationRoleAssignments({agency,master,language,writable}:{agency:string;master:boolean;language:'bn'|'en';writable:boolean}){
  const [members,setMembers]=useState<Member[]|null>(null);
  const [page,setPage]=useState(1);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  const url='/api/marketplace/organization?'+new URLSearchParams({agency,section:'roles',...(master?{scope:'master'}:{})});
  async function load(next:number){
    const response=await fetch(`${url}&page=${next}`,{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('DIRECTORY_UNAVAILABLE');
    setMembers(await response.json());setPage(next);
  }
  async function run(task:()=>Promise<void>){
    setBusy(true);setNotice('');
    try{await task();}
    catch{setNotice(t('অনুমতি বা পরিবর্তনের ফল নিশ্চিত হয়নি। সদস্য তালিকা আবার লোড করুন।','Access or the change outcome could not be verified. Reload the team directory.'));}
    finally{setBusy(false);}
  }
  function save(event:FormEvent<HTMLFormElement>,subject:string){
    event.preventDefault();
    const label=new FormData(event.currentTarget).get('desk');
    if(!writable||(label!==''&&!isWorkspaceDesk(label)))return;
    void run(async()=>{
      const response=await fetch(url,{method:'PATCH',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
        body:JSON.stringify(label?{action:'set',subject,label}:{action:'clear',subject})});
      if(!response.ok)throw Error('ASSIGNMENT_UNAVAILABLE');
      await load(page);
      setNotice(t('দায়িত্ব সংরক্ষিত হয়েছে।','Assignment saved.'));
    });
  }
  return <section className="space-y-3 border-t pt-4" lang={language}>
    <h4 className="font-semibold">{t('যাচাইকৃত সদস্য ও দায়িত্ব','Verified members & assignments')}</h4>
    <button className={s.secondary} type="button" disabled={busy} onClick={()=>void run(()=>load(1))}>{t('সদস্য তালিকা দেখুন','Load team directory')}</button>
    {members&&<ul className="divide-y">{members.slice(0,25).map(row=><li key={row.subject} className="grid gap-2 py-2 sm:grid-cols-2">
      <p className="break-all">{row.email} · {isWorkspaceDesk(row.desk)?workspaceDesks[row.desk][language]:row.role}</p>
      {row.canAssign&&writable&&<form className="flex flex-wrap items-end gap-2" key={row.desk??'unassigned'} onSubmit={event=>save(event,row.subject)}>
        <label>{t('ওয়ার্কস্পেস দায়িত্ব','Workspace assignment')} <select name="desk" defaultValue={row.desk??''}>
          <option value="">{t('সাধারণ স্টাফ প্রবেশাধিকার','Standard staff access')}</option>
          {Object.entries(workspaceDesks).map(([id,label])=><option value={id} key={id}>{label[language]}</option>)}
        </select></label>
        <button className={s.secondary} disabled={busy}>{t('সেভ করুন','Save')}</button>
      </form>}
    </li>)}{!members.length&&<li>{t('যাচাইকৃত সদস্য নেই।','No verified members.')}</li>}</ul>}
    {members&&(page>1||members.length>25)&&<nav className="flex gap-3" aria-label={t('সদস্য তালিকার পৃষ্ঠা','Team directory pages')}>
      {page>1&&<button type="button" disabled={busy} onClick={()=>void run(()=>load(page-1))}>{t('আগের পৃষ্ঠা','Previous')}</button>}
      <span>{page}</span>
      {members.length>25&&page<400&&<button type="button" disabled={busy} onClick={()=>void run(()=>load(page+1))}>{t('পরের পৃষ্ঠা','Next')}</button>}
    </nav>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
