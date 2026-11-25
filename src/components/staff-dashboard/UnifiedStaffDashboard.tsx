'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {Activity, BarChart3, BookUser, ClipboardList, CircleDollarSign, FileCheck2, FileText, HeartPulse, IdCard, LayoutDashboard, Plane, Receipt, ScrollText, ShieldCheck, Stamp, Users, Wallet, Workflow} from 'lucide-react';
import EnterpriseShell from '@/components/enterprise-ui/EnterpriseShell';
import {createClient} from '@/utils/supabase/client';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import {RequestState} from '@/components/central-dashboard/CentralSections';
import {text} from '@/components/central-dashboard/central-ui';
import {useCentralData} from '@/components/central-dashboard/use-central-data';
import {sectionsFor,staffRoles,type StaffSection} from '@/lib/staff-dashboard/contract';
import {firstPage,readAssignments,roleLabels,sectionLabels,selectedGrant,type Choice} from './presentation';
import StaffWorkspace from './StaffWorkspace';
import {messages,type Outcome} from './StaffActions';
import base from '@/components/central-dashboard/central-dashboard.module.css';
import s from './staff-dashboard.module.css';

const sectionIcons:Record<StaffSection,typeof LayoutDashboard>={overview:LayoutDashboard,tasks:ClipboardList,activity:Activity,finance:CircleDollarSign,receipts:Receipt,
  payments:Wallet,financeReport:BarChart3,passport:IdCard,visa:Stamp,medical:HeartPulse,bmet:FileCheck2,flight:Plane,iqama:BookUser,documents:FileText,
  team:Users,teamTasks:ClipboardList,teamActivity:Activity,teamReport:BarChart3,applicants:Users};
