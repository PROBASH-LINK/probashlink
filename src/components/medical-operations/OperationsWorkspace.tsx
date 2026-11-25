'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {Activity, ArrowUpRight, BarChart3, BriefcaseMedical, ChartNoAxesCombined, ClipboardCheck, Clock3, LayoutDashboard, LifeBuoy, ReceiptText, RefreshCw, Settings2, ShieldAlert, UsersRound, Workflow} from 'lucide-react';
import {WorkspaceMasthead} from './WorkspaceMasthead';
import WorkspaceRail from './WorkspaceRail';
import panels from './workspace-panels.module.css';
import {managerOperationsPath,masterOperationsPath,operationsApi,operationsViews,type OperationsPageView} from '@/lib/medical/operations-preview';
import type {OperationsView,OperationsRole,BackupScope} from '@/lib/medical/operations-types';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import s from './operations.module.css';
import {Alerts,Audit,Automation,Cases,Configuration} from './OperationsCases';
import {Partners,Reports,SourceAutomation,type OperationsReportProjection} from './OperationsReports';

type Session={role:OperationsRole;nomination:string|null;scope:BackupScope|null};
type Data={workspace:OperationsView;report:OperationsReportProjection|null};
const primary=['today','orders','review','exceptions','finance'] as const;
const master=['executive','configuration'] as const;
const viewIcons = {
  today: Activity, orders: BriefcaseMedical, review: ClipboardCheck, exceptions: ShieldAlert,
  finance: ReceiptText, complaints: LifeBuoy, partners: UsersRound, marketing: BarChart3,
  automation: Workflow, audit: Clock3, executive: ChartNoAxesCombined, configuration: Settings2,
} as const;

const roleLabel={manager:'মেডিকেল ম্যানেজার',master:'Master পর্যবেক্ষণ',backup:'সীমিত ব্যাকআপ'};
const messages:Record<string,string>={
  source_evidence_required:'উৎসে সমাধানের প্রমাণ এখনও পাওয়া যায়নি। আগে সংশ্লিষ্ট কাজটি যাচাই করুন।',
  delegation_required:'এই কাজের জন্য সক্রিয় ব্যাকআপ অনুমতি প্রয়োজন।',
  primary_manager_active:'একজন প্রধান ম্যানেজারের লোকাল সেশন ইতিমধ্যে সক্রিয়।',
  separate_session_required:'ভূমিকা বদলানোর আগে সক্রিয় লোকাল সেশন শেষ করুন।',
};
class OperationsRequestError extends Error{
  constructor(readonly status:number,readonly code:string){super(code);}
}
async function request<T>(view:string,body?:Record<string,unknown>):Promise<T>{
  const response=await fetch(operationsApi+(body?'':'?view='+encodeURIComponent(view)),{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
    ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),
  });
  if(!response.ok){
    const error=await response.json().catch(()=>({error:''}));
    throw new OperationsRequestError(response.status,typeof error?.error==='string'?error.error:'');
  }
  return response.json();
}
function href(view:OperationsPageView){
  if(view==='executive')return masterOperationsPath;
  if(view==='configuration')return masterOperationsPath+'/configuration';
  return managerOperationsPath+(view==='today'?'':'/'+view);
}
function ViewLink({target,current}:{target:OperationsPageView;current?:OperationsPageView}){
  const Icon=viewIcons[target];
  return <Link href={href(target)} title={operationsViews[target]} prefetch={false} className={s.navLink} aria-current={current===target?'page':undefined}>
    <Icon size={18} aria-hidden="true"/>{operationsViews[target]}
  </Link>;
}
function Details({view}:{view:OperationsPageView}){
  if(view==='review')return <section className={s.group}><h3>বিদ্যমান যাচাইয়ের কাজ</h3><div className={s.buttons}>
    <Link className={s.navLink} href="/medical/partners/manager" prefetch={false}>পার্টনার আবেদন পর্যালোচনা</Link>
    <Link className={s.navLink} href="/medical/partners/manager/documents" prefetch={false}>নথি যাচাই ও সংশোধন</Link>
    <Link className={s.navLink} href="/medical/partners/manager/assignments" prefetch={false}>বরাদ্দ ও পুনর্বিন্যাস</Link>
    <Link className={s.navLink} href="/workflow-center" prefetch={false}>বিদ্যমান Workflow ও Approval Center</Link>
    <ViewLink target="exceptions"/><ViewLink target="audit"/>
  </div></section>;
  if(view==='complaints')return <section className={s.group}>
    <h3>পরিচয়-যাচাইকৃত অভিযোগের কাজ</h3>
    <p>দায়িত্ব, উত্তর ও গ্রাহক নিশ্চিতকরণ বিদ্যমান অভিযোগের প্রবাহে নথিভুক্ত হয়।</p>
    <Link className={s.navLink} href="/marketing-dashboard/medical/complaints" prefetch={false}>বিদ্যমান অভিযোগ ও এসকেলেশন খুলুন</Link>
    <ViewLink target="exceptions"/>
  </section>;
  const links:Partial<Record<OperationsPageView,OperationsPageView[]>>={
    today:['automation','audit'],orders:['partners'],exceptions:['complaints','automation'],finance:['marketing','audit'],
    executive:['exceptions','automation','configuration','audit'],
  };
  const targets=links[view];
  return targets?<div className={s.buttons}>{targets.map(target=><ViewLink key={target} target={target}/>)}</div>:null;
}

