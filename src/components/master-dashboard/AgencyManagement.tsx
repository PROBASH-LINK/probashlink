'use client';

import {createContext,useContext,useEffect,useRef,useState,type ReactNode,type ToggleEvent} from 'react';
import {flushSync} from 'react-dom';
import {Activity,ArrowUpRight,Bell,BellRing,BookOpen,Clock3,ClipboardList,Database,
  FileClock,Globe2,History,KeyRound,Layers3,Mail,MessagesSquare,HeartPulse,HardDrive,Network,
  Inbox,Radio,RotateCcw,UserCheck,Settings2,ShieldCheck,SlidersHorizontal,Timer,TriangleAlert,UserCog,Users} from 'lucide-react';
import AgencyAccordion,{useAgencyLabel} from './AgencyAccordion';
import {AgencySectionVisibility} from './AgencySectionVisibility';
import type {AccessTab,DatabaseTab} from './AgencyPremiumPanels';
import type {ManagementSummaries} from './agency-management-summaries';
import shared from './agency-dashboard.module.css';
import s from './agency-management.module.css';

type Slots={
  onInbox?:()=>void;
  visibleCards?:readonly ManagementCardId[];
  access:(tab:AccessTab,onChange:(tab:AccessTab)=>void)=>ReactNode;
  database:(tab:DatabaseTab,onChange:(tab:DatabaseTab)=>void)=>ReactNode;
  advanced?:ReactNode;
  summaries:(reportScope?:string)=>ManagementSummaries;
  agencyDirectory?:{
    agencies:readonly {id:string;name:string|null}[];
    status:'loading'|'ready'|'unavailable';
    refresh:()=>void;
  };
};
type Props=Slots & {routing?:ReactNode;central:boolean};
const SlotsContext=createContext<Slots|null>(null);
export const useAgencyManagement=()=>useContext(SlotsContext);

const cards=[
  {id:'access',icon:ShieldCheck,title:['অ্যাক্সেস ও অনুমতি','Access & Permissions'],description:['ব্যবহারকারী, ভূমিকা ও নিরাপদ প্রবেশাধিকার।','Users, roles and secure access.'],
    actions:[['users','ব্যবহারকারী','Users'],['roles','ভূমিকা','Roles'],['permissions','অনুমতি','Permissions'],['approvals','অনুমোদন','Approvals']]},
  {id:'database',icon:Database,title:['ডেটাবেস ও কাঠামো','Database & Structure'],description:['রেকর্ড, ম্যাপিং ও সংযোগের অবস্থা।','Records, mappings and connection health.'],
    actions:[['totals','রেকর্ডের হিসাব','Record Totals'],['mappings','ম্যাপিং','Mappings'],['health','সংযোগের অবস্থা','Health Check'],['backup','ব্যাকআপ','Backup']]},
  {id:'channel',icon:Radio,title:['চ্যানেলের কার্যক্রম','Channel Activity'],description:['WhatsApp, Messenger ও ওয়েবসাইটের কার্যক্রম।','WhatsApp, Messenger and website activity.'],
    actions:[['whatsapp','WhatsApp','WhatsApp'],['messenger','Messenger','Messenger'],['website','ওয়েবসাইট','Website'],['activity','কার্যক্রম','Activity Log']]},
  {id:'sla',icon:Clock3,title:['সাড়ার সময়সীমা ও সতর্কতা','SLA & Alerts'],description:['সাড়ার সময়, রিমাইন্ডার ও এসকেলেশন।','Response times, reminders and escalation.'],
    actions:[['slaRules','SLA নিয়ম','SLA Rules'],['alerts','সতর্কতা','Alerts'],['escalations','এসকেলেশন','Escalation'],['notices','নোটিফিকেশন','Notifications']]},
  {id:'topics',icon:SlidersHorizontal,title:['অনুসন্ধানের বিষয় ও স্টাফ ডিউটি','Inquiry Topics & Staff Duty'],description:['অনুসন্ধানের ধরন, স্টাফ ডিউটি ও রাউটিং।','Inquiry categories, staff duty and routing.'],
    actions:[['topics','বিষয়','Topics'],['duty','স্টাফ ডিউটি','Staff Duty'],['rules','রাউটিং নিয়ম','Routing Rules'],['assignments','বরাদ্দ','Assignments']]},
  {id:'logs',icon:History,title:['লগ ও পুনরুদ্ধার','Logs & Recovery'],description:['কার্যক্রমের লগ, ত্রুটি ও পুনরুদ্ধার।','Activity logs, errors and recovery.'],
    actions:[['logs','কার্যক্রমের লগ','Activity Logs'],['errors','ত্রুটির লগ','Error Logs'],['recovery','পুনরুদ্ধার','Recovery'],['audit','পরিবর্তনের ইতিহাস','Audit Trail']]},
] as const;
const advancedActions=[
  ['assignments','রাউটিং ও বরাদ্দ','Routing & Assignments'],
  ['consent','গ্রাহকের সম্মতি','Customer Consent'],
  ['transfers','স্থানান্তরের অনুরোধ','Transfer Requests'],
  ['inbox','এজেন্সির ইনবক্স','Agency Inbox'],
] as const;
export type ManagementCardId=typeof cards[number]['id'];
type SectionId=ManagementCardId|'advanced';
const DisclosureContext=createContext<{
  sections:ReadonlyMap<SectionId,boolean>; setOpen:(id:SectionId,open:boolean)=>void;
}|null>(null);
type ActionLink=typeof cards[number]['actions'][number] | typeof advancedActions[number];
type Action=ActionLink[0];
const actionIcons={users:Users,roles:UserCog,permissions:KeyRound,approvals:ShieldCheck,totals:Database,mappings:Network,health:HeartPulse,backup:HardDrive,
  whatsapp:MessagesSquare,messenger:Mail,website:Globe2,activity:Activity,
  slaRules:Timer,alerts:BellRing,escalations:ArrowUpRight,notices:Bell,topics:BookOpen,duty:Users,rules:Settings2,assignments:ClipboardList,consent:UserCheck,transfers:ArrowUpRight,inbox:Inbox,
  logs:ClipboardList,errors:TriangleAlert,recovery:RotateCcw,audit:FileClock} as const;
