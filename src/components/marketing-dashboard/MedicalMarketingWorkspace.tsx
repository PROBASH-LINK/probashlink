'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {BarChart3, BookOpen, BriefcaseMedical, Building2, ChartPie, FilePenLine, LayoutDashboard, MapPin, MessagesSquare, Radio, RefreshCw, Send, UsersRound, Wallet, Workflow} from 'lucide-react';
import {WorkspaceMasthead} from '@/components/medical-operations/WorkspaceMasthead';
import WorkspaceRail from '@/components/medical-operations/WorkspaceRail';
import panels from '@/components/medical-operations/workspace-panels.module.css';
import type {CommunicationView,RoutingReply} from '@/lib/medical/communication-policy';
import type {MarketingView} from '@/lib/medical/marketing-types';
import {medicalMarketingApi,medicalMarketingPage,medicalMarketingSections,type MedicalMarketingSection} from '@/lib/medical/marketing-preview';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import s from './marketing-dashboard.module.css';
import MedicalMarketingRecords from './MedicalMarketingRecords';
import MedicalCommunicationRecords from './MedicalCommunicationRecords';

const sectionIcons = {
  overview: ChartPie, 'customer-campaigns': Send, 'partner-campaigns': Building2,
  campaigns: FilePenLine, content: BookOpen, leads: UsersRound, geography: MapPin,
  budget: Wallet, analytics: BarChart3, routing: Workflow, automation: Radio, complaints: MessagesSquare,
} as const;

