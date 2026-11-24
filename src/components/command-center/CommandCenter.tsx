'use client';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {useDashboardScope} from './DashboardScope';
import {ReadFailure,readJsonWithRetry} from '@/lib/dashboard/read-json';
import {leadInboxHref} from '@/lib/leads/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, CheckCheck, ChevronRight, CircleAlert, Clock3, FileCheck2, Layers3, MessageCircle, Search, Send, Sparkles, TrendingUp, Users, X } from 'lucide-react';
import { insightsFor, type Overview } from '@/lib/dashboard/overview';
import { previewDataEvent } from '@/lib/security/preview-data-transport';
import { canOpenManagementPath } from '@/lib/security/management-access';
import ProcessingOverview from './ProcessingOverview';
import dynamic from 'next/dynamic';
// Begin the overview query without waiting for the Company Admin presentation.
const CompanyToday=dynamic(()=>import('@/components/company-admin/CompanyToday'),{loading:()=> <div role="status">Loading workspace…</div>});
import type {CompanyId} from '@/lib/companies/catalog';
import styles from './command-center.module.css';

const number = (value: number) => value.toLocaleString('en-US');
const root = '/management/dashboard';
const stageColors = ['#287bdf', '#6375c9', '#148b76', '#ac7320', '#7650b4', '#b95162', '#737d90', '#65778a'];
const marketingInsights = (data: Overview) => insightsFor(data).filter(item => ['overdue', 'new', 'today'].includes(item.key));
const subscribeProfile = () => () => {};
function managementRole() { try { return JSON.parse(localStorage.getItem('currentUser') || '{}').role as string | undefined; } catch { return undefined; } }

function answerFromSnapshot(question: string, data: Overview): string {
  const text = question.toLowerCase();
  if (/আদায়|টাকা|হিসাব|বকেয়া|collection|payment|finance|money/.test(text)) {
    return 'এই ড্যাশবোর্ডে লিড, মার্কেটিং ও ফলো-আপের সারাংশ দেখানো হয়।';
  }
  if (/visa|ভিসা|passport|পাসপোর্ট|processing/.test(text)) {
    const get = (key: string) => number(data.processing.find(item => item.key === key)?.count || 0);
    return `মোট ${number(data.passports)}টি পাসপোর্টের মধ্যে ${number(data.activePassports)}টি চলমান। Medical FIT ${get('medical')}, Visa stamping ${get('visa')}, Ticket issued ${get('ticket')}। এগুলো আলাদা status field-এর গণনা; যোগ করে মোট আবেদন হিসাব করা যাবে না।`;
  }
  if (/lead|লিড|crm|marketing|মার্কেটিং/.test(text)) return `মোট ${number(data.leads)}টি lead। ${data.stages.filter(stage => stage.count > 0).map(stage => `${stage.label}: ${number(stage.count)}`).join(' · ')}।`;
  if (/chat|চ্যাট|conversation/.test(text)) return `Live Chat-এ মোট ${number(data.conversations)}টি conversation নথিভুক্ত আছে।`;
  if (/আগে|নজর|কাজ|priority|follow|ফলো|আজ|summary|সারাংশ/.test(text)) {
    const insights = marketingInsights(data);
    return insights.length ? insights.map(item => `${item.title} — ${item.detail}`).join('\n\n') : 'এই snapshot-এ নতুন lead বা আজকের/বকেয়া follow-up পাওয়া যায়নি।';
  }
  return 'এই সহায়ক বর্তমান dashboard-এর leads, passport, chat ও follow-up-এর সারাংশ দেখায়। নিচের বিষয় বেছে নিন অথবা সংশ্লিষ্ট মডিউলে বিস্তারিত দেখুন।';
}