export default function OperationsWorkspace({view,mode}:{view:OperationsPageView;mode:'manager'|'master'}){
  const [session,setSession]=useState<Session|null>(null);
  const [data,setData]=useState<Data|null>(null);
  const [login,setLogin]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [problem,setProblem]=useState('');
  const lifecycle=useRef({epoch:0,locked:false});
  const keys=useRef(new Map<string,string>());
  const failed=useCallback((error:unknown)=>{
    if(error instanceof OperationsRequestError){
      if(error.status===401){setData(null);setSession(null);setLogin(true);return;}
      if(error.status===403)setData(null);
      setProblem(messages[error.code]??(error.status===403?'এই কাজের অনুমতি নেই।':
        error.status===409?'রেকর্ডের বর্তমান অবস্থা মিলিয়ে আবার চেষ্টা করুন।':
        error.status===400?'নির্বাচিত তথ্য যাচাই করুন।':'লোকাল তথ্য পাওয়া যায়নি।'));
    }else setProblem('লোকাল তথ্য পাওয়া যায়নি।');
  },[]);
  const load=useCallback(async (epoch:number)=>{
    const session=await request<Session>('session');
    if(lifecycle.current.epoch!==epoch)return;
    setLogin(false);setSession(session);
    if(session.role==='backup'&&!session.scope){setData(null);return;}
    const data=await request<Data>(view);
    if(lifecycle.current.epoch===epoch)setData(data);
  },[view]);
  const refresh=useCallback(async ()=>{
    const epoch=++lifecycle.current.epoch;
    setBusy(true);setNotice('');setProblem('');
    try{await load(epoch);}catch(error){if(lifecycle.current.epoch===epoch)failed(error);}
    finally{if(lifecycle.current.epoch===epoch)setBusy(false);}
  },[load,failed]);
  useEffect(()=>{
    const state=lifecycle.current;
    const start=window.setTimeout(()=>void refresh(),0);
    const recheck=()=>{
      state.epoch++;setData(null);setSession(null);setLogin(false);
      if(!document.hidden)void refresh();
    };
    document.addEventListener('visibilitychange',recheck);
    return ()=>{state.epoch++;window.clearTimeout(start);document.removeEventListener('visibilitychange',recheck);};
  },[refresh]);
  async function run(body:Record<string,unknown>,signature?:string){
    const state=lifecycle.current;
    if(state.locked||document.hidden)return;
    state.locked=true;const epoch=++state.epoch;
    setBusy(true);setNotice('');setProblem('');
    try{
      await request(view,body);
      if(state.epoch!==epoch)return;
      if(signature)keys.current.delete(signature);
      if(body.action==='end'){setData(null);setSession(null);setLogin(true);keys.current.clear();}
      else{
        await load(epoch);
        if(state.epoch===epoch)setNotice('লোকাল রেকর্ড হালনাগাদ হয়েছে।');
      }
    }catch(error){if(state.epoch===epoch)failed(error);}
    finally{state.locked=false;if(state.epoch===epoch)setBusy(false);}
  }
  function send(input:Record<string,unknown>){
    const signature=JSON.stringify([view,input]),key=keys.current.get(signature)??crypto.randomUUID();
    keys.current.set(signature,key);
    void run({view,command:{...input,key}},signature);
  }
  function enter(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const code=event.currentTarget.elements.namedItem('code');
    if(!(code instanceof HTMLInputElement))return;
    const value=code.value;code.value='';
    void run({action:'start',code:value});
  }
  const SectionIcon=viewIcons[view];
  let mainNav: readonly OperationsPageView[]=mode==='master'?master:primary;
  if(session?.role==='backup'){
    const delegated: Record<BackupScope, readonly OperationsPageView[]>={work:['today','automation'],exceptions:['exceptions']};
    mainNav=session.scope?delegated[session.scope]:[];
  }
  const {workspace,report}=data??{};
  return <main className={[b.main,d.dashboard,s.workspace,panels.workspace].join(' ')} lang="bn" data-natural-case data-medical-ui>
    <a className={d.skip} href="#medical-workspace-content">সরাসরি কাজের অংশে যান</a>
    <WorkspaceMasthead context={mode==='master'?'master':'operations'}
      scope="লোকাল প্রিভিউ · কৃত্রিম কার্যক্রমের প্রমাণ" role={session && roleLabel[session.role]}
      actions={<>
        <Link href={mode==='master'?'/admin':'/medical'} prefetch={false}>
          <LayoutDashboard size={17} aria-hidden="true"/>মূল ড্যাশবোর্ড<ArrowUpRight size={15} aria-hidden="true"/>
        </Link>
        {session&&<button disabled={busy} onClick={()=>void run({action:'end'})}>লোকাল সেশন শেষ করুন</button>}
      </>}
    />
    <div className={[b.workspace,d.layout,!mainNav.length?panels.noRail:''].join(' ')}>
      {mainNav.length>0&&<WorkspaceRail label="মেডিকেল ব্যবস্থাপনা নেভিগেশন">
        {mainNav.map(target=><ViewLink key={target} target={target} current={view}/>)}
      </WorkspaceRail>}
      <section id="medical-workspace-content" className={[b.content,d.content,panels.panel].join(' ')} tabIndex={-1} aria-labelledby="ops-section">
        <div className={b.sectionHead+' '+d.sectionTitle}><h2 id="ops-section" className={panels.sectionName}><SectionIcon size={23} className={panels.sectionIcon} aria-hidden="true"/>{operationsViews[view]}</h2>
          <button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16} aria-hidden="true"/>হালনাগাদ দেখুন</button></div>
        <div className={b.sectionBody}>
          {problem&&<p role="alert" className={b.notice}>{problem}</p>}
          {notice&&<p role="status" className={b.notice}>{notice}</p>}
          {login&&<form className={s.form} onSubmit={enter}>
            <label>ব্যবস্থাপনার একবারের কোড<input name="code" type="password" required autoComplete="off" spellCheck={false}/></label>
            <div><button disabled={busy} type="submit">লোকাল ব্যবস্থাপনায় প্রবেশ করুন</button></div>
          </form>}
          {session?.role==='backup'&&session.nomination&&<div className={s.roleCard}>
            <p>ব্যাকআপ রেফারেন্স <bdi>{session.nomination}</bdi></p>
            <p>{session.scope?'লোকাল অনুমতি সক্রিয়।':'সীমিত দায়িত্বের অনুমোদনের অপেক্ষায়।'}</p>
            {session.scope&&<ViewLink target={session.scope==='work'?'automation':'exceptions'}/>}
          </div>}
          {workspace&&<>
            {report&&(view==='executive'||view==='today'||view==='orders'||view==='finance'||view==='marketing')&&<Reports {...{report,view}}/>}
            {report&&view==='partners'&&<Partners report={report}/>}
            {view==='automation'&&<>{report&&<SourceAutomation report={report}/>}<Automation {...{workspace,send,busy}}/></>}
            {view==='configuration'&&<Configuration {...{workspace,send,busy}}/>}
            {view==='audit'&&<Audit workspace={workspace}/>}
            {(view==='today'||view==='exceptions')&&<Cases {...{view,workspace,send,busy}}/>}
            {(view==='today'||view==='executive'||view==='exceptions'||view==='automation')&&<Alerts workspace={workspace}/>}
            {session?.role!=='backup'&&<Details view={view}/>}
          </>}
          {!data&&!login&&busy&&<p role="status">অনুমতি ও তথ্য যাচাই হচ্ছে…</p>}
        </div>
      </section>
    </div>
  </main>;
}