type Contents=Partial<Record<ManagementCardId,ReactNode>>;
export type ManagementActions=Partial<Record<Action,()=>void>>;

/** Open the actual controls, including their owning disclosures. */
function revealManagementTarget(id:string) {
  const target=document.getElementById(id);
  if (!target) return;
  for(let el:HTMLElement|null=target;el;el=el.parentElement) {
    if(el instanceof HTMLDetailsElement) el.open=true;
  }
  const nested=target instanceof HTMLDetailsElement?target:target.querySelector<HTMLDetailsElement>(':scope > details');
  if(nested) nested.open=true;
  const focus=nested?.querySelector('summary')??target;
  if(focus===target&&!focus.hasAttribute('tabindex')&&focus.tabIndex<0) focus.tabIndex=-1;
  const trigger=document.activeElement;
  // The native disclosure must paint its contents before a previously hidden target can take focus.
  requestAnimationFrame(()=>{
    if(!target.isConnected||document.activeElement!==trigger) return;
    focus.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest'});
  });
}

export function useRevealManagementTarget() {
  const disclosure=useContext(DisclosureContext);
  return (section:SectionId,id:string)=>{
    // A shortcut can target a different card before its first render.
    if(disclosure&&!disclosure.sections.get(section)) flushSync(()=>disclosure.setOpen(section,true));
    revealManagementTarget(id);
  };
}

