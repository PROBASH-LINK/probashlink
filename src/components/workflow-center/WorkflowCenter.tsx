'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useState} from 'react';
import type {TargetRole} from '@/lib/access-control/registry';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {name,text,type ScopeChoice} from './presentation';
import Queue from './WorkflowQueue';
import skin from '@/components/audit-center/audit-center.module.css';

type Props={userId:string;choices:ScopeChoice[];initialRole?:TargetRole;initialAgency?:string};

export default function WorkflowCenter({userId,choices,initialRole,initialAgency}:Props){
  const router=useRouter(),{language,setLanguage}=useMasterLanguage();
  const roles=[...new Set(choices.map(item=>item.role))];
  const [role,setRole]=useState<TargetRole|''>(initialRole??(roles.length===1?roles[0]:''));
  const [selected,setSelected]=useState(initialAgency??''),[draft,setDraft]=useState(initialAgency??'');
  const [revision,revalidate]=useState(0);
  const refresh=useCallback(()=>{revalidate(n=>n+1);router.refresh();},[router]);
  useEffect(()=>{
    const check=()=>{if(document.visibilityState==='visible')refresh();};
    window.addEventListener('focus',check);window.addEventListener('pageshow',check);document.addEventListener('visibilitychange',check);
    const interval=window.setInterval(check,60000);
    return()=>{window.removeEventListener('focus',check);window.removeEventListener('pageshow',check);document.removeEventListener('visibilitychange',check);window.clearInterval(interval);};
  },[refresh]);
  const options=choices.filter(c=>c.role===role);
  const master=role==='master_admin'&&options.some(c=>c.agencyId===null);
  const selectedChoice=master?options[0]:options.find(c=>c.agencyId===selected)??(!selected&&options.length===1?options[0]:undefined);
  const agency=master?selected||null:selectedChoice?.agencyId??null;
  function choose(r:TargetRole|'',id:string){
    setRole(r);setSelected(id);setDraft(id);
    const address=new URL(window.location.href);address.search='';
    if(r)address.searchParams.set('role',r);if(r&&id)address.searchParams.set('agency',id);
    window.history.replaceState(window.history.state,'',address);
  }
  return <main className={skin.main} lang={language} data-natural-case>
    <header className={skin.header}><div><span className={skin.brand}>Probash Link</span>
      <h1>{text(language,['Workflow & Approval Center','কাজ ও অনুমোদন কেন্দ্র'])}</h1></div>
      <div className={skin.actions}><Link prefetch={false} href="/management/agencies/access-control">{text(language,['My workspaces','আমার কর্মক্ষেত্র'])}</Link>
        <button type="button" onClick={()=>setLanguage(language==='bn'?'en':'bn')}>{language==='bn'?'English':'বাংলা'}</button>
        <button type="button" onClick={refresh}>{text(language,['Refresh','রিফ্রেশ'])}</button></div></header>
    <section className={skin.scope} aria-label={text(language,['Workflow scope','কাজের পরিসর'])}>
      <label>{text(language,['Workspace role','কর্মক্ষেত্রের ভূমিকা'])}<select value={role} aria-label={text(language,['Workspace role','কর্মক্ষেত্রের ভূমিকা'])} onChange={e=>choose(e.target.value as TargetRole,'')}>
        {!role&&<option value="" disabled>{text(language,['Choose a role','ভূমিকা নির্বাচন করুন'])}</option>}
        {roles.map(v=><option key={v} value={v}>{name(v,language)}</option>)}</select></label>
      {master?<form className={skin.masterScope} onSubmit={e=>{e.preventDefault();choose('master_admin',draft.trim());}}>
        <label>{text(language,['Agency ID (blank for all)','এজেন্সি আইডি (সব দেখতে ফাঁকা রাখুন)'])}<input list="workflow-agencies" value={draft} maxLength={128} onChange={e=>setDraft(e.target.value)}/></label>
        <button type="submit">{text(language,['Apply agency','এজেন্সি নির্বাচন'])}</button></form>:role&&<label>{text(language,['Assigned agency','অর্পিত এজেন্সি'])}
          <select value={agency??''} aria-label={text(language,['Assigned agency','অর্পিত এজেন্সি'])} onChange={e=>choose(role,e.target.value)}>
            {!agency&&<option value="" disabled>{text(language,['Choose an agency','এজেন্সি বেছে নিন'])}</option>}
            {options.map(c=>c.agencyId&&<option key={c.agencyId} value={c.agencyId}>{c.agencyId}</option>)}</select></label>}
    </section>
    {role&&selectedChoice?<Queue key={JSON.stringify([userId,role,agency])} userId={userId} role={role} agency={agency}
      permissions={selectedChoice.permissions} language={language} revision={revision} refresh={refresh}/>:
      <p role="status">{text(language,['Select an authorized role and agency to view work.','কাজ দেখতে অনুমোদিত ভূমিকা ও এজেন্সি নির্বাচন করুন।'])}</p>}
  </main>;
}
