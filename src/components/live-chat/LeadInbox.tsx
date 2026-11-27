"use client";
import BrandLogo from '@/components/branding/BrandLogo';

import {useEffect, useRef, useState} from 'react';
import {LeadReadReceipt} from '@/components/notifications/LeadReadReceipt';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {ArrowLeft, Bell, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Copy, Eye, EyeOff, History, Loader2, MessageCircle, Phone, RefreshCw, Search, UserRound, X} from 'lucide-react';
import toast from 'react-hot-toast';
import {useCountry} from '@/context/CountryContext';
import {isApprovedDestination} from '@/lib/countries/approved-destinations';
import {DEFAULT_COUNTRY} from '@/lib/finance/country-scope';
import {isReadOnlyPreview, supabase} from '@/lib/supabase';
import {leadInboxPageSize,leadInboxStatuses} from '@/lib/leads/inbox';
import {REPORT_COUNTRIES} from '@/lib/finance/country-scope';
import dynamic from 'next/dynamic';
import type {CallOutcomeInput} from '@/components/dashboard/my-leads/SmartCallModal';
const SmartCallModal=dynamic(()=>import('@/components/dashboard/my-leads/SmartCallModal'),{loading:()=> <p role="status">Loading call form…</p>});
import ApplyLeadDetails from '@/components/dashboard/my-leads/ApplyLeadDetails';
import LeadReportDrilldown from './LeadReportDrilldown';
import LeadCandidateLink from './LeadCandidateLink';
import css from './LeadInbox.module.css';

type Actor={username:string;name:string;admin:boolean};
type Lead=Record<string,unknown>&{id:number;name:string;mobile:string;assigned_to:string|null;status:string;source:string|null;created_at:string;country:string|null;target_country:string|null;trade:string|null;city:string|null;notes:string|null;next_followup_date:string|null;visit_date:string|null};
type Data={rows:Lead[];total:number;today:string;page:number;asOf?:string};
export type LeadConversationSnapshot={id:string;phone_number:string;contact_name:string|null;last_message:string|null;last_message_at:string|null;is_ai_active:boolean;assigned_staff?:string|null;lead_id?:number|null};
type Log={id:number;created_at:string;call_status:string;note:string;staff_username:string;next_followup_date:string|null;duration_seconds?:number};
const views=[['new','New'],['today','Today'],['overdue','Overdue'],['all','All leads']] as const;
const date=(value:string|null|undefined)=>value?new Date(value).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Not recorded';
async function read<T>(url:string,signal?:AbortSignal):Promise<T>{
 const response=await fetch(url,{cache:'no-store',signal});
 if(!response.ok)throw Error(response.status===401?'Please sign in again.':response.status===403?'This lead is unavailable. Refresh your assigned leads.':'Could not load leads. Please retry.');
 return response.json();
}
function inboxUrl(values:Record<string,string|number>){return `/api/lead-center?${new URLSearchParams({view:'inbox',...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,String(value)]))})}`;}

export {useLeadInboxFeed} from './lead-inbox-feed';

