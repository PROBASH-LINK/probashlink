'use client';

import {useEffect,useState} from 'react';
import {Handshake,MessageCircle,MessagesSquare,Monitor,Sparkles,Users} from 'lucide-react';
import type {CompanyScope,Language} from '@/lib/master-dashboard/control-center';
import {getReportResponse} from '@/lib/lead-routing/master-communication-report';
import {observeReport,type CommunicationObservation} from './AgencyCommunicationObservation';
import s from './agency-dashboard.module.css';
import layout from './AgencyCommunicationKpis.module.css';

const cards = [
  {metric:'inquiries',bn:'অনুসন্ধান',en:'Inquiries',icon:MessageCircle},
  {metric:'leads',bn:'লিড',en:'Leads',icon:Users},
  {metric:'active',bn:'চলমান কথোপকথন',en:'Open Conversations',icon:MessagesSquare},
  {metric:'unassigned',bn:'বরাদ্দের অপেক্ষায়',en:'Unassigned',icon:Monitor},
  {metric:'aiPublished',bn:'AI-এর উত্তর',en:'AI Replies',icon:Sparkles},
  {metric:'handover',bn:'হস্তান্তর',en:'Handover',icon:Handshake},
] as const;

type Metric=typeof cards[number]['metric'];
type Totals=Partial<Record<Metric,number>>;
type Snapshot={scope:CompanyScope;totals:Totals|null;phase:'loading'|'ready'|'error'};
type Props={scope:CompanyScope;enabled:boolean;language:Language;onObservation?:(value:CommunicationObservation|null)=>void};

function readTotals(value:unknown):Totals {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw Error('COMMUNICATION_TOTALS_UNAVAILABLE');
  const fields=value as Record<string,unknown>;
  const totals:Totals={};
  for (const {metric} of cards) {
    const n=fields[metric];
    if (typeof n==='number' && Number.isSafeInteger(n) && n>=0) totals[metric]=n;
  }
  return totals;
}

export default function AgencyCommunicationKpis({scope,enabled,language,onObservation}:Props) {
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [revision,setRevision]=useState(0);
  const [request,setRequest]=useState({scope,enabled,revision,onObservation});
  const bn=language==='bn';
  if (request.scope!==scope || request.enabled!==enabled || request.revision!==revision || request.onObservation!==onObservation) {
    setRequest({scope,enabled,revision,onObservation});
    setSnapshot(enabled?{scope,totals:snapshot?.scope===scope?snapshot.totals:null,phase:'loading'}:null);
  }

  useEffect(()=>{
    if (!enabled) return;
    const refresh=()=>setRevision(value=>value+1);
    window.addEventListener('probashlink:refresh-agency-intake',refresh);
    return ()=>window.removeEventListener('probashlink:refresh-agency-intake',refresh);
  },[enabled]);

  useEffect(()=>{
    onObservation?.(null);
    if (!enabled) return;
    const controller=new AbortController();
    const path='/api/admin/communication'+(scope==='all'?'':'?'+new URLSearchParams({agency:scope}));
    const previous=(current:Snapshot|null)=>current?.scope===scope?current.totals:null;
    async function load() {
      try {
        const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]);
        const response=await getReportResponse(path,signal);
        const report=await response.json();
        const observation=observeReport(scope,report);
        if (!observation) throw Error('COMMUNICATION_SCOPE_UNAVAILABLE');
        const totals=readTotals(report?.totals);
        if (!controller.signal.aborted) {
          setSnapshot({scope,totals,phase:'ready'});
          onObservation?.(observation);
        }
      } catch {
        if (!controller.signal.aborted) setSnapshot(current=>({scope,totals:previous(current),phase:'error'}));
      }
    }
    void load();
    return ()=>controller.abort();
  },[scope,enabled,revision,onObservation]);

  const current=enabled && snapshot?.scope===scope?snapshot:null;
  const loading=enabled && (!current || current.phase==='loading');
  const totals=current?.totals;
  const count=new Intl.NumberFormat(bn?'bn-BD':'en-GB');
  const unavailable=bn?'হিসাব পাওয়া যায়নি':'Count unavailable';
  let statusText='';
  if (!enabled) statusText=bn?'এই ভিউয়ে যোগাযোগের হিসাব পাওয়া যায় না।':'Communication counts are unavailable in this view.';
  else if (current?.phase==='error') statusText=totals ?
    (bn?'হালনাগাদ হয়নি। সর্বশেষ পাওয়া হিসাব দেখানো হচ্ছে।':'Refresh failed. Showing the last available counts.') :
    (bn?'যোগাযোগের হিসাব লোড করা যায়নি।':'Communication counts could not be loaded.');
  else if (current?.phase==='ready' && Object.keys(totals??{}).length<cards.length)
    statusText=bn?'সব হিসাব পাওয়া যায়নি।':'Some counts are unavailable.';

  // Owner (27 Nov 2026): where central routing is not wired for this scope the strip is not shown, instead of six dashes.
  if (!enabled) return null;
  return <div className={layout.summary}>
    <ul className={s.kpis+' '+layout.columns} aria-label={bn?'যোগাযোগের সারসংক্ষেপ':'Communication summary'} aria-busy={loading}>
      {cards.map(({metric,bn:bnName,en,icon:Icon})=>{
        const value=totals?.[metric];
        return <li key={metric} className={s.kpi}>
          <span className={s.tintIcon}><Icon size={19} aria-hidden="true"/></span>
          <div><span>{bn?bnName:en}</span><strong aria-label={value===undefined?(loading?(bn?'লোড হচ্ছে':'Loading'):unavailable):undefined}
            title={value===undefined && !loading?unavailable:undefined}>{value!==undefined?count.format(value):loading?'…':'—'}</strong></div>
        </li>;
      })}
    </ul>
    {statusText&&<div role="status" className={s.dataState}><span>{statusText}</span>
      {enabled&&<button type="button" onClick={()=>setRevision(value=>value+1)}>{bn?'আবার চেষ্টা করুন':'Retry'}</button>}
    </div>}
  </div>;
}
