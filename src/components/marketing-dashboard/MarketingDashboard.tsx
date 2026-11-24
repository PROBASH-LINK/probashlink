'use client';

import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Activity,ChartColumn,ClipboardList,Globe2,Inbox,LayoutDashboard,MailOpen,Megaphone,RefreshCw,ShieldCheck,UsersRound} from 'lucide-react';
import {createClient} from '@/utils/supabase/client';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {useCentralData} from '@/components/central-dashboard/use-central-data';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {sectionsFor,type MarketingSection} from '@/lib/marketing-dashboard/contract';
import {messages,type Outcome} from '@/components/staff-dashboard/StaffActions';
import {copy,firstPage,headings,readContext} from './presentation';
import MarketingWorkspace from './MarketingWorkspace';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import s from './marketing-dashboard.module.css';

const icons={overview:LayoutDashboard,leads:UsersRound,adLeads:Megaphone,inquiries:MailOpen,campaigns:Megaphone,inbox:Inbox,tasks:ClipboardList,reports:ChartColumn,activity:Activity};
export default function MarketingDashboard({selectedAgency,initialSection,medicalPreview}:{selectedAgency?:string;initialSection?:string;medicalPreview?:boolean}) {
  const {language,setLanguage}=useMasterLanguage();
  const [agency,setAgency]=useState(selectedAgency),[section,setSection]=useState(initialSection??'overview');
  const [filter,setFilter]=useState(firstPage),[revision,setRevision]=useState(0);
  const [notice,setNotice]=useState<{scope:string;outcome:Outcome}|null>(null);
  const [leaving,setLeaving]=useState(false),[logoutFailed,setLogoutFailed]=useState(false);
  const denials=useRef(new Set<string>());
  const refresh=useCallback(()=>{denials.current.clear();setRevision(v=>v+1);},[]);
  const denied=useCallback((status:number,url:string)=>{const k=status+':'+url;
    if(!denials.current.has(k)){denials.current.add(k);setRevision(v=>v+1);}},[]);
  const pin=useCallback((raw:unknown)=>{const rows=readContext(raw)?.assignments;
    if(rows?.length===1)setAgency(previous=>previous??rows[0].agencyId);},[]);
  const response=useCentralData('/api/marketing-dashboard/context',revision,denied,pin);
  const context=response?.status===200?readContext(response.data):null;
  const assignments=context?.assignments??[];
  const selected=assignments.find(a=>a.agencyId===agency)??(agency===undefined&&assignments.length===1?assignments[0]:null);
  const sections=selected?sectionsFor(selected.permissions):[],active=sections.find(v=>v===section);
  const scope=context&&selected?JSON.stringify([context.userId,selected.agencyId,selected.permissions,active]):'';
  function navigate(agencyId:string,next:MarketingSection){
    if(!assignments.some(a=>a.agencyId===agencyId))return;
    const url=new URL(window.location.href);url.searchParams.set('agency',agencyId);url.searchParams.set('section',next);
    window.history.pushState(window.history.state,'',url);setAgency(agencyId);setSection(next);setFilter(firstPage);setNotice(null);
    if(selected?.agencyId!==agencyId)refresh();
  }
  useEffect(()=>{
    function visible(){if(document.visibilityState==='visible')refresh();}
    function history(){const p=new URL(window.location.href).searchParams;setAgency(p.get('agency')??undefined);
      setSection(p.get('section')??'overview');setFilter(firstPage);setNotice(null);refresh();}
    window.addEventListener('focus',visible);window.addEventListener('pageshow',visible);window.addEventListener('popstate',history);
    document.addEventListener('visibilitychange',visible);const timer=window.setInterval(visible,60000);
    return ()=>{window.removeEventListener('focus',visible);window.removeEventListener('pageshow',visible);window.removeEventListener('popstate',history);
      document.removeEventListener('visibilitychange',visible);window.clearInterval(timer);};
  },[refresh]);
  async function logout(){
    if(leaving)return;
    setLeaving(true);setLogoutFailed(false);
    try{const {auth}=await createClient();const {error}=await auth.signOut({scope:'local'});if(error)throw error;
      window.location.replace('/login');}catch{setLeaving(false);setLogoutFailed(true);refresh();}
  }
  return <main className={b.main} lang={language} data-natural-case>
    <header className={b.top}><div className={b.title}><span className={b.brand}>Probash Link</span><h1>{copy(language,['Marketing Dashboard','মার্কেটিং ড্যাশবোর্ড'])}</h1></div>
      <div className={b.tools}>{medicalPreview&&<Link href="/marketing-dashboard/medical" prefetch={false}>{copy(language,['Medical marketing','মেডিকেল মার্কেটিং'])}</Link>}<button type="button" aria-label={copy(language,['Change language','ভাষা পরিবর্তন'])}
        onClick={()=>setLanguage(language==='bn'?'en':'bn')}><Globe2 size={17} aria-hidden="true"/>{language==='bn'?'English':'বাংলা'}</button>
        <button type="button" onClick={refresh}><RefreshCw size={16} aria-hidden="true"/>{copy(language,['Refresh','রিফ্রেশ'])}</button>
        <button type="button" onClick={logout} disabled={leaving}>{copy(language,['Sign out','সাইন আউট'])}</button></div></header>
    {logoutFailed&&<p className={b.notice} role="alert">{copy(language,['Sign-out could not be confirmed. Try again.','সাইন আউট নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।'])}</p>}
    {!response||leaving?<RequestState language={language} state="loading"/>:!context?<RequestState state={response.status===401?'signedOut':[403,409].includes(response.status)?'denied':'unavailable'} language={language} retry={refresh}/>:
      !assignments.length?<RequestState state="unassigned" language={language}/>:<>
        <section className={b.switcher}><div><label htmlFor="marketing-agency">{copy(language,['Assigned agency','অর্পিত এজেন্সি'])}</label>
          <select id="marketing-agency" value={selected?.agencyId??''} onChange={e=>navigate(e.target.value,'overview')}>
            {!selected&&<option value="" disabled>{copy(language,['Choose an agency','এজেন্সি বেছে নিন'])}</option>}
            {assignments.map(a=><option value={a.agencyId} key={a.agencyId}>{a.name}</option>)}</select></div>
          <Link prefetch={false} className={s.workspaces} href="/management/agencies/access-control">{copy(language,['My workspaces','আমার কর্মক্ষেত্র'])}</Link>
          {selected&&<details className={b.permissions}><summary><ShieldCheck size={16} aria-hidden="true"/>{copy(language,['Effective permissions','কার্যকর অনুমতি'])} ({selected.permissions.length})</summary>
            <ul>{selected.permissions.map(k=><li key={k}><code>{k}</code></li>)}</ul></details>}</section>
        {!selected?(agency!==undefined?<RequestState state="denied" language={language}/>:<p className={b.notice} role="status">{copy(language,['Select an assigned agency to open your workspace.','কর্মক্ষেত্র খুলতে অর্পিত এজেন্সি নির্বাচন করুন।'])}</p>):
          <div className={b.workspace}><nav className={b.navigation} aria-label={copy(language,['Marketing navigation','মার্কেটিং নেভিগেশন'])}>
            {sections.map(v=>{const Icon=icons[v];return <button type="button" key={v} aria-current={v===active?'page':undefined} onClick={()=>navigate(selected.agencyId,v)}>
              <Icon size={17} aria-hidden="true"/>{copy(language,headings[v])}</button>;})}{selected.permissions.includes('staff.task.view')&&<a className={b.auditLink} href={'/workflow-center?'+new URLSearchParams({role:'marketing_staff',agency:selected.agencyId})}>{language==='bn'?'কাজ ও অনুমোদন':'Workflows & approvals'}</a>}{selected.permissions.includes('audit.view')&&<a className={b.auditLink} href={'/audit-center?'+new URLSearchParams({role:'marketing_staff',agency:selected.agencyId})}>{language==='bn'?'অডিট কেন্দ্র':'Audit Center'}</a>}</nav>
            <div className={b.content}>{active?<><header className={b.sectionHead}><div><p>{selected.name} · {copy(language,['Marketing Staff','মার্কেটিং কর্মী'])}</p><h2>{copy(language,headings[active])}</h2></div></header>
              {notice?.scope===scope&&<p className={b.notice} role="status">{copy(language,messages[notice.outcome])}</p>}
              <MarketingWorkspace key={scope} assignment={selected} userId={context.userId} section={active} language={language} revision={revision}
                filter={filter} apply={setFilter} denied={denied} refresh={refresh} done={outcome=>{setNotice({scope,outcome});refresh();}}/>
            </>:<RequestState state="denied" language={language}/>}</div></div>}
      </>}
  </main>;
}