type Workspace=MarketingView|CommunicationView;
type Role='marketing'|'manager'|'master';
class ApiError extends Error{
  constructor(readonly status:number){super('Medical Marketing request failed');}
}
const roleNames={marketing:'মার্কেটিং কর্মী',manager:'মেডিকেল ম্যানেজার',master:'মাস্টার'};
async function request<T>(section:MedicalMarketingSection,body?:Record<string,unknown>):Promise<T>{
  const res=await fetch(medicalMarketingApi+(body?'':'?view='+encodeURIComponent(section)),{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
    ...(body?{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{}),
  });
  if(!res.ok)throw new ApiError(res.status);
  return res.json();
}
function errorLabel(status:number){
  if(status===400)return 'নির্বাচিত তথ্যগুলো যাচাই করুন।';
  if(status===401)return 'লোকাল সেশন শেষ হয়েছে। আবার প্রবেশ করুন।';
  if(status===403)return 'এই কাজের অনুমতি নেই অথবা প্রবেশের কোড মেলেনি।';
  if(status===404)return 'এই সেশনে রেফারেন্সটি পাওয়া যায়নি।';
  if(status===409)return 'অবস্থা বদলেছে বা আগে থেকেই একই প্রস্তাব আছে। হালনাগাদ করে দেখুন।';
  if(status===429)return 'একটু পরে আবার চেষ্টা করুন।';
  return 'এই মুহূর্তে লোকাল তথ্য পাওয়া যায়নি।';
}
export default function MedicalMarketingWorkspace({section}:{section:MedicalMarketingSection}){
  const [view,setView]=useState<Workspace|null>(null);
  const [role,setRole]=useState<Role|null>(null);
  const [busy,setBusy]=useState(false);
  const [prompt,setPrompt]=useState(false);
  const [reply,setReply]=useState<RoutingReply|null>(null);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const lifecycle=useRef({generation:0,locked:false});
  const keys=useRef(new Map<string,string>());
  const fail=useCallback((error:unknown)=>{
    const status=error instanceof ApiError?error.status:503;
    if(status===401){setView(null);setRole(null);setPrompt(true);setReply(null);}
    else setError(errorLabel(status));
  },[]);
  const load=useCallback(async (attempt:number)=>{
    const state=await request<{role:Role;workspace:Workspace}>(section);
    if(lifecycle.current.generation===attempt){setView(state.workspace);setRole(state.role);setPrompt(false);}
  },[section]);
  const refresh=useCallback(async ()=>{
    const active=++lifecycle.current.generation;
    setError('');setNotice('');setReply(null);setBusy(true);
    try{await load(active);}catch(error){if(lifecycle.current.generation===active)fail(error);}
    finally{if(lifecycle.current.generation===active)setBusy(false);}
  },[load,fail]);
  useEffect(()=>{
    const state=lifecycle.current;
    const timer=window.setTimeout(()=>void refresh(),0);
    const check=()=>{
      state.generation++;
      setView(null);setRole(null);setPrompt(false);setReply(null);
      if(!document.hidden)void refresh();
    };
    document.addEventListener('visibilitychange',check);
    return ()=>{state.generation++;window.clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
  },[refresh]);
  async function run(body:Record<string,unknown>,token?:string){
    const state=lifecycle.current;
    if(state.locked||document.hidden)return;
    state.locked=true;
    const active=++state.generation;
    setBusy(true);setError('');setNotice('');setReply(null);
    try{
      const {result}=await request<{result?:RoutingReply}>(section,body);
      if(state.generation!==active)return;
      if(token)keys.current.delete(token);
      if(body.action==='end'){
        setView(null);setRole(null);setPrompt(true);keys.current.clear();
      }else{
        await load(active);
        if(state.generation===active){
          if(result&&typeof result.intent==='string')setReply(result);
          else setNotice('লোকাল রেকর্ড হালনাগাদ হয়েছে।');
        }
      }
    }catch(error){if(state.generation===active)fail(error);}
    finally{state.locked=false;if(state.generation===active)setBusy(false);}
  }
  function send(input:Record<string,unknown>){
    if(input.action==='route'){void run({section,command:input});return;}
    const keyType=['routing','automation','complaints'].includes(section)?'idempotencyKey':'key';
    const identity=JSON.stringify([section,input]);
    const key=keys.current.get(identity)??crypto.randomUUID();
    keys.current.set(identity,key);
    void run({section,command:{...input,[keyType]:key}},identity);
  }
  function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const field=event.currentTarget.elements.namedItem('code');
    if(!(field instanceof HTMLInputElement))return;
    const code=field.value;field.value='';
    void run({action:'start',code});
  }

  const SectionIcon=sectionIcons[section];
  return <main className={[b.main,d.dashboard,panels.workspace].join(' ')} lang="bn" data-natural-case data-medical-ui>
    <a className={d.skip} href="#medical-workspace-content">সরাসরি কাজের অংশে যান</a>
    <WorkspaceMasthead context="marketing" scope="লোকাল প্রিভিউ · কৃত্রিম তথ্য ও খসড়া"
      role={role && roleNames[role]} actions={<>
        <Link href="/marketing-dashboard" prefetch={false}><LayoutDashboard size={17} aria-hidden="true"/>মূল Marketing Dashboard</Link>
        <Link href="/medical" prefetch={false}><BriefcaseMedical size={17} aria-hidden="true"/>মেডিকেল সেবা</Link>
        {role&&<button disabled={busy} onClick={()=>void run({action:'end'})}>সেশন শেষ করুন</button>}
      </>}
    />
    <div className={b.workspace+' '+d.layout}>
      <WorkspaceRail label="মেডিকেল মার্কেটিং নেভিগেশন">
        {(Object.keys(medicalMarketingSections) as MedicalMarketingSection[]).map(id=>{
          const Icon=sectionIcons[id];
          return <Link key={id} title={medicalMarketingSections[id]} prefetch={false} aria-current={section===id?'page':undefined}
            href={medicalMarketingPage+(id==='overview'?'':'/'+id)}>
            <Icon size={18} aria-hidden="true"/>{medicalMarketingSections[id]}
          </Link>;
        })}
      </WorkspaceRail>
      <section id="medical-workspace-content" className={[b.content,d.content,panels.panel].join(' ')} tabIndex={-1} aria-labelledby="medical-marketing-section">
        <header className={b.sectionHead+' '+d.sectionTitle}><h2 id="medical-marketing-section" className={panels.sectionName}><SectionIcon size={23} className={panels.sectionIcon} aria-hidden="true"/>{medicalMarketingSections[section]}</h2>
          <button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16} aria-hidden="true"/>হালনাগাদ দেখুন</button></header>
        <div className={b.sectionBody}>
          {notice&&<p role="status" className={b.notice}>{notice}</p>}
          {error&&<p role="alert" className={b.notice}>{error}</p>}
          {busy&&!view&&<p role="status">তথ্য যাচাই হচ্ছে…</p>}
          {prompt&&<form className={s.form} onSubmit={signIn}>
            <label>মেডিকেল মার্কেটিংয়ের একবারের কোড<input required name="code" type="password" autoComplete="off" spellCheck={false}/></label>
            <div><button type="submit" disabled={busy}>লোকাল সেশনে প্রবেশ করুন</button></div>
          </form>}
          {view&&('simulation' in view?<MedicalCommunicationRecords {...{view,send,busy,reply}}/>:
            <>
              <MedicalMarketingRecords {...{section,view,send,busy}}/>
              {view.history.length>0&&<details className={s.detail}><summary>সাম্প্রতিক পরিবর্তনের ইতিহাস</summary>
                <ul className={b.records}>{view.history.map((row,index)=><li key={row.at+'-'+index}>
                  <strong>{row.action}</strong><small>{row.record} · {new Date(row.at).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'})}</small>
                </li>)}</ul>
              </details>}
            </>)}
        </div>
      </section>
    </div>
  </main>;
}
