'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowLeftRight, BriefcaseBusiness, CircleDollarSign, ClipboardList, Globe2, History, LayoutDashboard, RefreshCw, ShieldCheck, UsersRound} from 'lucide-react';
import {createClient} from '@/utils/supabase/client';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import type {CentralAssignment} from '@/lib/central-dashboard/data-contract';
import {assignmentsFrom, availableSections, sections, text, type Language, type Section} from './central-ui';
import {useCentralData} from './use-central-data';
import {AgencyComparison, AgencySection, initialFilter, RequestState, taskMessages, type TaskResult, type RecordFilter} from './CentralSections';
import s from './central-dashboard.module.css';

const icons = {overview:LayoutDashboard,staff:UsersRound,tasks:ClipboardList,recruitment:BriefcaseBusiness,
  finance:CircleDollarSign,audit:History,compare:ArrowLeftRight};

function Workspace({assignment, assignments, language, revision, denied, refresh, choice, choose, filter, apply, done}: {
  assignment:CentralAssignment; assignments:CentralAssignment[]; language:Language; revision:number;
  denied:(status:number,key:string)=>void; refresh:()=>void; choice:Section; choose:(s:Section)=>void;
  filter:RecordFilter; apply:(next:RecordFilter)=>void; done:(outcome:TaskResult)=>void;
}) {
  const visible = availableSections(assignment,assignments);
  const section = visible.includes(choice) ? choice : 'overview';
  return <div className={s.workspace}>
    <nav className={s.navigation} aria-label={text(language,['Agency navigation','এজেন্সি নেভিগেশন'])}>
      {visible.map(key => {
        const Icon = icons[key];
        return <button type="button" key={key} aria-current={section === key ? 'page' : undefined}
          onClick={() => choose(key)}><Icon aria-hidden="true" size={17}/>{text(language,sections[key])}</button>;
      })}
      {assignment.permissions.includes('staff.task.view')&&<a className={s.auditLink} href={'/workflow-center?'+new URLSearchParams({role:'central_admin',agency:assignment.agencyId})}>{language==='bn'?'কাজ ও অনুমোদন':'Workflows & approvals'}</a>}{assignment.permissions.includes('audit.view')&&<a className={s.auditLink} href={'/audit-center?'+new URLSearchParams({role:'central_admin',agency:assignment.agencyId})}>{language==='bn'?'অডিট কেন্দ্র':'Audit Center'}</a>}
    </nav>
    <div className={s.content}>
      <header className={s.sectionHead}><div><p>{assignment.name}</p><h2>{text(language,sections[section])}</h2></div>
        <details className={s.permissions}><summary><ShieldCheck aria-hidden="true" size={16}/>
          {text(language,['Permissions','অনুমতি'])} ({assignment.permissions.length})</summary>
          <div>{assignment.permissions.length ? <ul>{assignment.permissions.map(permission => <li key={permission}><code>{permission}</code></li>)}</ul> :
            <p>{text(language,['No action permissions granted for this agency.','এই এজেন্সিতে কোনো কাজের অনুমতি দেওয়া হয়নি।'])}</p>}</div>
        </details>
      </header>
      {section === 'compare' ? <AgencyComparison assignments={assignments} language={language} revision={revision} denied={denied}/> :
        <AgencySection key={section} assignment={assignment} section={section} done={done} filter={section===choice?filter:initialFilter} apply={apply} language={language} revision={revision} denied={denied} refresh={refresh}/>}
    </div>
  </div>;
}

