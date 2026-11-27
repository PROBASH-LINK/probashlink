'use client';

import {useCallback,useEffect,useRef,useState, type FormEvent} from 'react';
import Link from 'next/link';
import { Building2, ClipboardList, ShieldCheck, LockKeyhole, ArrowUpRight } from 'lucide-react';
import type {PartnerApplicationInput,PartnerProfile} from '@/lib/medical/partner-registry';
import Application from './Application';
import Dashboard from './Dashboard';
import Manager from './Manager';
import PartnerDirectory from './PartnerDirectory';
import board from './command-board.module.css';
import AssignmentWorkspace from './AssignmentWorkspace';
import DocumentWorkspace from './documents/DocumentWorkspace';
import { ProfileStatus } from './PartnerStatus';
import {errorTextFor,PartnerApiError,request,type ProfileResponse,type Session,type View} from './partner-api';
import { medicalText } from '@/lib/medical/ui-preferences';
import { useMedicalPreferences } from '@/components/medical-ui/MedicalPreferences';
import styles from './partners.module.css';

const sessionsEqual=(a:Session|null,b:Session)=>a?.active===b.active&&a.role===b.role&&a.expiresAt===b.expiresAt;
export default function Portal({view,title,panel,requestedOffer,embeddedLanguage}:{view:View;title:string;embeddedLanguage?:'en'|'bn';panel?:'assignments'|'exceptions'|'documents'|'camera'|'verification'|'document_exceptions';requestedOffer?:string}){
  const {lang,t}=useMedicalPreferences();
  const [identity,setIdentity]=useState<Session|null>(null);
  const [own,setOwn]=useState<ProfileResponse|null>(null);
  const [profiles,setProfiles]=useState<PartnerProfile[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [updated,setUpdated]=useState(0);
  const active=useRef<Session|null>(null);
  const lock=useRef(false);
  const generation=useRef(0);
  const keys=useRef(new Map<string,string>());
  const expected=view==='manager'?'manager':'partner';
  const documentPanel=panel==='documents'||panel==='camera'||panel==='verification'||panel==='document_exceptions';

  const accept=useCallback((session:Session)=>{
    const valid=session.active&&(!session.expiresAt||Date.parse(session.expiresAt)<=Date.now())?{active:false,role:null,expiresAt:null}:session;
    if(!sessionsEqual(active.current,valid)){generation.current++;setOwn(null);setProfiles([]);setUpdated(0);keys.current.clear();setNotice('');}
    active.current=valid;setIdentity(valid);
    return valid;
  },[]);
  const reload=useCallback(async()=>{
    const {session}=await request<{session:Session}>('session');
    const valid=accept(session);
    if(!valid.active||valid.role!==expected)return;
    if(documentPanel)return;
    const epoch=generation.current;
    const data=expected==='manager'?await request<{profiles:PartnerProfile[]}>('registry'):await request<ProfileResponse>('profile');
    const after=accept((await request<{session:Session}>('session')).session);
    if(epoch!==generation.current||!sessionsEqual(valid,after))return;
    if('profiles' in data)setProfiles(data.profiles);else setOwn(data);
    setUpdated(Date.now());
  },[accept,expected,documentPanel]);
  const fail=useCallback((cause:unknown)=>{
    if(cause instanceof PartnerApiError&&cause.status===401)accept({active:false,role:null,expiresAt:null});
    setError(errorTextFor(cause,medicalText(lang)));
  },[accept,lang]);
  const run=useCallback((operation:()=>Promise<void>)=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    void operation().catch(fail).finally(()=>{lock.current=false;setBusy(false);});
  },[fail]);

  useEffect(()=>{run(reload);},[reload,run]);
  useEffect(()=>{
    if(!identity?.active||!identity.expiresAt)return;
    const expire=()=>{accept({active:false,role:null,expiresAt:null});setError(medicalText(lang)('The sample session has expired.', 'নমুনা সেশনের মেয়াদ শেষ হয়েছে।'));};
    const timer=window.setTimeout(expire,Math.max(0,Date.parse(identity.expiresAt)-Date.now()));
    const refresh=()=>{if(!document.hidden)run(reload);};
    document.addEventListener('visibilitychange',refresh);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
  },[identity?.active,identity?.expiresAt,accept,run,reload,lang]);

  function start(code?:string){run(async()=>{
    const result=await request<{session:Session}>(code!==undefined?{action:'manager',code}:{action:'start'});
    accept(result.session);await reload();
  });}
  function managerAccess(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const input=e.currentTarget.elements.namedItem('code');
    if(input instanceof HTMLInputElement&&input.value){const code=input.value;input.value='';start(code);}
  }
  function update(payload:Record<string,unknown>,message:string){run(async()=>{
    const epoch=generation.current;
    const token=JSON.stringify(payload);
    let key=keys.current.get(token);if(!key){key=crypto.randomUUID();keys.current.set(token,key);}
    await request<{profile:PartnerProfile}>({...payload,idempotencyKey:key});
    await reload();
    if(epoch!==generation.current||active.current?.role!==expected)return;
    keys.current.delete(token);setNotice(message);
  });}
  const ownProfile=own?.profile;
  const english=(embeddedLanguage??lang)==='en';
  const say=(en:string,bn:string)=>english?en:bn;
  const apply=(input:PartnerApplicationInput,draft=false)=>update({action:draft?'draft':'submit',input},draft?t('Sample draft saved.', 'নমুনা খসড়া সংরক্ষিত হয়েছে।'):t('Application submitted. Your institution is waiting for verification.', 'আবেদন জমা হয়েছে। আপনার প্রতিষ্ঠান যাচাইয়ের অপেক্ষায়।'));
  const IntroIcon = view === 'apply' ? Building2 : view === 'manager' ? ShieldCheck : ClipboardList;
  return <>
    {!embeddedLanguage&&<><nav className={styles.nav} aria-label={t('Partner activities', 'পার্টনার কার্যক্রম')}>
      {view==='manager'&&<Link href="/medical/operations" prefetch={false}>{t('Medical sector management', 'মেডিকেল সেক্টর ব্যবস্থাপনা')}</Link>}
      <Link href={view==='manager'?'/medical/finance/manager':'/medical/finance/partner'} prefetch={false}>{view==='manager'?t('Medical finance review', 'মেডিকেল অর্থ পর্যালোচনা'):t('Partner payments due', 'পার্টনারের প্রাপ্য')}</Link>
      {view!=='apply'&&<Link href="/medical/partners/apply" prefetch={false}>{t('Partner application', 'পার্টনার আবেদন')}</Link>}
      {view!=='dashboard'&&<Link href="/medical/partners/dashboard" prefetch={false}>{t('My dashboard', 'নিজের ড্যাশবোর্ড')}</Link>}
      {view==='manager'&&panel&&<Link href="/medical/partners/manager" prefetch={false}>{t('Partner registry', 'পার্টনার রেজিস্ট্রি')}</Link>}
      {view==='manager'&&panel!=='assignments'&&<Link href="/medical/partners/manager/assignments" prefetch={false}>{t('Assignment centre', 'বরাদ্দ কেন্দ্র')}</Link>}
      {view==='manager'&&panel!=='exceptions'&&<Link href="/medical/partners/manager/exceptions" prefetch={false}>{t('Exception review', 'ব্যতিক্রম পর্যালোচনা')}</Link>}
      {view==='manager'&&panel!=='verification'&&<Link href="/medical/partners/manager/documents" prefetch={false}>{t('Document verification centre', 'নথি যাচাই কেন্দ্র')}</Link>}
      {view==='manager'&&panel!=='document_exceptions'&&<Link href="/medical/partners/manager/documents/exceptions" prefetch={false}>{t('Document exceptions', 'নথির ব্যতিক্রম')}</Link>}
      {view==='dashboard'&&panel!=='documents'&&<Link href="/medical/partners/documents" prefetch={false}>{t('My document collection', 'নিজের নথি সংগ্রহ')}</Link>}
      {view==='dashboard'&&documentPanel&&<Link href="/medical/partners/dashboard" prefetch={false}>{t('View my assignments', 'নিজের বরাদ্দ দেখুন')}</Link>}
      {view==='manager'&&<Link href="/medical?role=manager&area=partners" prefetch={false}>{t('Medical manager', 'মেডিকেল ম্যানেজার')}</Link>}
    </nav>
    <div className={styles.intro} data-view={view}>
      <div>
        <h1>{title}</h1>
        {view==='apply'&&<p>{t('Apply in three steps to register your diagnostic institution for medical services. After verification, the approved services can be switched on.', 'আপনার ডায়াগনস্টিক প্রতিষ্ঠানকে মেডিকেল সেবার জন্য তিন ধাপে নিবন্ধনের আবেদন করুন। যাচাই শেষে অনুমোদিত সেবাগুলো চালু করা যাবে।')}</p>}
      </div>
      <span className={styles.introIcon}><IntroIcon aria-hidden="true" strokeWidth={1.55}/></span>
    </div>
    </>}
    {error&&<div role="alert" className={styles.error}>{error} <button className={styles.link} onClick={()=>run(reload)} disabled={busy}>{t('View latest details', 'সর্বশেষ তথ্য দেখুন')}</button></div>}
    {notice&&<p role="status" className={styles.notice}>{notice}</p>}
    {!identity?<p className={styles.empty} role="status">{t('Loading session details…', 'সেশনের তথ্য আনা হচ্ছে…')}</p>:!identity.active?
      view==='manager'?<div className={embeddedLanguage?board.gateGrid:undefined}><form className={(embeddedLanguage?board.gate+' ':'')+styles.card+' '+styles.formCard} onSubmit={managerAccess}>
        {embeddedLanguage&&<span className={board.lock}><LockKeyhole aria-hidden="true" size={21}/></span>}
        <h2>{say('Reviewer access','স্থানীয় পর্যালোচকের প্রবেশ')}</h2>
        <p>{say('Use a one-time code issued for an authorized local reviewer.','অনুমোদিত পর্যালোচকের জন্য প্রস্তুত একবারের কোড ব্যবহার করুন।')}</p>
        <label>{say('Reviewer one-time code','পর্যালোচকের একবারের কোড')}<input name="code" type="password" autoComplete="off" required spellCheck={false}/></label>
        <button className={styles.primary} disabled={busy} type="submit">{say('Open reviewer workspace','পর্যালোচক হিসেবে প্রবেশ করুন')}</button>
      </form>{embeddedLanguage&&<nav className={board.gateLinks} aria-label={say('Partner services','পার্টনারের সেবা')}>
        <Link href="/medical/partners/apply" prefetch={false}><Building2 aria-hidden="true"/>{say('Partner application','পার্টনার আবেদন')}<ArrowUpRight aria-hidden="true"/></Link>
        <Link href="/medical/partners/dashboard" prefetch={false}><ClipboardList aria-hidden="true"/>{say('Partner workspace','পার্টনারের কাজ')}<ArrowUpRight aria-hidden="true"/></Link>
        <Link href={panel?'/medical/partners/manager/exceptions':'/medical/partners/manager'} prefetch={false}><ShieldCheck aria-hidden="true"/>{panel?say('Assignment exceptions','বরাদ্দের ব্যতিক্রম'):say('Registry and district coverage','রেজিস্ট্রি ও জেলাভিত্তিক কভারেজ')}<ArrowUpRight aria-hidden="true"/></Link>
      </nav>}</div>:<section className={styles.entryGrid}><div className={styles.card+' '+styles.formCard}><h2>{t('Start as a sample institution', 'নমুনা প্রতিষ্ঠান হিসেবে শুরু করুন')}</h2><p>{t('Start a separate partner session in this browser to see your own application and jobs.', 'নিজের আবেদন ও কাজ দেখতে এই ব্রাউজারের আলাদা পার্টনার সেশন চালু করুন।')}</p>
        <button className={styles.primary} disabled={busy} onClick={()=>start()}>{t('Start partner session', 'পার্টনার সেশন শুরু করুন')}</button></div>
        {view==='apply'&&<aside className={styles.preparation} aria-labelledby="application-guide">
          <h2 id="application-guide">{t('Application steps', 'আবেদনের ধাপ')}</h2>
          <ol><li>{t('Institution details', 'প্রতিষ্ঠানের তথ্য')}</li><li>{t('Verification documents', 'যাচাইয়ের নথি')}</li><li>{t('Terms and application', 'শর্ত ও আবেদন')}</li></ol>
        </aside>}
      </section>:
      identity.role!==expected?<p className={styles.notice}>{t('This part is not available to the current session. To check another role, use a separate browser profile.', 'বর্তমান সেশনের এই অংশে প্রবেশাধিকার নেই। অন্য ভূমিকায় যাচাইয়ের জন্য আলাদা ব্রাউজার প্রোফাইল ব্যবহার করুন।')}</p>:
      documentPanel&&identity.expiresAt ? <DocumentWorkspace role={expected} expiresAt={identity.expiresAt} requestedOffer={requestedOffer} camera={panel==='camera'} exceptions={panel==='document_exceptions'}/>:
      view==='manager'&&panel&&identity.expiresAt ? (updated ? <AssignmentWorkspace role="manager" expiresAt={identity.expiresAt} profiles={profiles} embeddedLanguage={embeddedLanguage} exceptions={panel==='exceptions'}/> : <p>{t('Loading institution details…', 'প্রতিষ্ঠানের তথ্য আনা হচ্ছে…')}</p>):
      view==='manager' ? <>{!embeddedLanguage&&<button className={styles.link} disabled={busy} onClick={()=>run(reload)}>{t('Refresh list', 'তালিকা হালনাগাদ করুন')}</button>}
        {updated>0?(embeddedLanguage?<PartnerDirectory onRefresh={()=>run(reload)} {...{profiles,busy,update}} now={updated} lang={embeddedLanguage}/>:<Manager {...{profiles,busy,update}}/>):<p>{t('Loading the verification list…', 'যাচাইয়ের তালিকা আনা হচ্ছে…')}</p>}</>:
      !own?<p>{t('Loading your institution details…', 'নিজের প্রতিষ্ঠানের তথ্য আনা হচ্ছে…')}</p>:
      view==='apply'&&(!ownProfile||ownProfile.state==='draft'||ownProfile.state==='information_required')?
        <Application key={own.fixture.licenseNumber} fixture={own.fixture} profile={ownProfile??null} busy={busy} submit={apply}/>:
      view==='apply'&&ownProfile?<section className={styles.card}><div className={styles.sectionHeading}><h2>{ownProfile.institutionName}</h2>
        <ProfileStatus state={ownProfile.state}/></div><p>{t('Application number', 'আবেদন নম্বর')} <bdi>{ownProfile.id}</bdi></p>
        <Link className={styles.primary} href="/medical/partners/dashboard" prefetch={false}>{t('View my dashboard', 'নিজের ড্যাশবোর্ড দেখুন')}</Link></section>:
      ownProfile?<><button className={styles.link} disabled={busy} onClick={()=>run(reload)}>{t('Refresh my details', 'নিজের তথ্য হালনাগাদ করুন')}</button>{identity.expiresAt&&<AssignmentWorkspace role="partner" expiresAt={identity.expiresAt}/>}<Dashboard profile={ownProfile} {...{busy,update}}/></>:
      <section className={styles.card}><p>{t('No partner application has been submitted in this session yet.', 'এই সেশনে এখনও পার্টনার আবেদন জমা হয়নি।')}</p><Link className={styles.primary} href="/medical/partners/apply" prefetch={false}>{t('Start application', 'আবেদন শুরু করুন')}</Link></section>}
  </>;
}
