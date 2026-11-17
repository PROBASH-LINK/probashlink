'use client';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot, BriefcaseBusiness, Building2, Check, ChevronRight, Cpu, HelpCircle, LoaderCircle, Plus, RefreshCw, Save, Search, Send, Settings2, ShieldCheck, Sparkles, Pencil, Webhook, X } from 'lucide-react';
import { aiHref, aiSections, aiPrimarySections, aiLegacySections, type AiSection } from '@/lib/ai-center/navigation';
import { collections, fieldLabels, type AiRecord, type Collection } from '@/lib/ai-center/schema';
import { aiRequest, type AiSettings } from './client';
import Connections from './Connections';
import Operations from './Operations';
import CenterHub from './CenterHub';
import CommandConsole from './CommandConsole';
import TeachingStudio from './TeachingStudio';
import BusinessMemoryPanel from './BusinessMemoryPanel';
import LearningStudio from './LearningStudio';
import MedicalCheckPanel from './MedicalCheckPanel';
import styles from './ai-center.module.css';
import commandStyles from './command.module.css';
export const aiIcons = { automation: BriefcaseBusiness, agent: Bot, connect: Cpu, webhook: Webhook, moderation: ShieldCheck, jobs: BriefcaseBusiness, faqs: HelpCircle, info: Building2, settings: Settings2 };
export default function AiCenter({ section }: { section: AiSection }) {
  const current = aiSections.find(item => item.slug === section)!;
  const Icon = aiIcons[current.icon];
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [knowledgeRequest, setKnowledgeRequest] = useState(0);
  const [medicalRefresh, setMedicalRefresh] = useState('');
  const legacyPanel = useRef<HTMLDetailsElement>(null);
  const primary = section === 'workspace' || section === 'control';
  const renderTool = (slug: Collection | 'ai-agent' | 'connect-ai' | 'webhook') => slug === 'ai-agent' ? <Playground /> : slug === 'connect-ai' || slug === 'webhook' ? <Connections section={slug} /> : <Knowledge key={slug} resource={slug} />;
  function openKnowledge() {
    setKnowledgeRequest(value => value + 1);
    setLegacyOpen(true);
    requestAnimationFrame(() => {
      legacyPanel.current?.scrollIntoView({ behavior: 'auto', block: 'start' });
      legacyPanel.current?.querySelector<HTMLButtonElement>('[aria-label="Control sections"] button[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  return <div className={styles.center}>
    {!primary && <header className={styles.heading}><div className={styles.headingIcon}><Icon size={25} /></div><div><span className={styles.kicker}>AI LEARNING & QUALITY</span><h1>{current.label}</h1><p>{current.description}</p></div><span className={styles.verified}><ShieldCheck size={15} />Owner workspace</span></header>}
    {!primary && <nav className={styles.tabs} aria-label="AI Command Center pages">{aiPrimarySections.map(item => { const ItemIcon = aiIcons[item.icon]; return <Link key={item.slug} href={aiHref(item.slug)}><ItemIcon size={16} />{item.label}</Link>; })}</nav>}
    {section === 'workspace' && <MedicalCheckPanel key="alislah" company="alislah" refreshToken={medicalRefresh} />}
    {primary ? <LearningStudio company="alislah" /> : section === 'automation' ? <Operations /> : section === 'ai-agent' ? <Playground /> : section === 'connect-ai' || section === 'webhook' ? <Connections section={section} /> : 'resource' in current ? <Knowledge key={current.resource} resource={current.resource} /> : null}
    <details ref={legacyPanel} open={legacyOpen} className={commandStyles.legacy} onToggle={event => setLegacyOpen(event.currentTarget.open)}><summary>{primary ? section === 'workspace' ? 'Operations, delivery ও আগের সব টুল' : 'Assignment, automation ও বিস্তারিত নিয়ন্ত্রণ' : 'AI Center-এর অন্যান্য টুল'}</summary>{legacyOpen && <div className={commandStyles.legacyBody}>{primary && <>{section === 'workspace' ? <CommandConsole onMedicalRefresh={setMedicalRefresh} /> : <><TeachingStudio onOpenKnowledge={openKnowledge} /><BusinessMemoryPanel /></>}</>}{primary && <CenterHub key={`${section}-${knowledgeRequest}`} page={section} defaultTab={section === 'control' && knowledgeRequest > 0 ? 'knowledge' : undefined} renderTool={renderTool} />}<nav className={commandStyles.legacyLinks} aria-label="Original AI Center menus">{aiLegacySections.map(item => <Link key={item.slug} href={aiHref(item.slug)} aria-current={item.slug === section ? 'page' : undefined}>{item.label}</Link>)}</nav></div>}</details>
  </div>;
}
function Knowledge({ resource }: { resource: Collection }) {
  const config = collections[resource];
  const query = useQuery({ queryKey: ['ai-center', resource], queryFn: () => aiRequest<{rows: AiRecord[]}>(resource), retry: false, staleTime: 15_000 });
  const [search, setSearch] = useState(''), [draft, setDraft] = useState<Record<string, string>>({}), [editing, setEditing] = useState<AiRecord | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const editor = useRef<HTMLDialogElement>(null);
  const rows = query.data?.rows || [];
  const fields = Object.keys(config.fields);
  const filtered = rows.filter(row => fields.some(key => String(row[key] || '').toLowerCase().includes(search.toLowerCase())));
  const open = (row: AiRecord | null) => { setEditing(row); setDraft(Object.fromEntries(fields.map(key => [key, String(row?.[key] || '')]))); setError(''); editor.current?.showModal(); };
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { await aiRequest(resource, editing ? 'PATCH' : 'POST', editing ? { id: editing.id, version: editing._version, values: draft } : draft); await query.refetch(); editor.current?.close(); }
    catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  }
  async function toggle(row: AiRecord) {
    setBusy(true); setError('');
    try { await aiRequest(resource, 'PATCH', { id: row.id, version: row._version, values: { is_active: !row.is_active } }); await query.refetch(); }
    catch (error) { setError((error as Error).message); } finally { setBusy(false); }
  }

  return <>
    {resource === 'instructions' && <><TrainingMode /><p className={styles.modeNote}>অভ্যন্তরীণ নির্দেশিকা শুধু আপনার workspace-এ থাকবে। গ্রাহকের AI-কে Jobs, FAQs ও Company Info-এর অনুমোদিত প্রকাশযোগ্য তথ্য দেওয়া হয়। এখানে রাখা গোপন তথ্য গ্রাহকের prompt-এ যোগ হয় না।</p></>}
    <section className={styles.panel}>
      <div className={styles.toolbar}><div><h2>{config.title}</h2><p>{query.data ? `${rows.length}টি সংরক্ষিত record` : 'বর্তমান তথ্য লোড হচ্ছে'}</p></div><div className={styles.toolbarActions}><button className={styles.secondary} onClick={() => query.refetch()} disabled={query.isFetching} aria-label="Refresh AI records"><RefreshCw size={16}/></button><button className={styles.primary} disabled={query.isPending || query.isError} onClick={() => open(null)}><Plus size={17} />নতুন যোগ করুন</button></div></div>
      <label className={styles.search}><Search size={17}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder={`${config.title} খুঁজুন…`} aria-label={`Search ${config.title}`} /></label>
      {query.isPending ? <div className={styles.empty}><LoaderCircle className={styles.spin} />তথ্য লোড হচ্ছে…</div> : query.error ? <p role="alert" className={styles.error}>{query.error.message}</p> : !filtered.length ? <div className={styles.empty}>{search ? 'এই নামে কোনো তথ্য পাওয়া যায়নি।' : 'এখনো কোনো তথ্য যোগ করা হয়নি।'}</div> : <div className={styles.records}>{filtered.map(row => <article key={row.id} className={styles.record}><div className={styles.recordTitle}><div><h3>{String(row[fields[0]])}</h3>{config.active && <span className={styles.pill} data-active={Boolean(row.is_active)}>{row.is_active ? 'Active' : 'Paused'}</span>}</div><div className={styles.recordActions}><button className={styles.iconButton} onClick={() => open(row)} aria-label={`Edit ${String(row[fields[0]])}`}><Pencil size={16}/></button></div></div><dl className={styles.recordFields}>{fields.slice(1).filter(key => row[key]).map(key => <div key={key}><dt>{fieldLabels[key]}</dt><dd>{String(row[key])}</dd></div>)}</dl>{config.active && <button disabled={busy} className={styles.textButton} onClick={() => toggle(row)}>{row.is_active ? 'Pause' : 'Activate'}<ChevronRight size={14}/></button>}</article>)}</div>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
    <dialog ref={editor} className={styles.dialog} aria-labelledby="ai-editor-title" onCancel={event => { if (busy) event.preventDefault(); }}><header><h2 id="ai-editor-title">{editing ? 'তথ্য সম্পাদনা' : 'নতুন তথ্য'} · {config.title}</h2><button className={styles.iconButton} disabled={busy} aria-label="Close editor" onClick={() => editor.current?.close()}><X size={20}/></button></header><form onSubmit={save}><fieldset disabled={busy} className={styles.fields}>{fields.map(key => <label key={key}>{fieldLabels[key]}{(config.required as readonly string[]).includes(key) ? ' *' : ''}{(config.fields as Record<string, number>)[key] > 1000 ? <textarea rows={5} value={draft[key] || ''} required={(config.required as readonly string[]).includes(key)} maxLength={(config.fields as Record<string, number>)[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}/> : <input value={draft[key] || ''} required={(config.required as readonly string[]).includes(key)} maxLength={(config.fields as Record<string, number>)[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}/>}</label>)}</fieldset>{error && <p role="alert" className={styles.error}>{error}</p>}<footer><button type="button" className={styles.secondary} disabled={busy} onClick={() => editor.current?.close()}>বাতিল</button><button className={styles.primary} disabled={busy}>{busy ? <LoaderCircle className={styles.spin} size={16}/> : <Save size={16}/>}সেভ করুন</button></footer></form></dialog>

  </>;
}
function TrainingMode() {
  const query = useQuery({ queryKey: ['ai-center', 'settings'], queryFn: () => aiRequest<AiSettings>('settings'), retry: false });
  return <section className={styles.modeNote}><ShieldCheck size={21}/><div><strong>{query.data ? query.data.settings.training_mode === 'true' ? 'Training / human review' : 'Automatic mode নির্বাচিত' : 'AI mode'}</strong><p>Channel-এর live readiness ও human takeover Webhook পেজে নিয়ন্ত্রণ করুন।</p></div><Link href={aiHref('webhook')}>Channel control <ChevronRight size={15}/></Link></section>;
}
function Playground() {
  const [messages, setMessages] = useState<{role:'user'|'ai';text:string;sources?:string[]}[]>([]), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const query = useQuery({ queryKey: ['ai-center', 'settings'], queryFn: () => aiRequest<AiSettings>('settings'), retry: false });
  const end = useRef<HTMLDivElement>(null);
  async function send(event: FormEvent) {
    event.preventDefault(); if (!message.trim() || busy) return;
    const text = message.trim(); setError(''); setBusy(true);
    try { const result = await aiRequest<{reply:string;sources:string[]}>('playground','POST',{message:text,history:messages.slice(-16).map(({role,text})=>({role,text}))}); setMessages(previous => [...previous, {role:'user',text}, {role:'ai',text:result.reply,sources:result.sources}]); setMessage(''); requestAnimationFrame(()=>end.current?.scrollIntoView({behavior:'auto',block:'nearest'})); }
    catch(error){ setError((error as Error).message); } finally {setBusy(false);}
  }
  return <div className={styles.playground}><section className={styles.chat}><header><div><Bot size={22}/><div><h2>AI Agent Playground</h2><p>{(query.data?.settings.ai_provider==='openai'?query.data?.settings.openai_model:query.data?.settings.gemini_model) || 'Connect AI থেকে model নির্বাচন করুন'}</p></div></div></header><div className={styles.messages} aria-live="polite">{!messages.length && <div className={styles.welcome}><span><Sparkles size={28}/></span><h2>আপনার AI agent-কে যাচাই করুন</h2><p>Jobs, FAQs ও কোম্পানির বর্তমান তথ্য দিয়ে প্রশ্নের উত্তর পরীক্ষা করুন।</p><div>{['কোম্পানির অফিস কোথায়?','বর্তমানে কী কী চাকরি আছে?','ভিসা প্রসেসিং সম্পর্কে বলুন'].map(text=><button key={text} onClick={()=>setMessage(text)}>{text}<ChevronRight size={15}/></button>)}</div></div>}{messages.map((item,index)=><article key={index} data-role={item.role} className={styles.message}><strong>{item.role==='user'?'আপনি':'AI Agent'}</strong><p>{item.text}</p>{Boolean(item.sources?.length)&&<small><Check size={12}/>Source: {item.sources?.map(s=>s==='jobs'?'AI Jobs':s==='faqs'?'FAQs':'Company Info').join(' · ')}</small>}</article>)}{busy&&<p className={styles.working}><LoaderCircle size={16} className={styles.spin}/>উত্তর তৈরি হচ্ছে…</p>}<div ref={end}/></div>{(error||query.error)&&<p role="alert" className={styles.error}>{error||query.error?.message}</p>}<form className={styles.composer} onSubmit={send}><label className="sr-only" htmlFor="ai-message">Agent-এর জন্য প্রশ্ন</label><textarea id="ai-message" value={message} maxLength={4000} rows={2} onChange={e=>setMessage(e.target.value)} placeholder="আপনার প্রশ্ন লিখুন…" disabled={busy}/><button className={styles.primary} disabled={busy||!message.trim()||!query.data?.configured[query.data?.settings.ai_provider==='openai'?'openai_api_key':'gemini_api_key']} aria-label="Ask AI agent"><Send size={18}/></button></form></section><aside className={styles.contextPanel}><span className={styles.kicker}>AGENT KNOWLEDGE</span><h3>আপনার নিয়ন্ত্রণে</h3><p>এখানে Jobs, FAQs ও Company Info-এর বর্তমান লেখা পরীক্ষা করা হয়; গ্রাহকের জন্য ব্যবহার করতে আলাদা knowledge approval প্রয়োজন। গোপন নির্দেশিকা ও ব্যবসার স্মৃতি এই পরীক্ষায় দেওয়া হয় না। কোনো গ্রাহককে বার্তা পাঠানো হয় না।</p>{aiSections.filter(item=>'resource'in item&&item.slug!=='auto-mod').map(item=><Link key={item.slug} href={aiHref(item.slug)}><span>{item.label}<small>{item.description}</small></span><ChevronRight size={16}/></Link>)}<Link className={styles.providerLink} href={aiHref('connect-ai')}><Cpu size={18}/>Model ও connection</Link></aside></div>;
}
