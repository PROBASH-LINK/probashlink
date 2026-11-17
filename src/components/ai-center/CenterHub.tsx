'use client';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { aiRequest } from './client';
import Operations from './Operations';
import WhatsAppHealth from './WhatsAppHealth';
import type { Collection } from '@/lib/ai-center/schema';
import styles from './ai-center.module.css';
import css from './hub.module.css';
type Tool=Collection|'ai-agent'|'connect-ai'|'webhook';
type Conversation={id:string;contact_name:string;is_ai_active:boolean;last_message_at:string};
type Ops={config:{enabled:boolean;last_tick:string|null};summary:{leads:number;awaiting_acceptance:number;staff:{overdue:number}[]};work_total:number;work:{accepted_at:string|null}[];events:{state:string;delivery?:{state:string}[]|null}[]};
const workspaceTabs=[['overview','Overview'],['conversations','Conversations'],['delivery','Delivery Monitor'],['performance','Performance']] as const;
const controlTabs=[['assignment','Assignment Rules'],['followup','Follow-up Automation'],['knowledge','Knowledge & Offers'],['connections','Connections']] as const;
const tools:[Tool,string][]=[['jobs','AI Jobs / Offers'],['faqs','FAQs'],['info','Company Info'],['instructions','AI Settings / Reply rules'],['moderation','Auto Mod'],['ai-agent','AI Agent Playground']];
export default function CenterHub({page,renderTool,defaultTab}:{page:'workspace'|'control';renderTool:(tool:Tool)=>ReactNode;defaultTab?:'knowledge'}){
 const [tab,setTab]=useState(defaultTab||(page==='workspace'?'overview':'assignment')),[tool,setTool]=useState<Tool>('jobs'),[connection,setConnection]=useState<Tool>('connect-ai');
 const ops=useQuery({queryKey:['ai-center','operations'],queryFn:()=>aiRequest<Ops>('operations'),enabled:page==='workspace',refetchInterval:30000,retry:false});
 const conversations=useQuery({queryKey:['ai-center','conversations'],queryFn:()=>aiRequest<{rows:Conversation[]}>('conversations'),enabled:page==='workspace',refetchInterval:30000,retry:false});
 const channels=useQuery({queryKey:['ai-center','channels'],queryFn:()=>aiRequest<{queue:Record<string,number>}>('channels'),enabled:page==='workspace',refetchInterval:30000,retry:false});
 const aiCount=conversations.data?.rows.filter(c=>c.is_ai_active).length;
 const overdue=ops.data?.summary.staff.reduce((n,s)=>n+s.overdue,0);
 const failures=channels.data?(channels.data.queue.failed||0)+(channels.data.queue.review||0):undefined;
 return <div className={css.hub}>
  <nav className={css.tabs} aria-label={page==='workspace'?'Operations sections':'Control sections'}>{(page==='workspace'?workspaceTabs:controlTabs).map(([id,label])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
  {page==='workspace'&&[ops.error,conversations.error,channels.error].filter(Boolean).map((e,i)=><p key={i} role="alert" className={styles.error}>{e?.message}</p>)}
  {tab==='overview'&&<><section className={css.intro}><div><span>AI WORKSPACE</span><h2>আজকের কাজ এক নজরে</h2><p>{ops.data?ops.data.config.enabled?'অটোমেশন চালু':'অটোমেশন বিরতিতে':'অটোমেশনের অবস্থা লোড হচ্ছে'} · সময়সীমা, কথোপকথন ও ডেলিভারির বর্তমান তথ্য</p></div><Link href="/admin/ai/control?company=alislah">নিয়ম পরিচালনা →</Link></section>
   <div className={css.cards}>{[['নতুন লিড',ops.data?.summary.leads,'আজ তৈরি হয়েছে'],['AI কথোপকথন',aiCount,'সাম্প্রতিক সর্বোচ্চ ১০০ চ্যাটে AI চালু'],['দায়িত্ব গ্রহণ অপেক্ষমাণ',ops.data?.work.filter(w=>!w.accepted_at).length,'সক্রিয় তালিকার সর্বোচ্চ ২০০ দায়িত্বে'],['Overdue',overdue,'অটোমেশনে প্রথম কলের সময়সীমা পার'],['Queue failure / review',failures,'Live channel queue · যাচাই প্রয়োজন']].map(([label,value,detail])=><article key={String(label)}><span>{label}</span><strong>{value??'—'}</strong><small>{detail}</small></article>)}</div>
   <section className={styles.panel}><h3>কাজের জায়গা</h3><div className={css.shortcuts}><button onClick={()=>setTab('conversations')}>Conversations<span>AI ও human mode দেখুন</span></button><button onClick={()=>setTab('delivery')}>Delivery Monitor<span>Queue, রিপোর্ট ও send failure</span></button><button onClick={()=>setTab('performance')}>Performance<span>স্টাফ ও উৎসের ফলাফল</span></button></div></section>
   <Operations compact view="work"/>
  </>}
  {tab==='conversations'&&<section className={styles.panel}><div className={styles.toolbar}><div><h2>Conversations</h2><p>সাম্প্রতিক সর্বোচ্চ ১০০টি কথোপকথন। AI চালু মানে উত্তর দেওয়ার অনুমতি আছে; Human mode মানে AI বিরতিতে।</p></div><Link className={styles.primary} href="/management/dashboard/whatsapp-chat">Live Chat খুলুন</Link></div><p className={css.note}>স্টাফ এখন টাইপ করছেন বা handover অপেক্ষমাণ—এই পৃথক live status বর্তমান তালিকায় পাওয়া যায় না। দায়িত্ব গ্রহণের তালিকা Overview-তে আছে।</p>
   <div className={css.table}><table><thead><tr><th>গ্রাহক</th><th>Mode</th><th>সর্বশেষ মেসেজ</th></tr></thead><tbody>{conversations.data?.rows.map(c=><tr key={c.id}><td>{c.contact_name||'নাম নেই'}</td><td><span className={css.badge} data-active={c.is_ai_active}>{c.is_ai_active?'AI চালু':'Human mode'}</span></td><td>{c.last_message_at?new Date(c.last_message_at).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka'}):'—'}</td></tr>)}</tbody></table></div>{conversations.isPending&&<p>কথোপকথন লোড হচ্ছে…</p>}
   <details className={css.legacy}><summary>Human takeover ও পুরোনো Webhook controls</summary>{renderTool('webhook')}</details>
  </section>}
  {tab==='delivery'&&<><section className={styles.panel}><div className={styles.toolbar}><div><h2>Delivery Monitor</h2><p>Meta / UltraMsg-এর বিদ্যমান পাঠানোর নিয়ম বহাল আছে। Queued বা sent মানেই delivered নয়।</p></div><WhatsAppHealth/></div>{channels.error&&<p role="alert" className={styles.error}>{channels.error.message}</p>}<div className={css.cards}>{['queued','processing','sending','sent','review','paused'].map(state=><article key={state}><span>{state==='sent'?'Accepted / sent':state}</span><strong>{channels.data?.queue[state]??(channels.data?0:'—')}</strong></article>)}</div><p className={css.note}>এগুলো worker queue-এর অবস্থা। নিচের delivery receipt-এ delivered, read বা failed দেখা যাবে। আলাদা provider শনাক্ত না হলে অনুমান করে Meta/UltraMsg লেখা হয় না।</p><Link href="/management/dashboard/whatsapp-chat">মেসেজভিত্তিক delivery দেখুন →</Link></section><Operations compact view="reports"/></>}
  {tab==='performance'&&<Operations compact view="results"/>}
  {tab==='assignment'&&<><section className={styles.panel}><h2>Assignment Rules</h2><p className={css.note}>Lead allocation চালু থাকা, ছুটিতে না থাকা এবং দৈনিক সীমা শেষ না হওয়া স্টাফদের মধ্যে কম অসম্পূর্ণ কাজ থাকা স্টাফ বেছে নেয়; সমান হলে random। আগের দায়িত্বপ্রাপ্ত স্টাফ থাকলে তাঁকে বহাল রাখে।</p><div className={css.shortcuts}><Link href="/management/dashboard/staff-list">Staff directory<span>স্টাফের মূল availability</span></Link><Link href="/admin/ai/workspace?company=alislah">দায়িত্ব গ্রহণ ও ভিজিট<span>সক্রিয় অ্যাসাইনমেন্ট পরিচালনা</span></Link></div></section><Operations compact view="rules" rulesSection="schedule"/></>}
  {tab==='followup'&&<><section className={styles.panel}><h2>Follow-up Automation</h2><p className={css.note}>উত্তর না পেলে ১ ও ৩ দিন পর reminder। গ্রাহকের মেসেজে সম্মতি প্রয়োজন; STOP এলে বন্ধ। নির্ধারিত future follow-up date অক্ষত থাকে।</p><div className={css.shortcuts}><Link href="/management/dashboard/follow-ups">Follow-ups খুলুন<span>আজকের কাজ ও missed / overdue</span></Link><Link href="/admin/ai/workspace?company=alislah">ভিজিট ও গ্রাহকের সম্মতি<span>লিডের পরিচালনা থেকে পরিবর্তন করুন</span></Link></div></section><Operations compact view="rules" rulesSection="schedule"/></>}
  {tab==='knowledge'&&<><Operations compact view="rules" rulesSection="knowledge"/><nav className={css.tabs} aria-label="Knowledge and existing tools">{tools.map(([id,label])=><button key={id} aria-pressed={tool===id} onClick={()=>setTool(id)}>{label}</button>)}</nav>{renderTool(tool)}</>}
  {tab==='connections'&&<><nav className={css.tabs} aria-label="Connection tools">{([['connect-ai','Connect AI'],['webhook','Webhook / Channels']] as const).map(([id,label])=><button key={id} aria-pressed={connection===id} onClick={()=>setConnection(id)}>{label}</button>)}</nav>{renderTool(connection)}</>}
 </div>;
}
