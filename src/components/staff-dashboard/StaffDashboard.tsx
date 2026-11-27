'use client';
import Link from 'next/link';
import InquiryNotifications from '@/components/notifications/InquiryNotifications';
import {useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {ArrowRight,CalendarCheck,CalendarClock,Check,CheckCheck,ChevronLeft,ChevronRight,ClipboardList,Clock3,Ellipsis,FileCheck2,FileText,Filter,Info,Layers3,LayoutGrid,List,MessageCircle,RefreshCw,Search,ShieldCheck,UserRound,UsersRound,X,Zap} from 'lucide-react';
import {companyLabels,type CompanyId} from '@/lib/companies/catalog';
import {dhakaTaskDay,leadTaskState,taskLabels,taskPriority,priorityLabels,type TaskState} from '@/lib/staff-work/tasks';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {useStaffLanguage} from './StaffPreferences';
import {staffHref} from './navigation';
import {orderStaffTasks,staffStates,type StaffOrder,type StaffDestination,type StaffFilter,type StaffSnapshot,type StaffTask} from './model';
import s from './staff.module.css';
type Props={company:CompanyId;profile?:ManagementProfile;data:StaffSnapshot|null;loading:boolean;error:string|null;denied:boolean;filter:StaffFilter;onFilter:(value:StaffFilter)=>void;query:string;onQuery:(value:string)=>void;page:number;onPage:(value:number)=>void;onRefresh:()=>void;onReset?:()=>void;preview?:boolean;workflowTasks?:ReactNode};
const metricIcons={assigned:UsersRound,today:CalendarCheck,verified:Layers3,overdue:Clock3};
const workKinds={
 lead:{bn:'লিড',en:'Lead',icon:UsersRound},
 passport:{bn:'ডকুমেন্ট',en:'Document',icon:FileText},
 appointment:{bn:'অ্যাপয়েন্টমেন্ট',en:'Appointment',icon:CalendarClock},
};
const quickActions=[
 {id:'followups',bn:'ফলো-আপ করুন',en:'Follow-ups',icon:CalendarClock},
 {id:'passports',bn:'পাসপোর্ট দেখুন',en:'View passports',icon:FileText},
 {id:'inbox',bn:'ইনবক্স খুলুন',en:'Open inbox',icon:MessageCircle},
 {id:'leads',bn:'আমার লিড দেখুন',en:'My leads',icon:UsersRound},
 {id:'services',bn:'পেইড সার্ভিস',en:'Paid services',icon:FileCheck2},
] as const;
const bengaliStatuses=new Map([
 ['New','নতুন'],['Contacted','যোগাযোগ হয়েছে'],['Interested','আগ্রহী'],
 ['Will Visit Office','অফিসে আসবেন'],['Verified','যাচাইকৃত'],['Not Interested','আগ্রহী নন'],
 ['Recycled','পুনরায় তালিকাভুক্ত'],['Documents needed','ডকুমেন্ট বাকি'],['Awaiting confirmation','নিশ্চিতকরণ বাকি'],
]);
const filters=[{id:'all',bn:'সব সময়',en:'Any date'},{id:'today',bn:'আজকের',en:'Today'},{id:'overdue',bn:'সময় পেরিয়েছে',en:'Overdue'},{id:'new',bn:'নতুন লিড',en:'New leads'}] as const;
export function StaffContent({company,profile,data,loading,error,denied,filter,onFilter,query,onQuery,page,onPage,onRefresh,onReset,preview=false,workflowTasks}:Props){
 const {language}=useStaffLanguage(),t=(bn:string,en:string)=>language==='bn'?bn:en;
 const statusLabel=(value:string)=>language==='bn'?bengaliStatuses.get(value)??value:value;
 const [searchDraft,setSearchDraft]=useState({query,draft:query});
 const draft=searchDraft.query===query?searchDraft.draft:query;
 const clearSearch=()=>{setSearchDraft({query:'',draft:''});onQuery('');};
 const [selectedId,setSelectedId]=useState<string|null>(null),[tab,setTab]=useState<'summary'|'documents'|'chat'|'activity'>('summary'),[order,setOrder]=useState<StaffOrder>('source'),[layout,setLayout]=useState<'cards'|'list'>('list');
 const [status,setStatus]=useState(''),[kind,setKind]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),returnFocus=useRef<HTMLElement|null>(null);
 const readableData=!loading&&!error&&!denied?data:null;
 const tasks=readableData?.tasks??[];
 const today=readableData?dhakaTaskDay(new Date(readableData.checkedAt)):'';
 const progress=(task:StaffTask)=>leadTaskState(task.status,task.dueDate,today);
 const priority=(task:StaffTask)=>taskPriority(progress(task),task.dueDate,today);
 const taskStatuses:TaskState[]=['pending','in-progress','overdue','completed'];
 const statuses=[...new Set(tasks.map(task=>task.status))];
 const kinds=[...new Set(tasks.map(task=>task.kind))];
 const filterStatus=status.startsWith('task:')||statuses.includes(status)?status:'';
 const filterKind=kinds.find(value=>value===kind)??'';
 const orderedTasks=orderStaffTasks(tasks.filter(task=>(!filterStatus||task.status===filterStatus||`task:${progress(task)}`===filterStatus)&&(!filterKind||task.kind===filterKind)),order);
 const selected=tasks.find(row=>row.id===selectedId)??null;
 const counts=new Map(readableData?.metrics.map(metric=>[metric.id,metric.value]));
 const assigned=counts.get('assigned'),verified=counts.get('verified');
 const verifiedPercent=assigned!=null&&assigned>0&&verified!=null?Math.floor(verified/assigned*1000)/10:null;
 const pages=data?.total!=null?Math.ceil(data.total/data.pageSize):0;
 const todayTasks=filter==='today'&&!query?tasks.filter(task=>task.dueDate):[];
 const metricFilter={assigned:'all',today:'today',overdue:'overdue'} as const;
 const locale=language==='bn'?'bn-BD':'en-GB';
 const number=(value:number|null)=>value===null?'—':value.toLocaleString(locale);
 function due(task:StaffTask){if(!task.dueDate)return t('সময় নির্ধারিত নেই','No follow-up date');return new Date(`${task.dueDate.slice(0,10)}T12:00:00+06:00`).toLocaleDateString(locale,{day:'numeric',month:'short'})+(task.dueTime?` · ${task.dueTime}`:'');}
 function openTask(task:StaffTask){setSelectedId(task.id);setTab('summary');returnFocus.current=document.activeElement as HTMLElement|null;dialog.current?.showModal();}
 function link(destination:StaffDestination,label:string,primary=false,recordId?:string){const href=staffHref(company,destination,recordId);return href?<Link prefetch={false} className={primary?s.primary:s.secondary} href={href}>{label}<ArrowRight size={17}/></Link>:null;}
 function conversation(){const chat=preview?selected?.conversation:undefined;return <section className={s.conversation} aria-label={t('কাজের কথোপকথন','Work conversation')}><header className={s.conversationHeader}><MessageCircle size={19}/><strong>{chat?chat.channel==='whatsapp'?'WhatsApp':chat.channel==='messenger'?'Messenger':'Website chat':t('কথোপকথন','Conversation')}</strong>{chat&&<span className={s.badge}>{t('দায়িত্বে: ','Assigned: ')+chat.owner}</span>}</header>{chat?<><p className={s.chatNotice}>{chat.aiState==='paused'?t('AI উত্তর বিরতিতে · মানুষের উত্তর ইনবক্সে','AI paused · Reply in the inbox'):t('নমুনা কথোপকথন','Sample conversation')}</p><div className={s.chatMessages}>{chat.messages.map(message=><div className={s.chatBubble} data-from={message.from} key={message.id}><p>{message.body[language]}</p><small>{new Date(message.at).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</small></div>)}</div></>:<p className={s.notice}>{t('এই রেকর্ডের কথোপকথন স্বয়ংক্রিয়ভাবে যুক্ত নেই। নিজের বরাদ্দ করা কথোপকথন ইনবক্সে খুলুন।','A conversation has not been linked to this record. Open your assigned conversation in the inbox.')}</p>}<div className={s.chatComposer}><span>{t('ইনবক্সে উত্তর লিখুন…','Write your reply in the inbox…')}</span>{link('inbox',t('ইনবক্স খুলুন','Open inbox'),true)}</div></section>;}
 const detail=selected?<>
  <header className={s.detailHeader}><span className={s.eyebrow}>{selected.reference} · {selected.customer}</span><div className={s.detailChips}><span>{companyLabels[company]}</span><span><UserRound size={13}/>{selected.owner}</span></div><h2>{selected.title[language]}</h2><span className={s.badge} data-tone={selected.state}>{preview&&selected.state==='done'?t('সম্পন্ন','Completed'):staffStates[selected.state][language]}</span></header>
  <div className={s.detailTabs} role="group" aria-label={t('কাজের তথ্য','Work information')}>{([{id:'summary',bn:'সারাংশ',en:'Summary'},{id:'documents',bn:'ডকুমেন্ট',en:'Documents'},{id:'chat',bn:'চ্যাট',en:'Chat'},{id:'activity',bn:'আপডেট',en:'Activity'}] as const).map(item=><button key={item.id} type="button" className={s.tab} data-active={tab===item.id} aria-pressed={tab===item.id} onClick={()=>setTab(item.id)}>{item[language]}</button>)}</div>
  <div className={s.detailBody}>{tab==='summary'?<div className={s.summaryLayout}><div><p>{selected.description[language]}</p><dl className={s.detailMeta}><div><dt>{t('গ্রাহক','Customer')}</dt><dd>{selected.customer}</dd></div><div><dt>{t('দায়িত্বপ্রাপ্ত','Assigned to')}</dt><dd>{selected.owner}</dd></div><div><dt>{t('পরবর্তী যোগাযোগ','Next follow-up')}</dt><dd>{due(selected)}</dd></div>{selected.visitDate&&<div><dt>{t('অফিসে সাক্ষাৎ','Office appointment')}</dt><dd><time dateTime={selected.visitDate}>{new Date(selected.visitDate+'T12:00:00+06:00').toLocaleDateString(locale,{dateStyle:'medium',timeZone:'Asia/Dhaka'})}</time></dd></div>}<div><dt>{t('বর্তমান অবস্থা','Current status')}</dt><dd>{selected.status}</dd></div></dl><div className={s.notice}><Info size={18}/><span>{t('পরবর্তী আপডেট দেওয়ার জন্য কাজের মূল পেজ খুলুন।','Open the original record to add your next update.')}</span></div></div><div className={s.summaryConversation}>{conversation()}</div></div>:tab==='documents'?<><h3>{t('কাজের ডকুমেন্ট','Work documents')}</h3>{selected.documents.length?<ul className={s.documentList}>{selected.documents.map(doc=><li className={s.documentRow} key={doc.id}><FileText size={23}/><div><strong>{doc.label[language]}</strong><small>{doc.state[language]}</small></div></li>)}</ul>:<div className={s.notice}><FileText size={20}/><span>{t('ডকুমেন্টের তালিকা ও আপলোডের জন্য মূল রেকর্ড খুলুন।','Open the original record to view documents and upload files.')}</span></div>}</>:tab==='chat'?conversation():<><h3>{t('রেকর্ডের আপডেট','Record activity')}</h3>{selected.activity.length?<ol className={s.eventList}>{selected.activity.map(event=><li key={event.id}><span className={s.eventDot}><Check size={11}/></span><div><strong>{event.label[language]}</strong>{event.at&&<small>{new Date(event.at).toLocaleString(locale,{timeZone:'Asia/Dhaka',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small>}</div></li>)}</ol>:<p>{t('বিস্তারিত আপডেট মূল রেকর্ডে দেখুন।','View the activity in the original record.')}</p>}</>}</div>
  <div className={s.detailActions}>{link(selected.destination,t('মূল রেকর্ড খুলুন','Open original record'),true,selected.recordId)}{link('inbox',t('আমার ইনবক্স','My inbox'))}</div>
 </>:<div className={s.empty}><ClipboardList size={28}/><h3>{t('একটি কাজ বেছে নিন','Choose a work item')}</h3><p>{t('কাজের বিস্তারিত এখানে দেখুন।','See the details here.')}</p></div>;
 return <>
  <div className={s.todayHero}>
   <CalendarCheck className={s.heroIcon} size={48} aria-hidden="true"/>
   <div><h1><span>STAFF WORKSPACE</span>{t('আজকের কাজ','Today’s work')}</h1><p>{t('আজকের লিড, ফলো-আপ ও পরবর্তী করণীয় এক জায়গায় দেখুন।','See today’s leads, follow-ups and next actions in one place.')}</p></div>
  </div>
  {!preview && profile?.role==='Staff' && <InquiryNotifications key={company+':'+profile.id} company={company} scope="staff" language={language} compact/>}
  {workflowTasks}
  {denied?<div className={s.error} role="alert"><ShieldCheck size={24}/><h2>{t('অনুমোদিত স্টাফ অ্যাকাউন্ট প্রয়োজন','A verified Staff account is required')}</h2><p>{t('আপনার স্টাফ অ্যাকাউন্ট দিয়ে আবার চেষ্টা করুন।','Please try again with your Staff account.')}</p><button type="button" className={s.secondary} onClick={onRefresh}>{t('আবার চেষ্টা করুন','Try again')}</button></div>:error?<div className={s.error} role="alert"><Info size={23}/><h2>{t('কাজের তথ্য আনা যায়নি','Could not load your work')}</h2><p>{t('সংযোগ ঠিক হলে আবার চেষ্টা করুন।','Please retry when the connection is available.')}</p><button type="button" className={s.secondary} onClick={onRefresh}><RefreshCw size={16}/>{t('আবার চেষ্টা করুন','Try again')}</button></div>:loading||!data?<div className={s.empty} role="status"><span className={s.spinner}/><h2>{t('আপনার কাজ আনা হচ্ছে…','Loading your work…')}</h2></div>:<>
  <div className={s.todayMetrics}>
   {[...data.metrics].sort((a,b)=>Object.keys(metricIcons).indexOf(a.id)-Object.keys(metricIcons).indexOf(b.id)).map(metric=>{
    const Icon=metricIcons[metric.id as keyof typeof metricIcons]??Layers3;
    const target=metricFilter[metric.id as keyof typeof metricFilter];
    const content=<><span className={s.kpiIcon}><Icon size={34}/></span><span className={s.kpiCopy}><strong>{metric.label[language]}</strong><small>{metric.note[language]}</small></span><b>{number(metric.value)}</b>{target&&<span className={s.kpiArrow}><ArrowRight size={16}/></span>}</>;
    return target?<button key={metric.id} type="button" className={s.kpi} data-metric={metric.id} onClick={()=>{setStatus('');setKind('');onFilter(target);}}>{content}</button>:<div key={metric.id} className={s.kpi} data-metric={metric.id}>{content}</div>;
   })}
  </div>
  <div className={s.todayGrid}>
   <div className={s.queue}>
    <form className={s.todayTools} onSubmit={event=>{event.preventDefault();onQuery(draft);}}>
     <label className={s.search}><Search size={21}/><input aria-label={t('নিজের কাজ খুঁজুন','Search your work')} placeholder={t('গ্রাহকের নাম বা মোবাইল…','Customer name or phone…')} value={draft} onChange={event=>setSearchDraft({query,draft:event.target.value})} maxLength={120}/>{draft&&<button type="button" aria-label={t('সার্চ মুছুন','Clear search')} onClick={clearSearch}><X size={16}/></button>}</label>
     <label className={s.filterPill}><CalendarCheck size={17}/><select aria-label={t('সময়ের ফিল্টার','Date filter')} value={filter} onChange={event=>{setStatus('');setKind('');onFilter(event.target.value as StaffFilter);}}>{filters.map(item=><option key={item.id} value={item.id}>{item[language]}</option>)}</select></label>
     <label className={s.filterPill}><Layers3 size={17}/><select aria-label={t('এই পাতার কাজের ধরন','Work type on this page')} value={filterKind} onChange={event=>setKind(event.target.value)}><option value="">{t('সব ধরন','All types')}</option>{kinds.map(value=><option key={value} value={value}>{workKinds[value][language]}</option>)}</select></label>
     <label className={s.filterPill}><Filter size={17}/><select aria-label={t('এই পাতার স্ট্যাটাস','Status on this page')} value={filterStatus} onChange={event=>setStatus(event.target.value)}><option value="">{t('সব স্ট্যাটাস','All statuses')}</option>
       <optgroup label={t('কাজের অবস্থা','Task status')}>{taskStatuses.map(value=><option key={value} value={`task:${value}`}>{taskLabels[value][language]}</option>)}</optgroup>
       <optgroup label={t('লিডের অবস্থা','Lead status')}>{statuses.map(value=><option key={value} value={value}>{statusLabel(value)}</option>)}</optgroup>
     </select></label>
     <button type="submit" className={s.primary}><Search size={18}/>{t('খুঁজুন','Search')}</button>
    </form>
    <section className={`${s.panel} ${s.todayTablePanel}`} aria-label={t('আমার কাজের তালিকা','My work list')}>
     <header className={s.queueHeader}>
      <h2><span><List size={24}/></span>{filter==='today'?t('আজকের কাজের তালিকা','Today’s work list'):t('আমার কাজ','My tasks')} ({number(data.total??tasks.length)})</h2>
      <div className={s.layoutToggle} role="group" aria-label={t('তালিকার ধরন','Work layout')}>
       <button type="button" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List size={17}/>{t('তালিকা ভিউ','List view')}</button>
       <button type="button" aria-pressed={layout==='cards'} onClick={()=>setLayout('cards')}><LayoutGrid size={17}/>{t('কার্ড ভিউ','Card view')}</button>
      </div>
     </header>
     {orderedTasks.length>0?layout==='list'?<div className={s.tableScroll} tabIndex={0} aria-label={t('স্ক্রলযোগ্য কাজের টেবিল','Scrollable work table')}>
      <table className={s.todayTable}>
       <thead><tr><th scope="col">{t('লিড / গ্রাহক','Lead / customer')}</th><th scope="col">{t('দেশ ও কাজ','Country & work')}</th><th scope="col">{t('কাজের ধরন','Work type')}</th><th scope="col">{t('পরবর্তী করণীয়','Next action')}</th><th scope="col">{t('স্ট্যাটাস','Status')}</th><th scope="col"><span className={s.visuallyHidden}>{t('বিস্তারিত','Details')}</span></th></tr></thead>
       <tbody>{orderedTasks.map(task=>{
        const type=workKinds[task.kind],Icon=type.icon;
        return <tr key={task.id}>
         <td><button type="button" className={s.customerButton} onClick={()=>openTask(task)}><span className={s.referencePill}>{task.reference}</span><span><strong>{task.customer}</strong>{task.phone&&<small dir="ltr">{task.phone}</small>}</span></button></td>
         <td className={s.workLocation}>{task.country&&<strong>{task.country}</strong>}{task.service?.[language]??(task.country?'':'—')}</td>
         <td><span className={s.kindPill}><Icon size={15}/>{type[language]}</span></td>
         <td><button type="button" className={s.nextAction} onClick={()=>openTask(task)}><span>{task.title[language]}</span><small>{due(task)}</small></button></td>
         <td><span className={s.badge} data-tone={task.state}>{taskLabels[progress(task)][language]}</span><p className="mt-1 text-xs">{priorityLabels[priority(task)][language]} · {task.owner}</p></td>
         <td><button type="button" className={s.rowButton} aria-label={`${t('বিস্তারিত দেখুন','View details')}: ${task.reference}`} onClick={()=>openTask(task)}><Ellipsis size={20}/></button></td>
        </tr>;
       })}</tbody>
      </table>
     </div>:<div className={s.taskGrid}>{orderedTasks.map(task=><article className={s.taskCard} key={task.id}>
      <div className={s.taskCardTop}><span className={s.referencePill}>{task.reference}</span><span className={s.badge} data-tone={task.state}>{taskLabels[progress(task)][language]}</span></div>
      <h3 className={s.taskTitle}>{task.title[language]}</h3><div className={s.taskMeta}><strong>{task.customer}</strong><span>{due(task)}</span></div>
      <p className="text-xs">{priorityLabels[priority(task)][language]} · {task.owner}</p>
      {task.service&&<p className={s.serviceLabel}>{task.service[language]}</p>}
      <div className={s.taskFooter}><button type="button" className={s.secondary} onClick={()=>openTask(task)}>{t('বিস্তারিত দেখুন','View details')}<ArrowRight size={17}/></button></div>
     </article>)}</div>:<div className={s.empty}><CheckCheck size={29}/><h3>{t('এই তালিকায় কোনো কাজ নেই','No work in this list')}</h3><p>{query||filterStatus||filterKind?t('সার্চ বা ফিল্টার বদলে দেখুন।','Try changing your search or filters.'):t('নতুন কাজ বরাদ্দ হলে এখানে দেখা যাবে।','New assignments will appear here.')}</p></div>}
     <footer className={s.queueFooter}>
      <div title={preview?undefined:t('শেষ আপডেট: ','Last updated: ')+new Date(data.checkedAt).toLocaleTimeString(locale,{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}><p role="status">{t(`এই পাতায় ${number(orderedTasks.length)}টি কাজ`,`${number(orderedTasks.length)} items on this page`)}</p><small>{data.scope[language]}</small></div>
      <div className={s.queueActions}>
       <select aria-label={t('এই পাতার কাজ সাজান','Sort work on this page')} value={order} onChange={event=>setOrder(event.target.value as StaffOrder)}><option value="source">{t('বর্তমান ক্রম','Original order')}</option><option value="due">{t('আগের ফলো-আপ আগে','Earliest follow-up')}</option><option value="customer">{t('গ্রাহকের নাম','Customer name')}</option></select>
       {(query||filter!=='all'||filterStatus||filterKind)&&onReset&&<button type="button" className={s.rowButton} aria-label={t('সব ফিল্টার মুছুন','Reset all filters')} onClick={()=>{setStatus('');setKind('');setSearchDraft({query:'',draft:''});onReset();}}><X size={17}/></button>}
       {pages>1||page>0?<nav className={s.pagination} aria-label={t('পাতা বদলান','Pagination')}><button type="button" className={s.rowButton} disabled={page===0} onClick={()=>onPage(page-1)} aria-label={t('আগের পাতা','Previous page')}><ChevronLeft size={18}/></button><span aria-current="page">{number(page+1)} / {number(pages)}</span><button type="button" className={s.rowButton} disabled={page+1>=pages} onClick={()=>onPage(page+1)} aria-label={t('পরের পাতা','Next page')}><ChevronRight size={18}/></button></nav>:null}
       <button type="button" className={s.rowButton} aria-label={t('রিফ্রেশ','Refresh')} onClick={onRefresh}><RefreshCw size={17}/></button>
      </div>
     </footer>
    </section>
   </div>
   <aside className={s.todayWidgets} aria-label={t('অগ্রগতি ও দ্রুত করণীয়','Progress and quick actions')}>
    <section className={s.panel}>
     <h2 className={s.widgetTitle}><ClipboardList size={24}/>{t('লিডের অগ্রগতি','Lead progress')}</h2>
     <div className={s.progressBody}>
      <div className={s.progressRing} style={{'--progress':`${verifiedPercent??0}%`} as CSSProperties}><span><strong>{verifiedPercent===null?'—':`${number(verifiedPercent)}%`}</strong><small>{t('যাচাইকৃত','Verified')}</small></span></div>
      <dl><div><dt>{t('মোট বরাদ্দ','Assigned')}</dt><dd>{number(assigned??null)}</dd></div><div><dt>{t('যাচাইকৃত','Verified')}</dt><dd>{number(verified??null)}</dd></div><div><dt>{t('যাচাই বাকি','Unverified')}</dt><dd>{number(assigned!=null&&verified!=null?assigned-verified:null)}</dd></div></dl>
     </div>
    </section>
    <section className={s.panel}>
     <h2 className={s.widgetTitle}><Clock3 size={24}/>{t('ফলো-আপের সময়সূচি','Follow-up schedule')}</h2>
     <ul className={s.pendingList}><li><button type="button" onClick={()=>{setStatus('');setKind('');onFilter('today');}}>{t('আজ নির্ধারিত','Due today')}<b>{number(counts.get('today')??null)}</b></button></li><li><button type="button" onClick={()=>{setStatus('');setKind('');onFilter('overdue');}}>{t('সময় পেরিয়েছে','Overdue')}<b>{number(counts.get('overdue')??null)}</b></button></li></ul>
     {todayTasks.length>0&&<ul className={s.pendingList}>{todayTasks.map(task=><li key={task.id}><button type="button" onClick={()=>openTask(task)}>{task.customer}<time dateTime={task.dueDate??undefined}>{due(task)}</time></button></li>)}</ul>}
    </section>
    <section className={s.panel}>
     <h2 className={s.widgetTitle}><Zap size={24}/>{t('পরবর্তী করণীয়','Quick actions')}</h2>
     <div className={s.todayQuick}>{quickActions.map(({id,icon:Icon,...label})=>{const href=staffHref(company,id);return href&&<Link key={id} href={href} prefetch={false}><Icon size={19}/><span>{label[language]}</span></Link>;})}</div>
    </section>
    {data.inbox.items.length>0&&<section className={s.panel}>
     <h2 className={s.widgetTitle}><MessageCircle size={24}/>{t('ইনবক্স','Inbox')}</h2>
     {data.inbox.items.map(message=><Link prefetch={false} key={message.id} className={s.messagePreview} href={staffHref(company,'inbox')??'#'}><strong>{message.sender}</strong><p>{message.body[language]}</p></Link>)}
    </section>}
   </aside>
  </div>
  </>}
  <dialog className={s.dialog} ref={dialog} aria-label={t('কাজের বিস্তারিত','Work details')} onClose={()=>{if(returnFocus.current?.isConnected)returnFocus.current.focus();}}><header className={s.dialogHeader}><h2>{t('কাজের বিস্তারিত','Work details')}</h2><button type="button" autoFocus className={s.closeButton} aria-label={t('বন্ধ করুন','Close')} onClick={()=>dialog.current?.close()}><X size={21}/></button></header><div className={s.detail}>{detail}</div></dialog>
 </>;
}