export type LeadInboxWorkspace={key:string;readOnly:boolean;readIdentity?:{userId:string;username:string;admin:boolean};saveCallOutcome?:(lead:Lead,input:CallOutcomeInput)=>Promise<void>;updateStatus?:(lead:{id:number;status:string},status:string)=>Promise<void>;href:(path:string)=>string;read:<T>(url:string,signal?:AbortSignal)=>Promise<T>;openConversation:(leadId:number)=>Promise<string|null>};
export function LeadInbox({workspace,actor,selectedId,onSelect,onOpenConversation,onBack,actorUnavailable,onReconnect,verifiedUserId,readAccessError}:{readAccessError?:string|null;actor:Actor|null;selectedId:string|null;onSelect:(id:number|null)=>void;onOpenConversation:(id:string,conversation?:LeadConversationSnapshot)=>Promise<void>;onBack:()=>void;actorUnavailable:boolean;onReconnect:()=>void;workspace?:LeadInboxWorkspace;verifiedUserId?:string}){
 const {selectedCountry}=useCountry(),cache=useQueryClient();
 // Owner decision (26 Nov 2026): a saved country outside the approved destinations is not offered here.
 const inboxCountry=isApprovedDestination(selectedCountry)?selectedCountry:DEFAULT_COUNTRY;
 const reportParams=useSearchParams(),router=useRouter();
 const reportMode=!workspace&&reportParams.has('report_metric');
 const request=workspace?.read??read;
 // Lead GETs verify their own permissions. A failed chat-list read must not
 // prevent a signed-in user from requesting their assigned leads.
 const reader=readAccessError?null:actor??workspace?.readIdentity;
 const ownerKey=workspace?JSON.stringify([workspace.key,verifiedUserId??workspace.readIdentity?.userId,reader?.username,reader?.admin]):actor?`${actor.username}:${verifiedUserId??'pending'}`:undefined;
 const [view,setView]=useState<(typeof views)[number][0]>(()=>views.find(([key])=>key===reportParams.get('lead_view'))?.[0]??'new'),[page,setPage]=useState(0),[search,setSearch]=useState(''),[debounced,setDebounced]=useState(''),[country,setCountry]=useState('All'),[statusFilter,setStatusFilter]=useState('');
 const [call,setCall]=useState<Lead|null>(null),[historyOpen,setHistoryOpen]=useState(false),[statusSaving,setStatusSaving]=useState(false),[phoneVisible,setPhoneVisible]=useState(false);
 const statusLock=useRef(false),openingLock=useRef(false);
 const [opening,setOpening]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>{setDebounced(search.trim());setPage(0);},300);return()=>clearTimeout(timer);},[search]);
 const query=useQuery({queryKey:['lead-inbox',ownerKey,view,page,debounced,country,statusFilter],queryFn:({signal})=>request<Data>(inboxUrl({status:view,page,search:debounced,country,lead_status:statusFilter}),signal),enabled:!!reader&&!reportMode,staleTime:15000,refetchInterval:!workspace&&view==='new'&&page===0&&!debounced&&country==='All'&&!statusFilter?false:25000,refetchIntervalInBackground:false,retry:false});
 const detail=useQuery({queryKey:['lead-inbox',ownerKey,'detail',selectedId],queryFn:({signal})=>request<Data>(inboxUrl({id:selectedId!}),signal),enabled:!!reader&&!!selectedId,staleTime:10000,refetchInterval:25000,retry:false});
 // A selected record is verified independently, including links beyond the first page.
 const lead=reader&&!detail.isError?detail.data?.rows[0]:undefined;
 const history=useQuery({queryKey:['lead-inbox',ownerKey,'history',selectedId],queryFn:({signal})=>request<{logs:Log[]}>(`/api/lead-center?view=history&id=${selectedId}`,signal),enabled:!!reader&&!!lead&&historyOpen,retry:false});
 const refresh=()=>void cache.invalidateQueries({queryKey:['lead-inbox',ownerKey]});
 const select=(id:number|null,asOf?:string)=>{setHistoryOpen(false);setPhoneVisible(false);if(reportMode){const params=new URLSearchParams(reportParams.toString());if(id===null)params.delete('lead');else params.set('lead',String(id));if(asOf)params.set('as_of',asOf);router.push(`/management/dashboard/whatsapp-chat?${params}`,{scroll:false});}else onSelect(id);};
 const changeStatus=async(value:string)=>{
  if(!actor||!lead||statusLock.current||!leadInboxStatuses.includes(value as typeof leadInboxStatuses[number]))return;
  if(workspace?.readOnly||isReadOnlyPreview){toast.error('Status changes are unavailable in preview.');return;}
  statusLock.current=true;setStatusSaving(true);
  try{if(workspace){if(!workspace.updateStatus)throw Error('Status updates are unavailable.');await workspace.updateStatus(lead,value);}else{const {data,error}=await supabase.from('leads').update({status:value}).eq('id',lead.id).select('id').single();if(error||!data){const supported=['New','Interested','Will Visit Office','Not Interested'];if(!supported.includes(value))throw Error();const fallback=await fetch('/api/lead/update-status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:lead.id,status:value})});if(!fallback.ok||!(await fallback.json()).success)throw Error();}}refresh();window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));toast.success('Lead status saved.');}catch{toast.error('Could not save status. Please retry.');}finally{statusLock.current=false;setStatusSaving(false);}
 };
 const copyPhone=async()=>{if(!lead?.mobile)return;try{await navigator.clipboard.writeText(lead.mobile);toast.success('Phone number copied.');}catch{toast.error('Could not copy the phone number.');}};
 const openConversation=async()=>{
  if(!actor||!lead||openingLock.current)return;
  const leadId=lead.id;
  openingLock.current=true;setOpening(true);
  try{
   if(workspace){const id=await workspace.openConversation(leadId);if(!id)throw Error('No conversation exists for this lead yet. Messaging is not connected.');await onOpenConversation(id);return;}
   const response=await fetch('/api/lead-center/conversation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lead_id:leadId})});
   const result=await response.json();
   const code=String(result.code||result.error||'');
   const errors:Record<string,string>={PREVIEW_READ_ONLY:'This action is unavailable in preview.',CRM_PREVIEW_ONLY:'Sending is unavailable in preview.',TEMPLATE_REQUIRED:'An approved template is required to start messaging.',CONSENT_REQUIRED:'Customer consent is required before messaging.',WHATSAPP_NOT_CONFIGURED:'WhatsApp is unavailable. Contact your admin.',CONVERSATION_CONFLICT:'Chat ownership needs admin review.',LEAD_PHONE_CONFLICT:'Lead ownership needs admin review.',ASSIGNEE_UNAVAILABLE:'Assigned staff is inactive. Contact your admin.',CUSTOMER_OPTED_OUT:'Customer opted out. Message not sent.',TRAINING_MODE:'Training mode is active. Message not sent.',INVALID_PHONE:'Check the lead phone number.',LEAD_UNASSIGNED:'Assign a staff member before messaging.',SIGN_IN_REQUIRED:'Please sign in again.',NOT_AUTHORIZED:'You cannot message this lead.',RATE_LIMITED:'Please wait a moment and retry.'};
   if(!response.ok||!result.ok)throw Error(errors[code]||'Could not open conversation. Please retry.');
   if(typeof result.conversation_id==='string')await onOpenConversation(result.conversation_id,result.conversation);
  }catch(error){toast.error(error instanceof Error?error.message:'Could not open conversation. Please retry.');}
  finally{openingLock.current=false;setOpening(false);}
 };
 return <div className={css.workspace}>
  {reportMode?<LeadReportDrilldown search={reportParams.toString()} ownerKey={`${ownerKey}:${actor?.admin?'admin':'own'}`} selectedId={selectedId} actorReady={!!actor} actorUnavailable={actorUnavailable} onReconnect={onReconnect} onSelect={select}/>:<section className={`${css.inbox} ${selectedId?css.mobileHidden:''}`} aria-label="Lead Inbox">
   <header className={css.header}><button className={css.icon} onClick={onBack} aria-label="Back to chats"><ArrowLeft size={21}/></button><div><BrandLogo role="staff" compact/><h1>Lead Inbox</h1><p>{reader?.admin?'All assigned leads':'Your assigned leads'}</p>{workspace?.readOnly&&query.data?.asOf&&!query.isError&&<p>Records as of {date(query.data.asOf)} (Dhaka)</p>}</div><span className={css.icon} title="Notification sound is on" aria-label="Notification sound is on"><Bell size={19}/></span><button className={css.icon} onClick={refresh} disabled={query.isFetching} aria-label="Refresh leads"><RefreshCw size={18} className={query.isFetching?'animate-spin':''}/></button></header>
   <label className={css.search}><Search size={18}/><input aria-label="Search assigned leads" placeholder="Search name, phone or district" value={search} maxLength={120} onChange={event=>setSearch(event.target.value)}/>{search&&<button aria-label="Clear lead search" onClick={()=>setSearch('')}><X size={16}/></button>}</label>
   <nav className={css.filters} aria-label="Lead inbox views">{views.map(([key,label])=><button key={key} aria-pressed={view===key} onClick={()=>{setView(key);setStatusFilter('');setPage(0);}}>{label}</button>)}</nav>
   <div className={css.scope}><span>{query.isError?'Connection needs attention':query.data?`${query.data.total.toLocaleString()} ${query.data.total===1?'lead':'leads'}`:'Loading…'}</span><select aria-label="Lead country" value={country} onChange={event=>{setCountry(event.target.value);setPage(0);}}><option value="All">All countries</option><option value={inboxCountry}>{inboxCountry}</option></select></div>
   {view==='all'&&<label className={css.statusFilter}>Status<select aria-label="Filter lead status" value={statusFilter} onChange={event=>{setStatusFilter(event.target.value);setPage(0);}}><option value="">All statuses</option>{leadInboxStatuses.map(value=><option key={value}>{value}</option>)}</select></label>}
   {query.isError&&<div role="alert" className={css.error}>{query.error.message}<button onClick={()=>void query.refetch()}>Retry</button></div>}
   <div className={css.list}>{actorUnavailable&&!reader?<div role="alert" className={css.error}>{readAccessError??'Could not verify your session.'}<button onClick={onReconnect}>Retry</button></div>:query.isError?null:query.isPending?<div role="status" className={css.empty}><Loader2 className="animate-spin"/>Loading assigned leads…</div>:query.data?.rows.length?query.data.rows.map(row=><button key={row.id} className={`${css.row} ${String(row.id)===selectedId?css.selected:''}`} aria-pressed={String(row.id)===selectedId} aria-label={`Open lead ${row.id} ${row.name}`} onClick={()=>select(row.id)}><span className={css.avatar}><small>LEAD</small><strong>{row.id}</strong></span><span className={css.rowBody}><span className={css.rowTop}><strong>{row.name||'Unnamed lead'}</strong><small>#{row.id}</small></span><span>{[row.target_country,row.trade].filter(Boolean).join(' · ')||row.mobile}</span><span className={css.rowBottom}><small>{row.assigned_to||'Unassigned'}</small><b className={row.status==='New'?css.newStatus:''}>{row.status}</b></span></span></button>):!query.isError&&<div className={css.empty}><ClipboardList size={36}/><strong>No leads in this view</strong><span>New leads will appear here.</span></div>}</div>
   <footer className={css.pagination}><button className={css.icon} aria-label="Previous lead page" disabled={page===0||query.isFetching} onClick={()=>setPage(previous=>previous-1)}><ChevronLeft size={20}/></button><span>Page {page+1}</span><button className={css.icon} aria-label="Next lead page" disabled={!query.data||(page+1)*leadInboxPageSize>=query.data.total||query.isFetching} onClick={()=>setPage(previous=>previous+1)}><ChevronRight size={20}/></button></footer>
   <div className={css.links}><Link href={workspace?.href('reports')??'/management/dashboard/whatsapp-chat?view=reports'}>Work reports</Link><Link href={workspace?.href('followups')??'/management/dashboard/whatsapp-chat?view=followups'}>Follow-ups</Link><Link href={workspace?.href('overview')??'/management/dashboard'}>Dashboard</Link></div>
  </section>}
  {(!reportMode||selectedId)&&<section className={`${css.detail} ${!selectedId?css.mobileHidden:''}`} aria-label="Selected lead">
   {!selectedId?<div className={css.welcome}><span className={css.heroIcon}><ClipboardList size={42}/></span><h2>Every lead. One workspace.</h2><p>{workspace?.readOnly?'Open an assigned lead to see its details and activity.':'Open a lead, start a conversation and plan your next step.'}</p></div>:<><header className={css.detailHeader}><button className={css.icon} aria-label="Back to lead list" onClick={()=>select(null)}><ArrowLeft size={21}/></button><span>Lead #{selectedId}</span><span className={css.secure}>Assigned workspace</span></header>
   {detail.isPending?<div role="status" className={css.empty}><Loader2 className="animate-spin"/>Loading lead…</div>:detail.isError?<div role="alert" className={css.error}>{detail.error.message}<button onClick={()=>void detail.refetch()}>Retry</button></div>:lead&&<div className={css.content}>
    <div className={css.title}><span className={css.largeAvatar}><small>LEAD</small><strong>{lead.id}</strong></span><div><small>{lead.source?.replaceAll('_',' ')||'Source not recorded'} · {lead.status}</small><h2>{lead.name||'Unnamed lead'}</h2><div className={css.phone}><span>{phoneVisible?lead.mobile:lead.mobile?.length>7?`${lead.mobile.slice(0,4)}•••${lead.mobile.slice(-4)}`:lead.mobile||'Phone not recorded'}</span><button className={css.icon} aria-label={phoneVisible?'Hide lead phone':'Show lead phone'} onClick={()=>setPhoneVisible(value=>!value)}>{phoneVisible?<EyeOff size={16}/>:<Eye size={16}/>}</button><button className={css.icon} aria-label="Copy lead phone" onClick={()=>void copyPhone()}><Copy size={15}/></button></div></div></div>
    <LeadReadReceipt key={`${ownerKey}:${lead.id}:${verifiedUserId??''}`} company={workspace?.key??'alislah'} id={String(lead.id)} identity={ownerKey??''} expectedUserId={verifiedUserId} disabled={isReadOnlyPreview||workspace?.readOnly||!actor}/>
    <div className={css.assignee}><UserRound size={17}/><span>Assigned to <strong>{lead.assigned_to||'Unassigned'}</strong></span><span>Created {date(lead.created_at)}</span></div>
    <label className={css.statusControl}>Lead status<select aria-label="Update lead status" value={lead.status} disabled={!actor||statusSaving||workspace?.readOnly||isReadOnlyPreview} onChange={event=>void changeStatus(event.target.value)}>{!leadInboxStatuses.includes(lead.status as typeof leadInboxStatuses[number])&&<option>{lead.status}</option>}{leadInboxStatuses.map(value=><option key={value}>{value}</option>)}</select>{isReadOnlyPreview&&<small>Preview · status changes are not saved</small>}</label>
    <div className={css.actions}><button className={css.primary} disabled={!actor||Boolean(workspace&&!workspace.saveCallOutcome)} onClick={()=>setCall(lead)}><Phone size={17}/>Call & outcome</button><button disabled={!actor||opening} onClick={()=>void openConversation()}>{opening?<Loader2 size={17} className="animate-spin"/>:<MessageCircle size={17}/>}Open conversation</button><button onClick={()=>setHistoryOpen(value=>!value)} aria-expanded={historyOpen}><History size={17}/>History</button></div>
    <p className={css.hint}>{workspace?.readOnly?'View existing message history in Chats.':'View message history and reply in Chats.'}</p>
    <div className={css.schedule}><div><CalendarDays size={18}/><span>Next follow-up<strong>{lead.next_followup_date||'Not scheduled'}</strong></span></div><div><CalendarDays size={18}/><span>Office visit<strong>{lead.visit_date||'Not scheduled'}</strong></span></div></div>
    <ApplyLeadDetails lead={lead} language="en"/>
    {!workspace&&actor?.admin&&!isReadOnlyPreview&&lead.status==='Converted'&&<LeadCandidateLink key={lead.id} lead={lead.id} country={lead.target_country||lead.country}/>}
    {!workspace&&lead.status==='New'&&<div className={css.guidance}><strong>Accept assignment</strong><p>Reply <code>গ্রহণ {lead.id}</code> to your WhatsApp lead alert.</p></div>}
    {historyOpen&&<section className={css.history} aria-label="Lead activity history"><h3>Activity history</h3>{history.isPending?<p role="status">Loading history…</p>:history.isError?<p role="alert">{history.error.message}<button onClick={()=>void history.refetch()}>Retry</button></p>:<><ol>{history.data?.logs.map(log=><li key={log.id}><strong>{log.call_status}</strong><small>{date(log.created_at)} · {log.staff_username}</small><p>{log.note||'No note added'}</p>{log.next_followup_date&&<span>Follow-up: {log.next_followup_date}</span>}</li>)}<li><strong>Lead received</strong><small>{date(lead.created_at)}</small></li></ol>{history.data?.logs.length===100&&<p>Latest 100 call records.</p>}</>}</section>}
   </div>}</>}
  </section>}
  {(!workspace||workspace.saveCallOutcome)&&call&&actor&&<SmartCallModal isOpen saveOutcome={workspace?.saveCallOutcome?input=>workspace.saveCallOutcome!(call,input):undefined} previewOnly={isReadOnlyPreview||workspace?.readOnly} lead={call} currentUser={actor} selectedCountry={call.country||selectedCountry} onClose={()=>setCall(null)} onSuccess={()=>{setCall(null);refresh();void cache.invalidateQueries({queryKey:['lead-center']});window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));}}/>}
 </div>;
}