export function ManagementCards({slots,contents={},actions={},unavailable={},reportScope}:{
  slots:Slots;contents?:Contents;actions?:ManagementActions; unavailable?:Partial<Record<Action,string>>;reportScope?:string;
}) {
  const label=useAgencyLabel(),disclosure=useContext(DisclosureContext);
  const reveal=useRevealManagementTarget();
  const summaries=slots.summaries(reportScope);
  const grid=useRef<HTMLDivElement>(null);
  const [accessTab,setAccessTab]=useState<AccessTab>('users');
  const [databaseTab,setDatabaseTab]=useState<DatabaseTab>('mappings');
  useEffect(()=>{
    // Native details can already be open when React hydrates the server-rendered page.
    if(!disclosure) return;
    const open=grid.current?.parentElement?.querySelectorAll<HTMLDetailsElement>('details[data-management-card][open]');
    open?.forEach(panel=>{
      const id=panel.dataset.managementCard as SectionId;
      if(!disclosure.sections.has(id)) disclosure.setOpen(id,true);
    });
  },[disclosure]);
  function openAccess(tab:AccessTab) {
    setAccessTab(tab);
    reveal('access','agency-access-tab-'+tab);
  }
  function openDatabase(tab:DatabaseTab) {
    setDatabaseTab(tab);
    reveal('database','agency-db-tab-'+tab);
  }
  const handlers:ManagementActions={
    ...actions,
    totals:()=>openDatabase('totals'),mappings:()=>openDatabase('mappings'),health:()=>openDatabase('health'),
    backup:()=>openDatabase('backup'),approvals:()=>openAccess('approvals'),
    users:()=>openAccess('users'),roles:()=>openAccess('roles'),permissions:()=>openAccess('permissions'),
    consent:()=>reveal('advanced','agency-customer-consent'),inbox:slots.onInbox??(()=>revealManagementTarget('agency-inbox-directory')),
  };
  const panels:Contents={...contents,access:slots.access(accessTab,setAccessTab),database:slots.database(databaseTab,setDatabaseTab)};
  // Owner (27 Nov 2026): a control that has nothing behind it in this scope is not shown at all, rather than as a
  // disabled "Unavailable" button; a card with no live control and no panel content disappears with it.
  const available=(links:readonly ActionLink[])=>links.filter(([key])=>Boolean(handlers[key]));
  const trackDisclosure=(id:SectionId)=>(event:ToggleEvent<HTMLDetailsElement>)=>{
    if(event.target===event.currentTarget) disclosure?.setOpen(id,event.currentTarget.open);
  };
  function renderBody(id:SectionId,body:ReactNode) {
    if(disclosure&&!disclosure.sections.has(id)) return null;
    return <AgencySectionVisibility.Provider value={disclosure?.sections.get(id)??true}>{body}</AgencySectionVisibility.Provider>;
  }
  function quickActions(links:readonly ActionLink[]) {
    const live=available(links);
    if(live.length===0) return null;
    return <div className={s.actionGrid}>{live.map(([key,bn,en])=>{
      const run=handlers[key],ActionIcon=actionIcons[key];
      return <button key={key} type="button" className={shared.secondary} onClick={run}>
        <ActionIcon size={14} aria-hidden="true"/><span>{label([bn,en])}</span>
      </button>;
    })}</div>;
  }
  void unavailable;
  return <>
    <div ref={grid} className={s.grid}>{cards.filter(({id,actions:links})=>(!slots.visibleCards||slots.visibleCards.includes(id))&&(available(links).length>0||panels[id])).map(({id,icon,title,description,actions:links})=>
      <AgencyAccordion key={id} data-management-card={id} className={s.card} icon={icon} label={title}
        onToggle={trackDisclosure(id)} subtitle={description} statusLine={summaries[id]}
        expanded={disclosure?.sections.get(id)} actionsInPanel={id==='access'||id==='database'||Boolean((id==='channel'||id==='sla')&&panels[id])} quickActions={quickActions(links)}>
        {renderBody(id,panels[id]??<p>{label(['এই পরিসরে কেন্দ্রীয় নিয়ন্ত্রণ পাওয়া যাচ্ছে না।','Central controls are unavailable in this scope.'])}</p>)}
      </AgencyAccordion>)}</div>
    {slots.advanced&&<AgencyAccordion data-management-card="advanced" className={s.card} icon={Layers3}
      label={['অতিরিক্ত কার্যক্রম','Advanced Operations']}
      subtitle={['রাউটিং, গ্রাহকের সম্মতি, স্থানান্তর ও এজেন্সির ইনবক্স।','Routing, customer consent, transfers and agency inboxes.']}
      statusLine={summaries.advanced} expanded={disclosure?.sections.get('advanced')}
      onToggle={trackDisclosure('advanced')} quickActions={quickActions(advancedActions)}>
      {renderBody('advanced',slots.advanced)}
    </AgencyAccordion>}
  </>;
}

export default function AgencyManagement({routing,central,...slots}:Props) {
  const [sections,setSections]=useState<ReadonlyMap<SectionId,boolean>>(()=>new Map());
  const setOpen=(id:SectionId,open:boolean)=>setSections(previous=>
    (previous.get(id)??false)===open?previous:new Map(previous).set(id,open));
  return <DisclosureContext.Provider value={{sections,setOpen}}>
    {central&&routing?<SlotsContext.Provider value={slots}>{routing}</SlotsContext.Provider>:
      <ManagementCards slots={{...slots,advanced:<>{routing}{slots.advanced}</>}}/>}
  </DisclosureContext.Provider>;
}
