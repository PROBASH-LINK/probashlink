'use client';
import {useEffect,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {reportPageQuery} from '@/components/communication/CommunicationInsights';
import {routingReason} from '@/lib/lead-routing/routing-status';
import {workStatusLabels} from '@/lib/lead-routing/inbox-work';
import {MessageStatus} from './HandoverQueue';
import type {RoutingSetupTarget} from './RoutingSetup';
import {channelNames,duration,getReportResponse,metricLabels,reportPath,stamp,type Drill,type InquiryRow,type Report} from '@/lib/lead-routing/master-communication-report';
import s from './routing.module.css';

const stateNames:Record<string,string>={ai:'AI',awaiting_staff:'মানব সহায়তা চাওয়া হয়েছে',staff_active:'Staff দায়িত্ব নিয়েছেন',untracked:'রেকর্ড নেই'};
const transferStates={pending:'সিদ্ধান্তের অপেক্ষায়',approved:'অনুমোদিত',declined:'প্রত্যাখ্যাত'};
const retryStates={scheduled:'পুনরায় প্রক্রিয়ার অপেক্ষায়',failed:'ব্যর্থ',conflict:'তথ্য অমিল',recovered:'সম্পন্ন',unknown:'অবস্থা অজানা'};
type Page={items:InquiryRow[];next:string|null;matchedCount:number};
type Props={
  search:string;report:Report;drill:Drill;onClose:()=>void;onRefresh:()=>void;
  onSetup?:(target:RoutingSetupTarget)=>void;sampleReportReader?:typeof getReportResponse;
};

function PendingRules({row,agencyName,onSetup}:{
  row:InquiryRow;agencyName:(id:string|null)=>string;onSetup:Props['onSetup'];
}) {
  const options=row.routingOptions??[];
  function ruleLinks(reason:string|null,agency:string|null) {
    if (!reason || !onSetup) return null;
    const target={agency,topic:row.service,country:row.country,work:row.work,staff:row.staff};
    const coverage=reason==='topic_not_covered'||reason==='no_eligible_campaign_staff';
    const duty=/^(staff_|agency_|verified_membership_missing|no_eligible_campaign_staff|preferred_agency_unavailable)/.test(reason);
    return <>
      {coverage&&<button type="button" onClick={()=>onSetup({...target,section:'coverage'})}>বিষয়ের কভারেজ খুলুন</button>}
      {duty&&<button type="button" onClick={()=>onSetup({...target,section:'duty'})}>এজেন্সি ও Staff ডিউটি খুলুন</button>}
    </>;
  }
  return <>
    <div>সর্বশেষ নথিভুক্ত কারণ · {routingReason(row.lastWaitReason,'bn')||'নথিভুক্ত নেই'}</div>
    {row.routingBlocker && row.routingBlocker!==row.lastWaitReason &&
      <small>বর্তমান অবস্থা · {routingReason(row.routingBlocker,'bn')}</small>}
    {options.length>0?<ul className={s.routingOptions} aria-label="এজেন্সি অনুযায়ী বর্তমান বরাদ্দের অবস্থা">
      {options.map(option=><li key={option.agency}><strong>{agencyName(option.agency)}</strong>
        <small>{routingReason(option.reason,'bn')}</small>{ruleLinks(option.reason,option.agency)}</li>)}
    </ul>:ruleLinks(row.routingBlocker??row.waitReason,row.routingPreference??row.agency)}
    {row.routingPreference&&<small>অন্য এজেন্সিতে পাঠাতে গ্রাহকের নথিভুক্ত সম্মতি প্রয়োজন।</small>}
  </>;
}

export default function CommunicationReportDetails({search,report,drill,onClose,onRefresh,onSetup,sampleReportReader}:Props) {
  const [cursors,setCursors]=useState<string[]>([]),[page,setPage]=useState<Page|null>(null),[error,setError]=useState('');
  const before=cursors.at(-1);
  const client=useQueryClient();
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  useEffect(()=>{
    const controller=new AbortController();
    const query=new URLSearchParams(search);
    query.set('metric',drill.metric);query.set('asOf',report.asOf);query.set('revision',report.revision);
    if (drill.agency) query.set('drillAgency',drill.agency);
    if (drill.staff) query.set('staff',drill.staff);
    if (before) query.set('before',before);
    async function read() {
      try {
        const body=sampleReportReader?await (await sampleReportReader(reportPath+'?'+query,controller.signal)).json():await client.fetchQuery(reportPageQuery(query));
        if (!Array.isArray(body?.items)) throw Error('সার্ভার থেকে অনুসন্ধানের তালিকা পাওয়া যায়নি।');
        if (body.revision!==report.revision || body.asOf!==report.asOf || body.matchedCount!==drill.count)
          throw Error('তালিকার হিসাব বদলেছে। রিপোর্ট হালনাগাদ করে আবার খুলুন।');
        if (!controller.signal.aborted) {setPage(body);setError('');}
      } catch(e) {if (!controller.signal.aborted) {setPage(null);setError(e instanceof Error?e.message:'তালিকা পড়া যায়নি।');}}
    }
    void read();return ()=>controller.abort();
  },[search,report.asOf,report.revision,drill,before,client,sampleReportReader]);

  function changePage(next?:string) {
    setPage(null);setError('');
    setCursors(history=>next?[...history,next]:history.slice(0,-1));
  }
  const waiting=drill.metric==='pending';
  const handover=['ai','requested','taken'].includes(drill.metric);
  const followup=['today','overdue','followups'].includes(drill.metric);
  const agencyName=(id:string|null)=>id?(report.agencies.find(a=>a.id===id)?.name??id):'—';
  const filters=new URLSearchParams(search);
  const agency=drill.agency??filters.get('agency'), channel=filters.get('channel');
  const from=filters.get('from'), to=filters.get('to');
  const period=from&&to?from+' '+(filters.get('startTime')??'00:00')+' – '+to+' '+(filters.get('endTime')??'23:59'):'সব সময়';
  return <section className={s.reportDetails} aria-label="নির্বাচিত অনুসন্ধান">
    <header><h4 tabIndex={-1} ref={heading}>{metricLabels[drill.metric]} · {drill.label}</h4>
      <button type="button" onClick={onClose}>তালিকা বন্ধ করুন</button></header>
    <p>{agency?agencyName(agency):'সব এজেন্সি'} · {channel?channelNames[channel]??channel:'সব চ্যানেল'} · {period} (ঢাকা)</p>
    {error?<p role="alert">{error} <button type="button" onClick={onRefresh}>রিপোর্ট হালনাগাদ করুন</button></p>:
      !page?<p role="status">অনুসন্ধান লোড হচ্ছে…</p>:<>
      <p>{page.matchedCount.toLocaleString('bn-BD')}টি অনুসন্ধান</p>
      {page.items.length===0?<p>এই ফিল্টারে কোনো অনুসন্ধান পাওয়া যায়নি।</p>:
        <div className={s.scroll}><table><thead><tr>
          <th>গ্রাহক ও অনুসন্ধান</th><th>এজেন্সি ও Staff</th><th>গ্রাহকের শেষ বার্তা</th>
          {waiting?<><th>অপেক্ষার সময়</th><th>বরাদ্দের বাধা</th></>:
            <><th>বরাদ্দের সময়</th>{handover&&<><th>মানব সহায়তা চাওয়া</th><th>Staff গ্রহণ করেছেন</th></>}
            <th>প্রথম মানব উত্তর</th><th>প্রথম সাড়ার সময়</th>{drill.metric==='awaiting'&&<th>বর্তমান উত্তরের অপেক্ষা</th>}
            {followup&&<th>পরবর্তী Follow-up</th>}{drill.metric==='completed'&&<th>সমাপ্তির সময়</th>}</>}
        </tr></thead><tbody>{page.items.map(row=><tr key={row.id}>
          <th scope="row">{row.customer||'পরিচয় নথিভুক্ত নেই'}<small>Inquiry #{row.id} · {channelNames[row.channel]??row.channel}</small>
            <small>{[row.country,row.topic||row.work].filter(Boolean).join(' · ')||'বিষয় নথিভুক্ত নেই'}</small>
            <small>গৃহীত · {stamp(row.receivedAt)}</small>
            {row.workStatus&&<small>কাজ · {workStatusLabels[row.workStatus]}</small>}
            <small>Chat · {row.chatOpen?'খোলা':'বন্ধ'}</small>
            {!sampleReportReader&&<MessageStatus id={row.id}/>}</th>
          <td>{agencyName(row.agency)}<small>{row.staffName||row.staff||'Staff বরাদ্দ হয়নি'}</small>
            {(waiting||row.requestedAgency)&&<small>পছন্দের এজেন্সি · {row.requestedAgency?agencyName(row.requestedAgency):'পছন্দ জানাননি'}</small>}
            {row.transfer&&<small>গ্রাহকের স্থানান্তর অনুরোধ · {agencyName(row.transfer.fromAgency)} → {agencyName(row.transfer.toAgency)}
              {' · '}{stamp(row.transfer.requestedAt)} · {transferStates[row.transfer.state]}
              {row.transfer.reviewedAt&&' · '+stamp(row.transfer.reviewedAt)}</small>}
            {row.fallbackConsent==='recorded_change'&&<small>এজেন্সি পছন্দ বদলের সম্মতি নথিভুক্ত · {stamp(row.fallbackConsentAt)}</small>}
            {row.fallbackConsent==='unknown'&&!row.transfer&&row.requestedAgency&&row.agency&&row.requestedAgency!==row.agency&&
              <small>এজেন্সি বদলের সম্মতির রেকর্ড পাওয়া যায়নি।</small>}
            {row.customerRequestedAt&&<small>গ্রাহক Staff-এর সহায়তা চেয়েছেন · <time dateTime={row.customerRequestedAt} title={row.customerRequestedAt}>{stamp(row.customerRequestedAt)}</time></small>}
            {report.coverage==='recorded'&&!handover&&row.requestedAt&&<small>মানব সহায়তা চাওয়া · {stamp(row.requestedAt)}</small>}
            {report.coverage==='recorded'&&!handover&&row.takenAt&&<small>Staff দায়িত্ব নিয়েছেন · {stamp(row.takenAt)}</small>}
            {row.priorTakenAt&&<small>এই এজেন্সির আগের বরাদ্দে Staff দায়িত্ব নিয়েছিলেন · {stamp(row.priorTakenAt)}</small>}
            {handover&&<small>{stateNames[row.handover??'untracked']??row.handover}</small>}</td>
          <td>{stamp(row.lastInboundAt)}
            {row.ingressRetry&&<small>WhatsApp গ্রহণের সর্বশেষ নথিভুক্ত retry · {retryStates[row.ingressRetry.state]}
              {' · '}এই বার্তার চেষ্টা {row.ingressRetry.totalAttempts.toLocaleString('bn-BD')}
              {row.ingressRetry.receivedAt&&' · কিউতে নথিভুক্ত '+stamp(row.ingressRetry.receivedAt)}
              {row.ingressRetry.nextAt&&' · পরের নির্ধারিত চেষ্টা '+stamp(row.ingressRetry.nextAt)}
              {row.ingressRetry.failedAt&&' · ব্যর্থতার সময় '+stamp(row.ingressRetry.failedAt)}
              {row.ingressRetry.conflictAt&&' · অমিলের সময় '+stamp(row.ingressRetry.conflictAt)}
              {row.ingressRetry.state==='recovered'&&' · সফল চেষ্টার সময় নথিভুক্ত নেই'}</small>}
          </td>
          {waiting?<><td>{duration(row.waitingSeconds)}</td>
            <td><PendingRules row={row} agencyName={agencyName} onSetup={onSetup}/></td></>:
            <><td>{stamp(row.assignedAt)}</td>{handover&&<><td>{stamp(row.requestedAt)}</td><td>{stamp(row.takenAt)}{row.takenBy&&<small>{row.takenBy}</small>}</td></>}
              <td>{row.firstReplyTimeUnknown?'পাঠানো হয়েছে · সময় নথিভুক্ত নেই':stamp(row.firstReplyAt)}</td>
              <td>{row.hasStaffReply?duration(row.firstReplySeconds):
                row.firstWaitSeconds!=null?'অপেক্ষা · '+duration(row.firstWaitSeconds):'—'}</td>
              {drill.metric==='awaiting'&&<td>{duration(row.waitingSeconds)}</td>}
              {followup&&<td>{stamp(row.dueAt)}</td>}{drill.metric==='completed'&&<td>{stamp(row.completedAt)}</td>}</>}
        </tr>)}</tbody></table></div>}
      {(before||page.next)&&<div className={s.tabs}>
        {before&&<button type="button" onClick={()=>changePage()}>আগের পাতা</button>}
        {page.next&&<button type="button" onClick={()=>changePage(page.next!)}>পরের পাতা</button>}
      </div>}
    </>}
  </section>;
}