type Props={selectedRole?:string;selectedAgency?:string;initialSection?:string};
export default function UnifiedStaffDashboard({selectedRole,selectedAgency,initialSection}:Props) {
  const {language}=useMasterLanguage();
  const [choice,setChoice]=useState<Choice>({role:selectedRole,agency:selectedAgency});
  const [section,setSection]=useState(initialSection??'overview');
  const [filter,setFilter]=useState(firstPage);
  const [revision,setRevision]=useState(0);
  const [notice,setNotice]=useState<{key:string;result:Outcome}|null>(null);
  const [signingOut,setSigningOut]=useState(false),[logoutError,setLogoutError]=useState(false);
  const denials=useRef(new Set<string>());
  const refresh=useCallback(()=>{denials.current.clear();setRevision(n=>n+1);},[]);
  const denied=useCallback((status:number,url:string)=>{
    const id=status+':'+url;
    if(!denials.current.has(id)){denials.current.add(id);setRevision(n=>n+1);}
  },[]);
  // Pin an unambiguous selection so a grant change never silently redirects an open workspace.
  const pin=useCallback((input:unknown)=>{
    const assignments=readAssignments(input);
    if(assignments)setChoice(prior=>{
      const {selected}=selectedGrant(assignments,prior);
      return selected&&(prior.role!==selected.role||prior.agency!==selected.agencyId)?{role:selected.role,agency:selected.agencyId}:prior;
    });
  },[]);
  const response=useCentralData('/api/staff-dashboard/context',revision,denied,pin);
  const assignments=response?.status===200?readAssignments(response.data):null;
  const userId=assignments?(response!.data as {userId:string}).userId:'';
  const {selected,matches}=selectedGrant(assignments??[],choice);
  const visible=selected?sectionsFor(selected.role,selected.permissions):[];
  const active=visible.find(v=>v===section);
  const selectedRoleValue=choice.role??selected?.role??'';
  const selectedAgencyValue=choice.agency??selected?.agencyId??'';
  const agencies=new Map((assignments??[]).filter(a=>!selectedRoleValue||a.role===selectedRoleValue).map(a=>[a.agencyId,a.name]));
  const roles=staffRoles.filter(r=>assignments?.some(a=>a.role===r));
  const scopeKey=selected?JSON.stringify([userId,selected.role,selected.agencyId,selected.permissions]):'';
  function navigate(next:Choice,nextSection:StaffSection='overview') {
    const current=selectedGrant(assignments??[],next).selected;
    const target=current?{role:current.role,agency:current.agencyId}:next;
    const url=new URL(window.location.href);
    if(target.role&&target.agency){url.searchParams.set('role',target.role);url.searchParams.set('agency',target.agency);}
    else{url.searchParams.delete('role');url.searchParams.delete('agency');}
    url.searchParams.set('section',nextSection);window.history.pushState(window.history.state,'',url);
    setChoice(target);setSection(nextSection);setFilter(firstPage);setNotice(null);
    if(current?.role!==selected?.role||current?.agencyId!==selected?.agencyId)refresh();
  }
  useEffect(()=>{
    function visibleCheck(){if(document.visibilityState==='visible')refresh();}
    function historyChange(){const p=new URL(window.location.href).searchParams;
      setChoice({role:p.get('role')??undefined,agency:p.get('agency')??undefined});
      setSection(p.get('section')??'overview');setFilter(firstPage);setNotice(null);refresh();}
    window.addEventListener('focus',visibleCheck);window.addEventListener('pageshow',visibleCheck);
    window.addEventListener('popstate',historyChange);document.addEventListener('visibilitychange',visibleCheck);
    const timer=window.setInterval(visibleCheck,60_000);
    return ()=>{window.removeEventListener('focus',visibleCheck);window.removeEventListener('pageshow',visibleCheck);
      window.removeEventListener('popstate',historyChange);document.removeEventListener('visibilitychange',visibleCheck);window.clearInterval(timer);};
  },[refresh]);
  async function signOut() {
    if(signingOut)return;
    setSigningOut(true);setLogoutError(false);
    try{const {auth}=await createClient();const {error}=await auth.signOut({scope:'local'});if(error)throw error;
      window.location.replace('/login');}catch{setLogoutError(true);setSigningOut(false);refresh();}
  }
  const navigation=selected?<nav aria-label={text(language,['Staff navigation','কর্মীর নেভিগেশন'])}>
    {visible.map(v=>{const Icon=sectionIcons[v]??LayoutDashboard;return <button type="button" key={v} aria-current={active===v?'page':undefined}
      onClick={()=>navigate({role:selected.role,agency:selected.agencyId},v)}><Icon size={17} aria-hidden="true"/>{text(language,sectionLabels[v])}</button>;})}</nav>:undefined;
  const links=selected?[
    ...(selected.permissions.includes('staff.task.view')?[{href:'/workflow-center?'+new URLSearchParams({role:selected.role,agency:selected.agencyId}),label:language==='bn'?'কাজ ও অনুমোদন':'Workflows & approvals',icon:<Workflow aria-hidden="true"/>}]:[]),
    ...(selected.permissions.includes('audit.view')?[{href:'/audit-center?'+new URLSearchParams({role:selected.role,agency:selected.agencyId}),label:language==='bn'?'অডিট কেন্দ্র':'Audit Center',icon:<ScrollText aria-hidden="true"/>}]:[]),
  ]:[];
  const picker=assignments&&assignments.length>0&&!signingOut?<section className={s.picker} aria-label={text(language,['Workspace selection','কর্মক্ষেত্র নির্বাচন'])}>
    <label>{text(language,['Staff role','কর্মীর ভূমিকা'])}<select value={roles.some(r=>r===selectedRoleValue)?selectedRoleValue:''}
      onChange={e=>navigate({role:e.target.value,agency:assignments.some(a=>a.role===e.target.value&&a.agencyId===selectedAgencyValue)?selectedAgencyValue:undefined})}>
      <option value="" disabled>{text(language,['Choose a role','ভূমিকা বেছে নিন'])}</option>
      {roles.map(r=><option value={r} key={r}>{text(language,roleLabels[r])}</option>)}</select></label>
    <label>{text(language,['Assigned agency','অর্পিত এজেন্সি'])}<select value={agencies.has(selectedAgencyValue)?selectedAgencyValue:''}
      onChange={e=>navigate({agency:e.target.value,role:roles.some(r=>r===selectedRoleValue)?selectedRoleValue:undefined})}>
      <option value="" disabled>{text(language,['Choose an agency','এজেন্সি বেছে নিন'])}</option>
      {[...agencies].map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></label>
    {selected&&<details className={base.permissions}><summary><ShieldCheck size={16} aria-hidden="true"/>
      {text(language,['Effective permissions','কার্যকর অনুমতি'])} ({selected.permissions.length})</summary>
      <ul>{selected.permissions.map(k=><li key={k}><code>{k}</code></li>)}</ul></details>}
  </section>:undefined;
  return <EnterpriseShell product="staff" title={text(language,['Staff Dashboard','কর্মী ড্যাশবোর্ড'])}
    caption={selected?selected.name+' · '+text(language,roleLabels[selected.role]):text(language,['Staff workspace','কর্মী কর্মক্ষেত্র'])}
    navigation={navigation} links={links} context={picker} onRefresh={refresh} onSignOut={signOut} signingOut={signingOut}
    notice={logoutError&&<p role="alert" className={base.notice}>{text(language,['Sign-out could not be confirmed. Try again.','সাইন আউট নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।'])}</p>}>
    {signingOut||!response?<RequestState language={language} state="loading"/>:!assignments?<RequestState language={language}
      state={response.status===401?'signedOut':[403,409].includes(response.status)?'denied':'unavailable'} retry={refresh}/>:
      !assignments.length?<RequestState language={language} state="unassigned"/>:
        !selected?(matches.length?<p className={base.notice} role="status">{text(language,['Select a role and agency to open your workspace.','কর্মক্ষেত্র খুলতে ভূমিকা ও এজেন্সি নির্বাচন করুন।'])}</p>:
          <RequestState language={language} state="denied"/>):
          <div className={base.workspace}>
          <div className={base.content}>{active?<><header className={base.sectionHead}><div><p>{selected.name} · {text(language,roleLabels[selected.role])}</p>
            <h2>{text(language,sectionLabels[active])}</h2></div></header>
            {notice?.key===scopeKey+active&&<p className={base.notice} role="status">{text(language,messages[notice.result])}</p>}
            <StaffWorkspace key={scopeKey+active} userId={userId} assignment={selected} section={active} filter={filter} apply={setFilter}
              language={language} revision={revision} denied={denied} refresh={refresh} done={result=>{
                setNotice({key:scopeKey+active,result});refresh();
              }}/></>:<RequestState language={language} state="denied"/>}</div></div>}
  </EnterpriseShell>;
}
