'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {BarChart3, BookOpen, BriefcaseMedical, Building2, ChartPie, FilePenLine, LayoutDashboard, MapPin, MessagesSquare, Radio, RefreshCw, Send, UsersRound, Wallet, Workflow} from 'lucide-react';
import {WorkspaceMasthead} from '@/components/medical-operations/WorkspaceMasthead';
import WorkspaceRail from '@/components/medical-operations/WorkspaceRail';
import {MedicalMain,useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import type {MedicalText} from '@/lib/medical/ui-preferences';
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
// English section names; the Bengali names stay in `medicalMarketingSections`.
const sectionNamesEn:Record<MedicalMarketingSection,string>={
  overview:'Overview','customer-campaigns':'Customer campaigns','partner-campaigns':'Partner recruitment',
  campaigns:'Campaign drafts and approvals',content:'Content library',leads:'Lead management',
  geography:'Area demand and coverage',budget:'Budget planning',analytics:'Marketing analytics',
  routing:'AI conversation routing',automation:'Official WhatsApp automation',complaints:'Complaints and escalation',
};

type Workspace=MarketingView|CommunicationView;
type Role='marketing'|'manager'|'master';
class ApiError extends Error{
  constructor(readonly status:number){super('Medical Marketing request failed');}
}
function roleName(role:Role,t:MedicalText){
  if(role==='marketing')return t('Marketing staff','মার্কেটিং কর্মী');
  if(role==='manager')return t('Medical manager','মেডিকেল ম্যানেজার');
  return t('Master','মাস্টার');
}
async function request<T>(section:MedicalMarketingSection,body?:Record<string,unknown>):Promise<T>{
  const res=await fetch(medicalMarketingApi+(body?'':'?view='+encodeURIComponent(section)),{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',
    ...(body?{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{}),
  });
  if(!res.ok)throw new ApiError(res.status);
  return res.json();
}
function errorLabel(status:number,t:MedicalText){
  if(status===400)return t('Check the selected details.','নির্বাচিত তথ্যগুলো যাচাই করুন।');
  if(status===401)return t('The local session has ended. Sign in again.','লোকাল সেশন শেষ হয়েছে। আবার প্রবেশ করুন।');
  if(status===403)return t('You do not have permission for this action, or the access code did not match.','এই কাজের অনুমতি নেই অথবা প্রবেশের কোড মেলেনি।');
  if(status===404)return t('The reference was not found in this session.','এই সেশনে রেফারেন্সটি পাওয়া যায়নি।');
  if(status===409)return t('The state has changed, or the same proposal already exists. Refresh and check.','অবস্থা বদলেছে বা আগে থেকেই একই প্রস্তাব আছে। হালনাগাদ করে দেখুন।');
  if(status===429)return t('Please try again shortly.','একটু পরে আবার চেষ্টা করুন।');
  return t('Local data is not available right now.','এই মুহূর্তে লোকাল তথ্য পাওয়া যায়নি।');
}
export default function MedicalMarketingWorkspace({section}:{section:MedicalMarketingSection}){
  const {lang,t}=useMedicalPreferences();
  const [view,setView]=useState<Workspace|null>(null);
  const [role,setRole]=useState<Role|null>(null);
  const [busy,setBusy]=useState(false);
  const [prompt,setPrompt]=useState(false);
  const [reply,setReply]=useState<RoutingReply|null>(null);
  const [notice,setNotice]=useState(false);
  const [errorStatus,setErrorStatus]=useState<number|null>(null);
  const lifecycle=useRef({generation:0,locked:false});
  const keys=useRef(new Map<string,string>());
  const fail=useCallback((error:unknown)=>{
    const status=error instanceof ApiError?error.status:503;
    if(status===401){setView(null);setRole(null);setPrompt(true);setReply(null);}
    else setErrorStatus(status);
  },[]);
  const load=useCallback(async (attempt:number)=>{
    const state=await request<{role:Role;workspace:Workspace}>(section);
    if(lifecycle.current.generation===attempt){setView(state.workspace);setRole(state.role);setPrompt(false);}
  },[section]);
  const refresh=useCallback(async ()=>{
    const active=++lifecycle.current.generation;
    setErrorStatus(null);setNotice(false);setReply(null);setBusy(true);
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
    setBusy(true);setErrorStatus(null);setNotice(false);setReply(null);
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
          else setNotice(true);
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
  const sectionName=(id:MedicalMarketingSection)=>t(sectionNamesEn[id],medicalMarketingSections[id]);
  return <MedicalMain className={[b.main,d.dashboard,panels.workspace].join(' ')}>
    <a className={d.skip} href="#medical-workspace-content">{t('Skip to the work area','সরাসরি কাজের অংশে যান')}</a>
    <WorkspaceMasthead context="marketing" scope={t('Local preview · synthetic data and drafts','লোকাল প্রিভিউ · কৃত্রিম তথ্য ও খসড়া')}
      role={role && roleName(role,t)} actions={<>
        <Link href="/marketing-dashboard" prefetch={false}><LayoutDashboard size={17} aria-hidden="true"/>{t('Main Marketing Dashboard','মূল Marketing Dashboard')}</Link>
        <Link href="/medical" prefetch={false}><BriefcaseMedical size={17} aria-hidden="true"/>{t('Medical services','মেডিকেল সেবা')}</Link>
        {role&&<button disabled={busy} onClick={()=>void run({action:'end'})}>{t('End session','সেশন শেষ করুন')}</button>}
      </>}
    />
    <div className={b.workspace+' '+d.layout}>
      <WorkspaceRail label={t('Medical Marketing navigation','মেডিকেল মার্কেটিং নেভিগেশন')}>
        {(Object.keys(medicalMarketingSections) as MedicalMarketingSection[]).map(id=>{
          const Icon=sectionIcons[id];
          return <Link key={id} title={sectionName(id)} prefetch={false} aria-current={section===id?'page':undefined}
            href={medicalMarketingPage+(id==='overview'?'':'/'+id)}>
            <Icon size={18} aria-hidden="true"/>{sectionName(id)}
          </Link>;
        })}
      </WorkspaceRail>
      <section id="medical-workspace-content" className={[b.content,d.content,panels.panel].join(' ')} tabIndex={-1} aria-labelledby="medical-marketing-section">
        <header className={b.sectionHead+' '+d.sectionTitle}><h2 id="medical-marketing-section" className={panels.sectionName}><SectionIcon size={23} className={panels.sectionIcon} aria-hidden="true"/>{sectionName(section)}</h2>
          <button disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16} aria-hidden="true"/>{t('Refresh','হালনাগাদ দেখুন')}</button></header>
        <div className={b.sectionBody}>
          {notice&&<p role="status" className={b.notice}>{t('Local records have been updated.','লোকাল রেকর্ড হালনাগাদ হয়েছে।')}</p>}
          {errorStatus!==null&&<p role="alert" className={b.notice}>{errorLabel(errorStatus,t)}</p>}
          {busy&&!view&&<p role="status">{t('Verifying data…','তথ্য যাচাই হচ্ছে…')}</p>}
          {prompt&&<form className={s.form} onSubmit={signIn}>
            <label>{t('One-time Medical Marketing code','মেডিকেল মার্কেটিংয়ের একবারের কোড')}<input required name="code" type="password" autoComplete="off" spellCheck={false}/></label>
            <div><button type="submit" disabled={busy}>{t('Sign in to the local session','লোকাল সেশনে প্রবেশ করুন')}</button></div>
          </form>}
          {view&&('simulation' in view?<MedicalCommunicationRecords {...{view,send,busy,reply}}/>:
            <>
              <MedicalMarketingRecords {...{section,view,send,busy}}/>
              {view.history.length>0&&<details className={s.detail}><summary>{t('Recent change history','সাম্প্রতিক পরিবর্তনের ইতিহাস')}</summary>
                <ul className={b.records}>{view.history.map((row,index)=><li key={row.at+'-'+index}>
                  <strong>{row.action}</strong><small>{row.record} · {new Date(row.at).toLocaleString(lang==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</small>
                </li>)}</ul>
              </details>}
            </>)}
        </div>
      </section>
    </div>
  </MedicalMain>;
}