export default function CentralDashboard({selectedAgency}: {selectedAgency?:string}) {
  const {language,setLanguage} = useMasterLanguage();
  const [selection,setSelection] = useState<string | undefined>(selectedAgency);
  const [outcome,setOutcome] = useState<{agencyId:string; result:TaskResult}|null>(null);
  const [signingOut,setSigningOut] = useState(false);
  const [logoutFailed,setLogoutFailed] = useState(false);
  const [choice,setChoice] = useState<Section>('overview');
  const [filter,setFilter] = useState<RecordFilter>(initialFilter);
  function choose(section:Section) {setOutcome(null);setChoice(section);setFilter(initialFilter);}
  const [revision,setRevision] = useState(0);
  const seenDenials = useRef(new Set<string>());
  const refresh = useCallback(() => {seenDenials.current.clear();setRevision(current => current+1);}, []);
  const denied = useCallback((status:number,reason:string) => {
    const key = status+':'+reason;
    if (seenDenials.current.has(key)) return;
    seenDenials.current.add(key);setRevision(current => current+1);
  }, []);
  useEffect(() => {
    function onVisible() { if (document.visibilityState === 'visible') refresh(); }
    function onHistory() {
      choose('overview');
      setSelection(new URL(window.location.href).searchParams.get('agency') ?? undefined);
      refresh();
    }
    window.addEventListener('focus',onVisible); window.addEventListener('pageshow',onVisible);
    window.addEventListener('popstate',onHistory); document.addEventListener('visibilitychange',onVisible);
    const timer = window.setInterval(onVisible,60_000);
    return () => {window.removeEventListener('focus',onVisible);window.removeEventListener('pageshow',onVisible);
      window.removeEventListener('popstate',onHistory);document.removeEventListener('visibilitychange',onVisible);window.clearInterval(timer);};
  },[refresh]);
  const pinFirst = useCallback((value:unknown) => {
    const first = assignmentsFrom(value)?.[0]; if (first) setSelection(current => current ?? first.agencyId);
  },[]);
  const response = useCentralData('/api/central/assignments',revision,denied,pinFirst);
  const assignments = response?.status === 200 ? assignmentsFrom(response.data) : null;
  const selected = assignments?.find(item => item.agencyId === selection) ?? (selection === undefined ? assignments?.[0] : undefined);
  async function signOut() {
    if (signingOut) return;
    setSigningOut(true); setLogoutFailed(false);
    try {
      const client = await createClient();
      const {error} = await client.auth.signOut({scope:'local'});
      if (error) throw error;
      window.location.replace('/login');
    } catch {
      setLogoutFailed(true); setSigningOut(false); refresh();
    }
  }
  function select(agencyId:string) {
    if (!assignments?.some(assignment => assignment.agencyId === agencyId)) return;
    const url = new URL(window.location.href); url.searchParams.set('agency',agencyId);
    window.history.replaceState(window.history.state,'',url);
    choose('overview');setSelection(agencyId);
    refresh();
  }
  return <main className={s.main} lang={language} data-natural-case>
    <header className={s.top}><div className={s.title}><span className={s.brand}>Probash Link</span>
      <h1>{text(language,['Central Admin','সেন্ট্রাল অ্যাডমিন'])}</h1></div>
      <div className={s.tools}><button type="button" aria-label={text(language,['Change language','ভাষা পরিবর্তন'])}
        onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}><Globe2 size={17} aria-hidden="true"/>{language === 'bn' ? 'English' : 'বাংলা'}</button>
        <button type="button" onClick={refresh}><RefreshCw size={16} aria-hidden="true"/>{text(language,['Refresh','রিফ্রেশ'])}</button><button type="button" disabled={signingOut} onClick={signOut}>{text(language,['Sign out','সাইন আউট'])}</button></div>
    </header>
    {logoutFailed && <p className={s.notice} role="alert">{text(language,['Sign-out could not be confirmed. Please try again.','সাইন আউট নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।'])}</p>}
    {signingOut || !response ? <RequestState language={language} state="loading"/> : !assignments ?
      <RequestState language={language} state={response.status === 401 ? 'signedOut' : response.status === 403 ? 'denied' : 'unavailable'} retry={refresh}/> :
      <><section className={s.switcher} aria-label={text(language,['Agency selection','এজেন্সি নির্বাচন'])}>
        <div><label htmlFor="central-agency">{text(language,['Assigned agency','অর্পিত এজেন্সি'])}</label>
          {assignments.length > 0 && <select id="central-agency" value={selected?.agencyId ?? ''} onChange={event => select(event.target.value)}>
            {!selected && <option value="" disabled>{text(language,['Select an assigned agency','অর্পিত এজেন্সি নির্বাচন করুন'])}</option>}
            {assignments.map(a => <option key={a.agencyId} value={a.agencyId}>{a.name}</option>)}
          </select>}</div>
        <div className={s.assignmentStatus}><strong>{assignments.length} / 3</strong><span>{text(language,['active assignments','সক্রিয় বরাদ্দ'])}</span>
          {selected && <span>{selected.state === 'active' ? text(language,['Agency access activated','এজেন্সির প্রবেশাধিকার সক্রিয়']) :
            text(language,['Existing grant rules','বিদ্যমান অনুমতির নিয়ম'])}</span>}</div>
      </section>
      {outcome && outcome.agencyId===selected?.agencyId && <p className={s.notice} role="status">{text(language,taskMessages[outcome.result])}</p>}
      {selected ? <Workspace key={selected.agencyId} assignment={selected} assignments={assignments} choice={choice} choose={choose} filter={filter} apply={setFilter} done={message=>{setOutcome({agencyId:selected.agencyId,result:message});refresh();}} language={language} revision={revision} denied={denied} refresh={refresh}/> :
        <RequestState language={language} state={assignments.length ? 'revoked' : 'unassigned'}/>}</>}
  </main>;
}
