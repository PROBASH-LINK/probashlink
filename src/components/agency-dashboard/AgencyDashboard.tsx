'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {Activity, BriefcaseBusiness, Building2, CircleDollarSign, ClipboardList, Globe2, LayoutDashboard, MessagesSquare, RefreshCw, ShieldCheck, UsersRound} from 'lucide-react';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {text} from '@/components/central-dashboard/central-ui';
import {useCentralData} from '@/components/central-dashboard/use-central-data';
import {createClient} from '@/utils/supabase/client';
import AgencyWorkspace,{firstSelection} from './AgencyWorkspace';
import {Keys, results, type MutationResult} from './AgencyControls';
import {areas, isArea, readContext, sources, type Area} from './presentation';
import base from '@/components/central-dashboard/central-dashboard.module.css';
import s from './agency-dashboard.module.css';

const icons={overview:LayoutDashboard,staff:UsersRound,recruitment:BriefcaseBusiness,finance:CircleDollarSign,tasks:ClipboardList,
  communications:MessagesSquare,reports:Activity,settings:Building2};
export default function AgencyDashboard({selectedAgency,initialSection}:{selectedAgency?:string;initialSection?:string}) {
  const {language,setLanguage}=useMasterLanguage();
  const [requested,setRequested]=useState(selectedAgency);
  const [section,setSection]=useState(initialSection??'overview');
  const [selection,setSelection]=useState(firstSelection);
  const [revision,setRevision]=useState(0);
  const [outcome,setOutcome]=useState<{agencyId:string;section:string;result:MutationResult}|null>(null);
  const [leaving,setLeaving]=useState(false),[logoutFailed,setLogoutFailed]=useState(false);
  const observed=useRef(new Set<string>());
  const refresh=useCallback(()=>{observed.current.clear();setRevision(v=>v+1);},[]);
  const denied=useCallback((status:number,url:string)=>{
    const key=status+':'+url;
    if(!observed.current.has(key)){observed.current.add(key);setRevision(v=>v+1);}
  },[]);
  const context=useCentralData('/api/agency-admin/context',revision,denied);
  const rows=context?.status===200?readContext(context.data):null;
  const assigned=rows?.[0];
  const selected=assigned&&(requested===undefined||requested===assigned.agencyId)?assigned:null;
  const visible=selected?(Object.keys(areas) as Area[]).filter(k=>sources(k,selected.permissions).length>0):[];
  const area=isArea(section)&&visible.includes(section)?section:null;
  function navigate(next:Area) {
    if(!selected||!visible.includes(next))return;
    const url=new URL(window.location.href);url.searchParams.set('section',next);url.searchParams.set('agency',selected.agencyId);
    window.history.pushState(window.history.state,'',url);
    setRequested(selected.agencyId);setSection(next);setSelection(firstSelection);setOutcome(null);
  }
  useEffect(()=>{
    function visibleCheck(){if(document.visibilityState==='visible')refresh();}
    function historyChange(){const p=new URL(window.location.href).searchParams;
      setSection(p.get('section')??'overview');setRequested(p.get('agency')??undefined);setSelection(firstSelection);setOutcome(null);refresh();}
    window.addEventListener('focus',visibleCheck);window.addEventListener('pageshow',visibleCheck);
    window.addEventListener('popstate',historyChange);document.addEventListener('visibilitychange',visibleCheck);
    const timer=window.setInterval(visibleCheck,60_000);
    return ()=>{window.removeEventListener('focus',visibleCheck);window.removeEventListener('pageshow',visibleCheck);
      window.removeEventListener('popstate',historyChange);document.removeEventListener('visibilitychange',visibleCheck);window.clearInterval(timer);};
  },[refresh]);
  async function logout(){
    if(leaving)return;setLeaving(true);setLogoutFailed(false);
    try{const client=await createClient();const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;
      window.location.replace('/login');}catch{setLeaving(false);setLogoutFailed(true);refresh();}
  }
  return <main className={base.main} data-natural-case lang={language}>
    <header className={base.top}><div className={base.title}><span className={base.brand}>Probash Link</span>
      <h1>{text(language,['Agency Admin','এজেন্সি অ্যাডমিন'])}</h1></div>
      <div className={base.tools}><button type="button" aria-label={text(language,['Change language','ভাষা পরিবর্তন'])}
        onClick={()=>setLanguage(language==='bn'?'en':'bn')}><Globe2 size={17} aria-hidden="true"/>{language==='bn'?'English':'বাংলা'}</button>
      <button type="button" onClick={refresh}><RefreshCw size={17} aria-hidden="true"/>{text(language,['Refresh','রিফ্রেশ'])}</button>
      <button type="button" onClick={logout} disabled={leaving}>{text(language,['Sign out','সাইন আউট'])}</button></div></header>
    {logoutFailed&&<p className={base.notice} role="alert">{text(language,['Sign-out could not be confirmed. Try again.','সাইন আউট নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।'])}</p>}
    {!context||leaving?<RequestState state="loading" language={language}/>:!rows?<RequestState language={language}
      state={context.status===401?'signedOut':[403,409].includes(context.status)?'denied':'unavailable'} retry={refresh}/>:
      !selected?<RequestState state={assigned?'denied':'unassigned'} language={language}/>:<>
        <div className={base.switcher}><div className={s.identity}>
          <span className={base.brand}>{text(language,['Assigned agency','অর্পিত এজেন্সি'])}</span><strong>{selected.name}</strong></div>
          <details className={base.permissions}><summary><ShieldCheck size={17} aria-hidden="true"/>{text(language,['Effective permissions','কার্যকর অনুমতি'])} ({selected.permissions.length})</summary>
            <Keys values={selected.permissions} language={language}/></details></div>
        <div className={base.workspace}><nav className={base.navigation} aria-label={text(language,['Agency navigation','এজেন্সি নেভিগেশন'])}>
          {visible.map(k=>{const Icon=icons[k];return <button type="button" key={k} aria-current={k===area?'page':undefined}
            onClick={()=>navigate(k)}><Icon size={17} aria-hidden="true"/>{text(language,areas[k])}</button>;})}{selected.permissions.includes('staff.task.view')&&<a className={base.auditLink} href={'/workflow-center?'+new URLSearchParams({role:'agency_admin',agency:selected.agencyId})}>{language==='bn'?'কাজ ও অনুমোদন':'Workflows & approvals'}</a>}{selected.permissions.includes('audit.view')&&<a className={base.auditLink} href={'/audit-center?'+new URLSearchParams({role:'agency_admin',agency:selected.agencyId})}>{language==='bn'?'অডিট কেন্দ্র':'Audit Center'}</a>}</nav>
          <div className={base.content}>{area?<><header className={base.sectionHead}><h2>{text(language,areas[area])}</h2></header>
            {outcome?.agencyId===selected.agencyId&&outcome.section===area&&<p className={base.notice} role="status">{text(language,results[outcome.result])}</p>}
            <AgencyWorkspace key={selected.agencyId+':'+area} area={area} assignment={selected} language={language} revision={revision}
              denied={denied} refresh={refresh} selection={selection} change={setSelection}
              done={result=>{setOutcome({agencyId:selected.agencyId,section:area,result});refresh();}}/></>:
            <RequestState state="denied" language={language}/>}</div></div>
      </>}
  </main>;
}
