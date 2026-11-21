'use client';
import MarketplaceOperations,{type SlaTab} from '@/components/communication/MarketplaceOperations';
import AgencyChannelPanel,{type ChannelTab} from '@/components/communication/AgencyChannelPanel';
import MetaChannelActivity from '@/components/communication/MetaChannelActivity';
import WhatsAppDelivery from '@/components/communication/WhatsAppDelivery';

import {useEffect,useState,type ReactNode} from 'react';
import {Radio} from 'lucide-react';
import {useQueryClient} from '@tanstack/react-query';
import {InquiryReceiptTrend,reportSummaryQuery} from '@/components/communication/CommunicationInsights';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {useAgencyCommunicationObservation} from '@/components/master-dashboard/AgencyCommunicationObservation';
import {ManagementCards,useRevealManagementTarget,useAgencyManagement,type ManagementActions} from '@/components/master-dashboard/AgencyManagement';
import AgencyAccordion,{useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import RoutingSetup,{type RoutingSetupTarget} from './RoutingSetup';
import TransferRequests from './TransferRequests';
import ChannelFailures from './ChannelFailures';
import LeadAdsActivity from './LeadAdsActivity';
import HandoverQueue from './HandoverQueue';
import MessengerOwnershipReview from './MessengerOwnershipReview';
import CommunicationReportDetails from './CommunicationReportDetails';
import {activityMetrics,channelNames,dateInDhaka,duration,getReportResponse,handoverMetrics,metricLabels,reportPath,stamp,workloadMetrics,
  type Counts,type Drill,type Metric,type Report} from '@/lib/lead-routing/master-communication-report';
import s from './routing.module.css';

type Controls={activity:Record<string,string|null>;receipts?:Record<string,string|null>;lastReceipt:string|null;asOf:string;
  controls:{facebookEnabled:boolean|null;facebookVerifiedAt:string|null;whatsappLane:string;agentEnabled:boolean}};
type Period='today'|'week'|'custom'|'all';
type MonitorProps={
  agency:string;canEdit:boolean;sampleReportReader?:typeof getReportResponse;
  sampleAsOf?:string;initialPeriod?:Period;initialChannel?:string;children?:ReactNode;ledger?:ReactNode;onLedgerView?:(view:'assignments'|'history')=>void;
};
const englishMetrics:Record<Metric,string>={
  inquiries:'New inquiries',assigned:'Assigned',awaiting:'Awaiting staff reply',pending:'Pending assignment',
  firstReplies:'First staff reply',followups:'Scheduled follow-ups',completed:'Completed',ai:'AI handling',
  requested:'Handover',taken:'Staff takeover',open:'Open conversations',today:'Due today',
  overdue:'Overdue',waitingFirst:'Awaiting first reply',timedFirst:'Timed first replies',
};

function ChannelActivity({agency}:{agency:string}) {
  const [open,setOpen]=useState(false),[snapshot,setSnapshot]=useState<Controls|null>(null),[error,setError]=useState(''),[revision,refresh]=useState(0);
  useEffect(()=>{
    if (!open) return;
    const controller=new AbortController();
    async function read() {
      try {
        const params=agency==='all'?'':'?'+new URLSearchParams({agency});
        const response=await getReportResponse('/api/admin/communication'+params,controller.signal);
        const data=await response.json();
        if (!data?.controls||!data.activity) throw Error('সার্ভারে চ্যানেলের অবস্থা পাওয়া যায়নি।');
        if (!controller.signal.aborted) {setSnapshot(data);setError('');}
      } catch(e) {if (!controller.signal.aborted) {setSnapshot(null);setError(e instanceof Error?e.message:'চ্যানেলের অবস্থা পড়া যায়নি।');}}
    }
    void read();return ()=>controller.abort();
  },[open,agency,revision]);
  return <details className={s.detail} onToggle={e=>setOpen(e.currentTarget.open)}><summary>চ্যানেলের বর্তমান সংযোগ ও সর্বশেষ কার্যক্রম</summary>
    {open&&<>{error?<p role="alert">{error}</p>:!snapshot?<p>চ্যানেলের অবস্থা লোড হচ্ছে…</p>:<>
      {Object.entries(channelNames).map(([id,name])=><p key={id}>{name} · শেষ গ্রাহক বার্তা · {stamp(snapshot.activity[id])}</p>)}
      <p>WhatsApp · শেষ delivery update · {stamp([snapshot.lastReceipt,snapshot.receipts?.whatsapp].filter((v):v is string=>Boolean(v)).sort().at(-1))}</p>
      <p>Facebook Messenger · শেষ delivery update · {stamp(snapshot.receipts?.messenger)}</p>
      <p>ProbashLinkBD Messenger · {snapshot.controls.facebookEnabled == null ? 'Page binding পাওয়া যায়নি' :
        snapshot.controls.facebookEnabled ? 'বার্তা গ্রহণের সেটিং চালু' : 'বার্তা গ্রহণের সেটিং বন্ধ'}</p>
      {snapshot.controls.facebookEnabled != null && <p>সর্বশেষ webhook যাচাই · {snapshot.controls.facebookVerifiedAt ?
        stamp(snapshot.controls.facebookVerifiedAt) : 'যাচাইয়ের রেকর্ড নেই'}</p>}
      <p>কেন্দ্রীয় WhatsApp · {snapshot.controls.whatsappLane} · AI · {snapshot.controls.agentEnabled?'চালু':'বিরত'}</p>
    </>}<button type="button" onClick={()=>refresh(n=>n+1)}>হালনাগাদ করুন</button></>}
  </details>;
}

function ObservedChannels({agency}:{agency:string}) {
  const observation=useAgencyCommunicationObservation();
  const label=useAgencyLabel();
  if(!observation||observation.scope!==agency) return <p role="status">{label(['নির্বাচিত পরিসরের চ্যানেল তথ্য পাওয়া যায়নি।','Channel status for the selected scope is unavailable.'])}</p>;
  const {activity,receipts,controls}=observation;
  return <><div className={s.scroll}><table><caption>{label(['চ্যানেলের সর্বশেষ কার্যক্রম · ঢাকা','Latest channel activity · Dhaka'])}</caption>
    <thead><tr><th>{label(['চ্যানেল','Channel'])}</th><th>{label(['শেষ প্রাপ্ত বার্তা','Last incoming message'])}</th><th>{label(['শেষ ডেলিভারি রসিদ','Last delivery receipt'])}</th></tr></thead>
    <tbody>{(['whatsapp','messenger','website'] as const).map(id=><tr key={id}><th scope="row">{channelNames[id]}</th>
      <td>{stamp(activity[id])}</td><td>{id==='website'?'—':stamp(receipts[id])}</td></tr>)}</tbody></table></div>
    <p>{label(['Messenger সংযোগ','Messenger binding'])} · {controls.facebookEnabled===null?label(['পাওয়া যায়নি','Unavailable']):controls.facebookEnabled?label(['সক্রিয়','Enabled']):label(['বন্ধ','Disabled'])}
      {controls.facebookVerifiedAt&&<> · {label(['শেষ webhook যাচাই','Last webhook verification'])} {stamp(controls.facebookVerifiedAt)}</>}</p>
    <p>{label(['WhatsApp ইনবাউন্ড সেটিং','WhatsApp inbound setting'])} · {controls.whatsappLane??'—'} · AI · {controls.agentEnabled===null?label(['পাওয়া যায়নি','Unavailable']):controls.agentEnabled?label(['চালু','Enabled']):label(['বিরত','Paused'])}</p>
  </>;
}

function FilteredReport({search,onSetup,sampleReportReader,visual=false}:{
  search:string;visual?:boolean;onSetup?:(target:RoutingSetupTarget)=>void;sampleReportReader?:typeof getReportResponse;
}) {
  const label = useAgencyLabel();
  const visible=useManagementSectionVisible();
  const queryClient=useQueryClient();
  const metricLabel = (metric:Metric) => label([metricLabels[metric],englishMetrics[metric]]);
  const formatCount = new Intl.NumberFormat(label(['bn-BD','en-GB']));
  const [report,setReport]=useState<Report|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  const [drill,setDrill]=useState<Drill|null>(null),[exporting,setExporting]=useState(false),[exportError,setExportError]=useState('');
  const held=drill!==null||exporting;
  const readReport=sampleReportReader??getReportResponse;
  useEffect(()=>{
    if (held||!visible) return;
    const controller=new AbortController();
    let reading=false;
    async function read() {
      if (reading||(!sampleReportReader&&document.visibilityState==='hidden')) return;
      reading=true;
      try {
        const body=visual?await queryClient.fetchQuery(reportSummaryQuery(search)):
          await (await readReport(reportPath+'?'+search,controller.signal)).json();
        if (!body?.totals||!Array.isArray(body.agencies)||!Array.isArray(body.staff)||!body.revision||!body.asOf)
          throw Error('সার্ভার থেকে পূর্ণ রিপোর্ট পাওয়া যায়নি।');
        if (!controller.signal.aborted) {setReport(body);setError('');}
      } catch(e) {if (!controller.signal.aborted) {setReport(null);setError(e instanceof Error?e.message:'রিপোর্ট পড়া যায়নি।');}}
      finally {reading=false;}
    }
    void read();
    if (sampleReportReader) return ()=>controller.abort();
    const timer=window.setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',read);};
  },[search,revision,held,readReport,sampleReportReader,visual,visible,queryClient]);
  useEffect(()=>{
    const updated=()=>{setRevision(n=>n+1);setReport(null);setDrill(null);setExportError('');setError('');};
    window.addEventListener('probashlink:routing-rule-saved',updated);
    return ()=>window.removeEventListener('probashlink:routing-rule-saved',updated);
  },[]);
  function refresh() {if(visual) void queryClient.invalidateQueries({queryKey:reportSummaryQuery(search).queryKey,refetchType:'none'});setError('');setExportError('');setDrill(null);setReport(null);setRevision(n=>n+1);}
  function count(metric:Metric,counts:Counts,description:string,agency?:string,staff?:string){
    const value=counts[metric];
    if (typeof value!=='number') return <span title={label(['হিসাব পাওয়া যায়নি','Count unavailable'])}>—</span>;
    return <button className={s.reportNumber} type="button" aria-label={description+' · '+metricLabel(metric)+' · '+value}
      onClick={()=>setDrill({metric,agency,staff,label:description,count:value})}>{formatCount.format(value)}</button>;
  }
  async function downloadCsv() {
    if (!report || exporting) return;
    setExporting(true);setExportError('');
    try {
      const query=new URLSearchParams(search);
      query.set('format','csv');query.set('asOf',report.asOf);query.set('revision',report.revision);
      const response=await readReport(reportPath+'?'+query);
      if (!response.headers.get('content-type')?.includes('text/csv')) throw Error('সার্ভার থেকে CSV পাওয়া যায়নি।');
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');link.href=url;
      link.download=(sampleReportReader?'probashlink-sample-agency-report-':'probashlink-agency-report-')+dateInDhaka(new Date(report.asOf))+'.csv';
      document.body.append(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),30000);
    } catch(e) {setExportError(e instanceof Error?e.message:'CSV সংরক্ষণ করা যায়নি।');}
    finally {setExporting(false);}
  }
  if (error) return <p className={s.reportNotice} role="alert">{error} <button type="button" onClick={refresh}>আবার চেষ্টা করুন</button></p>;
  if (!report) return <p className={s.reportNotice} role="status">{sampleReportReader?'স্থানীয় নমুনা রিপোর্ট লোড হচ্ছে…':'কেন্দ্রীয় ডেটাবেস থেকে রিপোর্ট লোড হচ্ছে…'}</p>;
  const agencyName=(id:string)=>report.agencies.find(a=>a.id===id)?.name??id;
  const missingTimes=[
    ['অনুসন্ধান পাওয়ার সময়',report.dataGaps.receiptTime],['বরাদ্দের সময়',report.dataGaps.assignmentTime],
    ['প্রথম মানব উত্তর পাঠানোর সময়',report.dataGaps.firstReplyTime],['কাজ সম্পন্ন করার সময়',report.dataGaps.completionTime],
  ] as const;
  return <>
    <div className={s.reportActions}><span>হিসাবের সময় · {stamp(report.asOf)} (ঢাকা)</span>
      <button type="button" onClick={refresh}>{label(['রিপোর্ট হালনাগাদ','Refresh report'])}</button>
      <button type="button" disabled={exporting} onClick={downloadCsv}>{exporting?label(['CSV তৈরি হচ্ছে…','Preparing CSV…']):label(['রিপোর্ট CSV','Report CSV'])}</button></div>
    {report.coverage==='recorded'&&<p className={s.reportNotice}>{label([
      'হিসাবটি সংরক্ষিত রেকর্ড থেকে তৈরি। কিছু পুরোনো হস্তান্তর, সম্মতি ও retry-এর সময় অজানা থাকতে পারে।',
      'This report uses recorded events. Some historical handovers, consent records and retry times may be unavailable.',
    ])}</p>}
    {visual&&<InquiryReceiptTrend search={search} report={report}/>}
    {exportError&&<p className={s.reportNotice} role="alert">{exportError} <button type="button" onClick={refresh}>হালনাগাদ করুন</button></p>}
    <div className={s.scroll}><table className={s.reportTable}>
      <caption>{label(['এজেন্সিভিত্তিক অনুসন্ধান ও সাড়া','Agency activity'])}</caption><thead><tr><th scope="col">{label(['এজেন্সি','Agency'])}</th>
        {activityMetrics.map(k=><th scope="col" key={k}>{metricLabel(k)}</th>)}</tr></thead>
      <tbody>{report.agencies.map(a=><tr key={a.id}><th scope="row">{a.name}</th>
        {activityMetrics.map(k=><td key={k}>{count(k,a.counts,a.name,a.id)}</td>)}</tr>)}</tbody>
      <tfoot><tr><th scope="row">{label(['মোট','Total'])}</th>{activityMetrics.map(k=><td key={k}>{count(k,report.totals,'নির্বাচিত এজেন্সি')}</td>)}</tr></tfoot>
    </table></div>
    <p className={s.reportNote}>অনুসন্ধান, বরাদ্দ, প্রথম মানব উত্তর ও কাজ সম্পন্ন হওয়ার হিসাব নিজ নিজ ঘটনার তারিখে হয়। Follow-up-এর হিসাবে সক্রিয় কাজের নির্ধারিত তারিখ ব্যবহৃত হয়। একই অনুসন্ধানে একাধিক বার্তা থাকলেও প্রতিটি ঘরে সেটি একবারই গণনা হয়।</p>
    {missingTimes.some(([,n])=>n>0)&&<p className={s.reportNotice}>
      নির্বাচিত এজেন্সি ও চ্যানেলের কিছু রেকর্ডে {missingTimes.filter(([,n])=>n>0)
        .map(([label])=>label).join(', ')} পাওয়া যায়নি। সময়সীমা বা সাড়ার গড় হিসাব করতে সংশ্লিষ্ট সময় নথিভুক্ত থাকতে হয়।</p>}
    <h4 className={s.reportSubheading}>{label(['AI ও মানব Staff-এর হস্তান্তর','AI and staff handover'])}</h4>
    <div className={s.handoverCounts}>{handoverMetrics.map(k=><div key={k}><span>{metricLabel(k)}</span>{count(k,report.totals,'নির্বাচিত এজেন্সি')}</div>)}</div>
    <p className={s.reportNote}>অপেক্ষা, খোলা Chat ও হস্তান্তরের বর্তমান অবস্থা দেখানো হয় নির্বাচিত সময়ে আসা অনুসন্ধানের জন্য। আগের সব অপেক্ষমাণ অনুসন্ধান দেখতে “সব সময়” বেছে নিন।</p>
    {drill&&<CommunicationReportDetails key={[drill.metric,drill.agency,drill.staff].join('/')} search={search} report={report} drill={drill}
      onClose={()=>setDrill(null)} onRefresh={refresh} onSetup={onSetup} sampleReportReader={sampleReportReader}/>}
    <details className={s.detail}><summary>{label(['এজেন্সি অনুযায়ী Staff-এর কাজের চাপ ও প্রথম সাড়া','Staff workload & first reply'])}</summary>
      <p>প্রথম সাড়ার সময় বরাদ্দ থেকে Staff-এর প্রথম পাঠানো উত্তর পর্যন্ত। Website-এ প্রকাশের সময় নেওয়া হয়। Meta-তে sent রসিদের সময় নেওয়া হয়, আর সেই রসিদ না থাকলে API বার্তাটি গ্রহণের নথিভুক্ত সময় নেওয়া হয়। AI-এর উত্তর, অভ্যন্তরীণ নোট এবং delivered/read রসিদ এই সময় নির্ধারণ করে না।</p>
      <p>Staff কাজ সম্পন্ন করলে Follow-up শেষ হয়। কথোপকথন খোলা থাকলে সেটি খোলা Chat-এ থাকে। আজকের নির্ধারিত সময় পেরিয়ে গেলে একই Follow-up আজকের ও সময় পেরোনো দুই কলামেই দেখা যায়।</p>
      {report.staff.length===0?<p>এই ফিল্টারে কোনো Staff-এর তথ্য পাওয়া যায়নি।</p>:<div className={s.scroll}><table className={s.reportTable}><thead>
        <tr><th>{label(['এজেন্সি','Agency'])}</th><th>Staff</th>{workloadMetrics.map(k=><th key={k}>{metricLabel(k)}</th>)}
          <th>{label(['গড় প্রথম সাড়া','Average first reply'])}</th><th>{label(['প্রথম উত্তরের দীর্ঘতম চলতি অপেক্ষা','Longest current wait'])}</th></tr></thead>
        <tbody>{report.staff.map(member=>{
          const name=member.name||member.id,description=agencyName(member.agency)+' · '+name;
          return <tr key={member.agency+'/'+member.id}><td>{agencyName(member.agency)}</td><th scope="row">{name}</th>
            {workloadMetrics.map(k=><td key={k}>{count(k,member.counts,description,member.agency,member.id)}</td>)}
            <td>{member.avgFirstReplySeconds==null?'—':<button type="button" onClick={()=>setDrill({metric:'timedFirst',label:description,agency:member.agency,staff:member.id,count:member.counts.timedFirst})}>{duration(member.avgFirstReplySeconds)}</button>}</td>
            <td>{member.longestWaitSeconds==null?'—':<button type="button" onClick={()=>setDrill({metric:'waitingFirst',label:description,agency:member.agency,staff:member.id,count:member.counts.waitingFirst})}>{duration(member.longestWaitSeconds)}</button>}</td></tr>;
        })}</tbody></table></div>}
    </details>
  </>;
}