export type DashboardAdapter={endpoint:string;parse:(value:unknown)=>Overview;href:(value:string)=>string;role:string;connectionEvent:string};
export type CommandCenterProps={workspace?:DashboardAdapter;companyAdmin?:boolean;company?:CompanyId;role?:'Admin'|'HR'|'Staff';pendingReceipts?:number|null};
export default function CommandCenter({workspace,companyAdmin=false,company='alislah',role:verifiedRole,pendingReceipts}:CommandCenterProps={}) {
  const endpoint=workspace?.endpoint??'/api/dashboard/overview';
  const parse=workspace?.parse;
  const connectionEvent=workspace?.connectionEvent??previewDataEvent;
  const href=workspace?.href??((value:string)=>value);
  const scope=useDashboardScope();
  const sessionRole = useSyncExternalStore(subscribeProfile, managementRole, () => undefined);
  const role=verifiedRole??workspace?.role??sessionRole;
  const query=useQuery({queryKey:['dashboard-snapshot',scope,endpoint,role],enabled:!!scope,
    queryFn:async({signal})=>{try{const value:unknown=await readJsonWithRetry(endpoint,signal);return {value:parse?parse(value):value as Overview,denied:false};}catch(error){if(error instanceof ReadFailure&&[401,403].includes(error.status))return {value:null,denied:true};throw error;}},
    staleTime:30000,gcTime:300000,retry:false,refetchOnWindowFocus:false});
  const denied=query.data?.denied===true;
  const data=denied?null:query.data?.value??null;
  const refreshing=query.isFetching;
  const error=denied?'আপনার লগইন ও অনুমতি আবার যাচাই করুন।':query.error?'বর্তমান ডাটা লোড হয়নি। আবার চেষ্টা করুন।':'';
  const [assistantOpen, setAssistantOpen] = useState(false), [question, setQuestion] = useState(''), [asked, setAsked] = useState('');
  const assistantDialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!query.data&&!query.error)return;
    window.dispatchEvent(new CustomEvent(connectionEvent,{detail:{state:query.error||query.data?.denied?'error':'connected'}}));
  },[query.data,query.error,connectionEvent]);
  useEffect(() => { if (assistantOpen) assistantDialog.current?.showModal(); else assistantDialog.current?.close(); }, [assistantOpen]);
  const refresh = () => { if (!refreshing) void query.refetch(); };
  const insights = useMemo(() => data ? marketingInsights(data) : [], [data]);
  const openAssistant = (prompt = '') => { setQuestion(prompt); setAsked(prompt); setAssistantOpen(true); };
  // The new presentation is selected by a verified caller, never local storage.
  // Existing role, query scope and server authorization remain unchanged.
  if(companyAdmin&&(verifiedRole??workspace?.role)==='Admin')return <CompanyToday showInquiries data={data} company={company} href={href} refreshing={refreshing} denied={denied} failed={!!query.error} onRefresh={refresh} pendingReceipts={pendingReceipts}/>;
  return <div className={styles.commandCenter}>
    <h1 className="sr-only">Dashboard</h1>
    {data&&<p role="status" className="text-xs text-ink-slate-500">Last updated {new Date(data.checkedAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})}{refreshing?' · Updating…':''} <button onClick={refresh} disabled={refreshing}>Refresh</button></p>}
    {role === 'Admin' && data && data.notices.length > 0 && <section className={styles.noticeBoard} aria-label="Office notices"><strong>📢 NOTICE</strong><div>{data.notices.map(notice => <p key={notice.id}><b>{notice.title}:</b> {notice.message}</p>)}</div></section>}
    {error && <div role="alert" className={styles.errorBanner}><CircleAlert size={18} /><span>{error}{data ? ' নিচে আগের সফল আপডেটটি দেখানো হচ্ছে।' : ' শূন্য সংখ্যা দেখিয়ে অনুমান করা হচ্ছে না।'}</span><button onClick={refresh} disabled={refreshing}>{refreshing ? 'লোড হচ্ছে…' : 'আবার চেষ্টা করুন'}</button></div>}
    {!data ? <div className={styles.loadingGrid} role="status" aria-label="Loading verified business data"><span className={styles.loadingText}>{error ? 'সংযোগ পুনরায় পরীক্ষা করুন' : 'আপনার বর্তমান ব্যবসার ডাটা আনা হচ্ছে…'}</span>{[0, 1, 2, 3].map(item => <div key={item} className={styles.skeleton} />)}</div> : <>
      <ProcessingOverview data={data} role={role} resolveHref={href} workflowVisible={company!=='alislah'} />
      <section className={styles.metricGrid} aria-label="Business metrics">
        <Metric icon={<BriefcaseBusiness size={19} />} label="Total leads" value={number(data.leads)} detail={`${number(data.stages.find(s => s.label === 'New')?.count || 0)} new leads · সব সময়ের`} href={href(leadInboxHref())} color="blue" />
        <Metric icon={<Users size={19} />} label="Active passports" value={number(data.activePassports)} detail={`${number(data.passports)} total records`} href={href(`${root}/passports`)} color="teal" />
        <Metric icon={<TrendingUp size={19} />} label="Interested leads" value={number(data.stages.find(stage => stage.label === 'Interested')?.count || 0)} detail="আগ্রহী লিড · বর্তমান status অনুযায়ী" href={href(leadInboxHref())} color="violet" />
        <Metric icon={<Clock3 size={19} />} label="Overdue follow-ups" value={number(data.followupsOverdue)} detail={`${number(data.followupsToday)} scheduled today`} href={href(`${root}/whatsapp-chat?view=followups`)} color="amber" />
      </section>
      <div className={styles.primaryGrid}>
        <section className={styles.card} aria-label="Marketing overview"><div className={styles.cardHeading}><div><span className={styles.eyebrow}>MARKETING ACTIVITY</span><h2>Marketing overview</h2><p>লিডের বর্তমান status অনুযায়ী · সব সময়ের</p></div><Link className={styles.cardIconLink} href={href(leadInboxHref())} aria-label="Open Lead Inbox"><ArrowUpRight size={19} /></Link></div><div className={styles.chartSummary}><strong>{number(data.leads)}</strong><span><Users size={14} /> total leads</span></div><div className={styles.progressList}>{['Contacted', 'Interested', 'Will Visit Office', 'Verified'].map(label => { const count = data.stages.find(stage => stage.label === label)?.count || 0; return <div key={label}><div><span>{label}</span><strong>{number(count)}<small> / {number(data.leads)}</small></strong></div><div className={styles.progressTrack}><span style={{ width: `${data.leads ? count / data.leads * 100 : 0}%` }} /></div></div>; })}</div><div className={styles.chartFooter}><span><i /> বর্তমান লিডের সারাংশ</span><Link href={href(leadInboxHref())}>Lead Inbox খুলুন <ArrowRight size={14} /></Link></div></section>
        <section id="attention" className={`${styles.card} ${styles.focusCard}`}><div className={styles.cardHeading}><div><span className={styles.eyebrow}>YOUR NEXT MOVE</span><h2>Needs your attention</h2></div><span className={styles.countBadge}>{insights.length}</span></div><p className={styles.focusIntro}>নতুন লিড ও ফলো-আপের অগ্রাধিকার।</p><div className={styles.focusList}>{insights.slice(0, 4).map(item => <Link key={item.key} href={href(item.href)} className={styles.focusItem}><span className={`${styles.focusIcon} ${styles[item.tone]}`}><CircleAlert size={17} /></span><div><strong>{item.title}</strong><p>{item.detail}</p></div><ChevronRight size={15} /></Link>)}{!insights.length && <div className={styles.empty}><CheckCheck size={30} /><strong>পর্যালোচনার তালিকা পরিষ্কার</strong><p>নির্ধারিত নিয়মে কোনো অগ্রাধিকার পাওয়া যায়নি।</p></div>}</div><button className={styles.textButton} onClick={() => openAssistant('আজ কোথায় আগে নজর দেব?')}>সম্পূর্ণ সারাংশ দেখুন <ArrowRight size={14} /></button></section>
      </div>
      <div className={styles.secondaryGrid}>
        <section className={styles.card}><div className={styles.cardHeading}><div><span className={styles.eyebrow}>CRM OVERVIEW</span><h2>Lead pipeline</h2><p>বর্তমান status অনুযায়ী · সব সময়ের</p></div><Link className={styles.cardIconLink} href={href(leadInboxHref())} aria-label="Open lead management"><ArrowUpRight size={19} /></Link></div><div className={styles.pipelineTotal}><strong>{number(data.leads)}</strong><span>total leads</span></div><div className={styles.pipelineBar} aria-label="Lead status distribution">{data.stages.map((stage, index) => stage.count > 0 ? <div key={stage.label} title={`${stage.label}: ${number(stage.count)}`} style={{ flex: stage.count, background: stageColors[index % stageColors.length] }} /> : null)}</div><div className={styles.stageList}>{data.stages.map((stage, index) => <div key={stage.label}><span><i style={{ background: stageColors[index % stageColors.length] }} />{stage.label}</span><strong>{number(stage.count)}</strong><small>{data.leads ? (stage.count / data.leads * 100).toFixed(1) : '0.0'}%</small></div>)}</div></section>
        <section className={styles.card}><div className={styles.cardHeading}><div><span className={styles.eyebrow}>BUSINESS OPERATIONS</span><h2>Processing progress</h2><p>পাসপোর্টের পৃথক ধাপের বর্তমান অবস্থা</p></div><Link className={styles.cardIconLink} href={href(role === 'Staff'||company==='alislah' ? `${root}/passports` : `${root}/passports/workflow`)} aria-label="Open passport records"><Layers3 size={20} /></Link></div><div className={styles.progressList}>{['medical', 'police', 'biometric', 'visa', 'manpower', 'ticket'].map(key => { const item = data.processing.find(row => row.key === key)!; return <div key={key}><div><span>{item.label}</span><strong>{number(item.count)}<small> / {number(data.passports)}</small></strong></div><div className={styles.progressTrack}><span style={{ width: `${data.passports ? item.count / data.passports * 100 : 0}%` }} /></div></div>; })}</div><details className={styles.allProcessing}><summary>সব processing stage দেখুন <ChevronRight size={14} /></summary><div>{data.processing.filter(item => item.key !== 'cleared').map(item => <div key={item.key}>{item.href && (company!=='alislah'||item.href.split('?')[0]!==`${root}/passports/workflow`) && role !== 'Staff' && canOpenManagementPath(role, item.href.split('?')[0]) ? <Link href={href(item.href)}>{item.label}</Link> : <span>{item.label}</span>}<strong>{number(item.count)}</strong></div>)}<div><span>Interview records</span><strong>{data.interviews === null ? 'তথ্য অনুপলব্ধ' : number(data.interviews)}</strong></div></div></details></section>
      </div>
      <section className={styles.operationsBar} aria-label="Connected modules"><Link href={href(`${root}/whatsapp-chat`)}><span className={styles.operationIcon}><MessageCircle size={20} /></span><div><strong>Customer inbox</strong><small>{number(data.conversations)} conversations · সব দৃশ্যমান channel</small></div><ArrowUpRight size={17} /></Link><Link href={href(role === 'Staff'||company==='alislah' ? `${root}/passports` : `${root}/passports/workflow`)}><span className={styles.operationIcon}><FileCheck2 size={20} /></span><div><strong>Passport workspace</strong><small>{number(data.passports)} passport records</small></div><ArrowUpRight size={17} /></Link></section>
    </>}
    <dialog ref={assistantDialog} className={styles.assistantDialog} aria-labelledby="data-assistant-title" onCancel={() => setAssistantOpen(false)} onClose={() => setAssistantOpen(false)}><div className={styles.dialogHeader}><div><span className={styles.eyebrow}>YOUR DATA, EXPLAINED</span><h2 id="data-assistant-title">ডাটা সহায়ক</h2></div><button className={styles.iconButton} aria-label="Close assistant" onClick={() => setAssistantOpen(false)}><X size={19} /></button></div><p className={styles.assistantIntro}>বর্তমান যাচাইকৃত snapshot থেকে নির্দিষ্ট মেট্রিকের উত্তর। কোনো external AI model বা স্বয়ংক্রিয় write চালু নেই।</p><div className={styles.suggestions}>{['আজ কোথায় আগে নজর দেব?', 'মোট lead কত?', 'Live Chat-এ কত conversation?', 'Visa processing কেমন?'].map(prompt => <button key={prompt} onClick={() => { setQuestion(prompt); setAsked(prompt); }}>{prompt}</button>)}</div>{asked && data && <div className={styles.answer} role="status"><div><Sparkles size={17} /><strong>{asked}</strong></div><p>{answerFromSnapshot(asked, data)}</p><small>উৎস: বর্তমান dashboard snapshot · {new Date(data.checkedAt).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}</small></div>}<form className={styles.assistantForm} onSubmit={event => { event.preventDefault(); if (question.trim()) setAsked(question.trim()); }}><Search size={17} /><input value={question} maxLength={300} onChange={event => setQuestion(event.target.value)} placeholder="Leads, chat বা follow-up নিয়ে প্রশ্ন করুন…" aria-label="Dashboard data question" /><button type="submit" disabled={!question.trim() || !data} aria-label="Show answer"><Send size={18} /></button></form></dialog>
  </div>;
}

function Metric({ icon, label, value, detail, href, color }: { icon: React.ReactNode; label: string; value: string; detail: string; href: string; color: string }) {
  return <Link className={styles.metric} href={href}><div className={styles.metricTop}><span>{label}</span><span className={`${styles.metricIcon} ${styles[color]}`}>{icon}</span></div><strong>{value}</strong><div className={styles.metricBottom}><span>{detail}</span><ArrowUpRight size={14} /></div></Link>;
}