export default function CommunicationMonitor({agency,canEdit,sampleReportReader,sampleAsOf,initialPeriod,initialChannel='',children,ledger,onLedgerView}:MonitorProps) {
  const label = useAgencyLabel();
  const [period,setPeriod]=useState<Period>(initialPeriod??(sampleReportReader?'today':'all')),[channel,setChannel]=useState(initialChannel);
  const [today,setToday]=useState(()=>dateInDhaka(sampleAsOf?new Date(sampleAsOf):new Date()));
  const [from,setFrom]=useState(today),[to,setTo]=useState(today),[startTime,setStartTime]=useState('00:00'),[endTime,setEndTime]=useState('23:59');
  const [target,setTarget]=useState<RoutingSetupTarget>();
  const management=useAgencyManagement();
  const reveal=useRevealManagementTarget();
  const [slaTab,setSlaTab]=useState<SlaTab>('alerts');
  const [operationTarget,setOperationTarget]=useState<{section:'rules'|'escalations'|'alerts'}>();
  function showSetup(next:RoutingSetupTarget) {
    if(management) reveal('topics','agency-setup-controls');
    setTarget(next);
  }
  function showLedger(view:'assignments'|'history') {
    onLedgerView?.(view);
    reveal('advanced','agency-routing-assignments');
  }
  useEffect(()=>{
    if (sampleAsOf) return;
    const update=()=>setToday(dateInDhaka());
    const timer=window.setInterval(update,60000);document.addEventListener('visibilitychange',update);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',update);};
  },[sampleAsOf]);
  const query=new URLSearchParams();
  if (agency!=='all') query.set('agency',agency);
  if (channel) query.set('channel',channel);
  if (period==='custom') {
    query.set('from',from);query.set('to',to);query.set('startTime',startTime);query.set('endTime',endTime);
  } else if (period!=='all') {
    const weekStart=new Date(Date.parse(today+'T12:00:00+06:00')-6*86400000);
    query.set('from',period==='week'?dateInDhaka(weekStart):today);query.set('to',today);
  }
  const invalid=period==='custom'&&(!from||!to||!startTime||!endTime||(from+'T'+startTime)>(to+'T'+endTime));
  const search=query.toString();
  const reportControls=<div id="agency-channel-report" tabIndex={-1} className={s.monitor}>
    <div className={s.reportFilters}>{children}<label>{label(['সময় · ঢাকা','Period · Dhaka'])} <select value={period} onChange={e=>setPeriod(e.target.value as Period)}>
      <option value="today">{label(['আজ','Today'])}</option><option value="week">{label(['গত ৭ দিন','Last 7 days'])}</option><option value="custom">{label(['নির্দিষ্ট সময়','Custom'])}</option><option value="all">{label(['সব সময়','All time'])}</option>
    </select></label>
    {period==='custom'&&<>
      <label>শুরুর তারিখ <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>শুরুর সময় <input type="time" value={startTime} onChange={e=>setStartTime(e.target.value)}/></label>
      <label>শেষ তারিখ <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
      <label>শেষ সময় <input type="time" value={endTime} onChange={e=>setEndTime(e.target.value)}/></label>
    </>}
    <label>{label(['উৎস চ্যানেল','Channel'])} <select value={channel} onChange={e=>setChannel(e.target.value)}><option value="">{label(['সব চ্যানেল','All channels'])}</option>
      {Object.entries(channelNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label></div>
    {invalid?<p className={s.reportNotice} role="alert">শুরু ও শেষের তারিখ এবং সময় ক্রমানুসারে দিন।</p>:
      <FilteredReport key={search} search={search} visual={Boolean(management)&&!sampleReportReader} onSetup={sampleReportReader?undefined:showSetup} sampleReportReader={sampleReportReader}/>}
    </div>;
  const leadAds=<LeadAdsActivity key={'lead-ads-'+agency} agency={agency}/>;
  const handovers=<div id="agency-sla-queue"><HandoverQueue key={agency} agency={agency} canEdit={canEdit}/></div>;
  const setup=<div id="agency-setup-controls"><RoutingSetup key={management?agency:'all'} canEdit={canEdit} target={target} scope={management?agency:undefined}/></div>;
  const failures=(agency==='all'||management)&&<div id="agency-failure-log"><ChannelFailures key={agency} scope={agency} canEdit={canEdit}>
    {agency==='all'&&<MessengerOwnershipReview canEdit={canEdit}/>}</ChannelFailures></div>;
  const transfers=agency==='all'&&<TransferRequests canEdit={canEdit}/>;
  if(management&&!sampleReportReader) {
    const channelTab:ChannelTab=channel==='whatsapp'||channel==='messenger'||channel==='website'?channel:'activity';
    const selectChannel=(tab:ChannelTab)=>setChannel(tab==='activity'?'':tab);
    function openChannel(tab:ChannelTab) {
      selectChannel(tab);
      reveal('channel','agency-channel-tab-'+tab);
    }
    function selectSla(tab:SlaTab) {
      setOperationTarget(undefined);
      setSlaTab(tab);
    }
    function openSla(tab:SlaTab) {
      selectSla(tab);
      if(tab==='rules'&&canEdit&&agency!=='all') setOperationTarget({section:'rules'});
      reveal('sla','agency-sla-tab-'+tab);
    }
    const openNotifications=()=>document.getElementById('master-notification-trigger')?.click();
    const actions:ManagementActions={
      whatsapp:()=>openChannel('whatsapp'),messenger:()=>openChannel('messenger'),
      website:()=>openChannel('website'),activity:()=>openChannel('activity'),
      alerts:()=>openSla('alerts'),escalations:()=>openSla('escalations'),notices:()=>{openSla('notices');openNotifications();},
      topics:()=>showSetup({section:'coverage'}),duty:()=>showSetup({section:'duty',agency:agency==='all'?null:agency}),
      rules:()=>reveal('topics','agency-setup-controls'),assignments:()=>showLedger('assignments'),
      logs:()=>showLedger('history'),audit:()=>agency==='all'?showSetup({section:'history'}):showLedger('history'),
    };
    if(canEdit&&agency!=='all') actions.slaRules=()=>openSla('rules');
    if(agency==='all') {
      actions.transfers=()=>reveal('advanced','agency-transfer-requests');
      actions.errors=()=>reveal('logs','agency-failure-log');
      actions.recovery=()=>reveal('logs','agency-failure-log');
    }
    return <ManagementCards reportScope={agency} slots={{...management,advanced:<>{ledger}{management.advanced}{transfers&&<div id="agency-transfer-requests">{transfers}</div>}</>}}
      contents={{channel:<AgencyChannelPanel agency={agency} tab={channelTab} onTab={selectChannel}
          reportControls={reportControls} observed={<ObservedChannels agency={agency}/>} leadAds={leadAds}/>,
        sla:<MarketplaceOperations embedded agency={agency} canEdit={canEdit} target={operationTarget} tab={slaTab}
          onTab={selectSla} handovers={handovers} onNotifications={openNotifications}/>,
        topics:setup,logs:failures||<p>{label(['ব্যর্থ বার্তা ও পুনরুদ্ধার দেখতে সব এজেন্সি নির্বাচন করুন।','Select All Agencies to view channel failures and recovery.'])}</p>}}
      actions={actions} unavailable={{slaRules:label(['নিয়ম পরিবর্তন করতে লিখন অনুমতি ও একটি এজেন্সি প্রয়োজন।','Rule editing requires write access and one selected agency.']),
        errors:label(['সব এজেন্সি নির্বাচন করুন।','Select All Agencies.']),recovery:label(['সব এজেন্সি নির্বাচন করুন।','Select All Agencies.'])}}/>;
  }
  return <>
    <AgencyAccordion open icon={Radio} label={['চ্যানেলের কার্যক্রম','Channel activity']}>
      {reportControls}{!sampleReportReader&&<>
        <div id="agency-channel-activity" tabIndex={-1}><ChannelActivity key={'channel-'+agency} agency={agency}/></div>
        <div id="agency-channel-meta" tabIndex={-1}><MetaChannelActivity agency={agency}/></div>
        <div id="agency-channel-whatsapp"><WhatsAppDelivery agency={agency}/></div>
        {leadAds}
        <div id="agency-sla-operations" tabIndex={-1}><MarketplaceOperations agency={agency} canEdit={canEdit}/></div>
      </>}
    </AgencyAccordion>
    {!sampleReportReader&&<>{handovers}{setup}{transfers}{failures}{ledger}</>}
  </>;
}
