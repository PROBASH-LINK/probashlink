'use client';
import {History} from 'lucide-react';
import AgencyAccordion,{useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {useAgencyManagement} from '@/components/master-dashboard/AgencyManagement';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {useAgencyCommunicationObservation} from '@/components/master-dashboard/AgencyCommunicationObservation';
import {useMetaActivity} from '@/components/communication/MetaChannelActivity';

import {useEffect,useState,type ReactNode} from 'react';
import {channelNames,getReportResponse,stamp} from '@/lib/lead-routing/master-communication-report';
import InquiryTimeline from './InquiryTimeline';
import s from './routing.module.css';
import widgets from './operations-widgets.module.css';

type Issue={id:string;at:string;reason:string;code:string|null;channel:string;inquiry:string|null;attempts:number;receipt:string|null};
type Queue={items:Issue[];next:{beforeTime:string;beforeKey:string}|null;canRetry:boolean};
const reasons:Record<string,string>={
  incoming_processing_failed:'চেষ্টা শেষ হয়েছে, গ্রাহকের ইভেন্ট প্রক্রিয়া করা যায়নি',
  incoming_conflict:'একই ইভেন্টের তথ্য অমিল',
  assistant_processing_failed:'স্বয়ংক্রিয় উত্তর প্রস্তুত করা যায়নি',
  dispatch_unavailable:'চ্যানেলে পাঠানো শুরু করা যায়নি',
  acceptance_unknown:'Meta উত্তর গ্রহণ করেছে কি না অনিশ্চিত',
  provider_rejected:'Meta API পাঠানোর অনুরোধ প্রত্যাখ্যান করেছে',
  provider_failed:'Meta বার্তা পাঠাতে ব্যর্থ হয়েছে',
};

function RecoveryOverview({scope}:{scope:string}) {
  const label=useAgencyLabel(), observation=useAgencyCommunicationObservation();
  const {data,failed}=useMetaActivity(scope);
  const current=observation?.scope===scope?observation:null;
  const channels=['whatsapp','messenger'] as const;
  const worker=current?.controls.agentEnabled;
  const activity=[
    ...Object.entries(current?.activity??{}).map(([channel,at])=>({channel,at,kind:label(['সর্বশেষ প্রাপ্ত বার্তা','Last inbound'])})),
    ...Object.entries(current?.receipts??{}).map(([channel,at])=>({channel,at,kind:label(['সর্বশেষ রসিদ','Last receipt'])})),
  ].filter((row):row is {channel:string;at:string;kind:string}=>typeof row.at==='string')
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const missing=label(['পাওয়া যায়নি','Unavailable']);
  return <section className={widgets.section} aria-label={label(['পুনরুদ্ধারের অবস্থা','Recovery status'])}>
    <dl className={widgets.stats}>
      <div><dt>{label(['এআই ওয়ার্কার সেটিং','AI worker setting'])}</dt><dd>{typeof worker==='boolean'?(worker?'Enabled':'Paused'):missing}</dd></div>
      <div><dt>{label(['শেষ ওয়ার্কার রান','Last worker run'])}</dt><dd>{missing}</dd></div>
      <div><dt>{label(['ব্যর্থ Meta ডেলিভারি · ৩০ দিন','Failed Meta deliveries · 30 days'])}</dt><dd>{data?channels.reduce((n,k)=>n+data.channels[k].failed,0):'—'}</dd></div>
    </dl>
    <h4>{label(['চ্যানেলের সাম্প্রতিক কার্যক্রম','Recent channel activity'])}</h4>
    {activity.length?<ol className={widgets.timeline}>{activity.map(row=><li key={row.channel+row.kind}>
      {channelNames[row.channel]??row.channel} · {row.kind}<time dateTime={row.at}>{stamp(row.at)} · Dhaka</time></li>)}</ol>:
      <p>{current?'No channel activity timestamp recorded.':'Channel activity timestamps unavailable.'}</p>}
    {failed?<p role="alert">Meta recovery figures unavailable.</p>:!data?<p role="status">Loading recovery figures…</p>:
      scope==='all'&&data.recovery?<div className={widgets.table}><table><caption>Signed event retry queue</caption>
        <thead><tr><th>Channel</th><th>Queued</th><th>Failed</th><th>Conflicts</th><th>Latest receipt · Dhaka</th></tr></thead>
        <tbody>{channels.map(key=>{const row=data.recovery?.[key];return <tr key={key}><th scope="row">{channelNames[key]}</th>
          <td>{row?.pending??'—'}</td><td>{row?.failed??'—'}</td><td>{row?.conflicts??'—'}</td><td>{stamp(row?.lastReceived)}</td></tr>;})}</tbody></table></div>:
      <p>{scope==='all'?'Signed event queue figures unavailable.':'Organization retry queue and failure records are available in All agencies.'}</p>}
  </section>;
}

function RecoveryReview({items,canRetry,working,retry,embedded}:{
  items:Issue[];canRetry:boolean;working:string;retry:(issue:Issue)=>Promise<void>;embedded:boolean;
}) {
  const label=useAgencyLabel();
  const visible=useManagementSectionVisible();
  const [reason,setReason]=useState(''),[receipt,setReceipt]=useState('');
  const reasonLabel=(value:string)=>label([reasons[value]??value,value.replaceAll('_',' ')]);
  const reasonCounts=new Map<string,number>();
  for(const issue of items) reasonCounts.set(issue.reason,(reasonCounts.get(issue.reason)??0)+1);
  const receiptValue=(issue:Issue)=>issue.receipt??'__none';
  const receiptLabel=(value:string)=>value==='__none'?label(['রসিদ নথিভুক্ত নেই','No recorded receipt']):value;
  const reasonsOnPage=Array.from(new Set([...reasonCounts.keys(),...(reason?[reason]:[])])).sort();
  const receiptsOnPage=Array.from(new Set([...items.map(receiptValue),...(receipt?[receipt]:[])])).sort();
  const filtered=items.filter(issue=>(!reason||issue.reason===reason)&&(!receipt||receiptValue(issue)===receipt));
  return <>
    {embedded && items.length>0 && <section className={widgets.section} aria-label={label(['এই পাতার সমস্যার সারাংশ','Issue summary for this page'])}>
      <h4>{label(['এই পাতায় নথিভুক্ত সমস্যাগুলি','Recorded issues on this page'])}</h4>
      <dl className={widgets.stats}>{Array.from(reasonCounts,([type,count])=><div key={type}>
        <dt>{reasonLabel(type)}</dt><dd>{count}</dd></div>)}</dl>
      <div className={`${s.reportFilters} ${widgets.statusFilters}`}>
        <label>{label(['সমস্যার কারণ','Error reason'])}<select value={reason} onChange={event=>setReason(event.target.value)}>
          <option value="">{label(['সব কারণ','All reasons'])}</option>
          {reasonsOnPage.map(value=><option key={value} value={value}>{reasonLabel(value)}</option>)}</select></label>
        <label>{label(['রসিদের অবস্থা','Receipt status'])}<select value={receipt} onChange={event=>setReceipt(event.target.value)}>
          <option value="">{label(['সব অবস্থা','All statuses'])}</option>
          {receiptsOnPage.map(value=><option key={value} value={value}>{receiptLabel(value)}</option>)}</select></label>
      </div>
    </section>}
    {!items.length && <p>{label(['এই পাতায় পর্যালোচনার জন্য কোনো ব্যর্থ বার্তা নেই।','No failures on this page.'])}</p>}
    {items.length>0 && !filtered.length && <p role="status">{label(['এই পাতায় ফিল্টারের সঙ্গে মেলা রেকর্ড নেই।','No records on this page match these filters.'])}</p>}
      {filtered.length>0&&<div className={widgets.table}><table><caption>Recovery review · current page</caption><thead><tr>
        <th>Recorded · Dhaka</th><th>Channel</th><th>Issue</th><th>Attempts</th><th>Review</th></tr></thead><tbody>
        {filtered.map(issue=><tr key={issue.id}><td><time dateTime={issue.at}>{stamp(issue.at)}</time></td>
        <td>{channelNames[issue.channel]??issue.channel}</td><td>{reasonLabel(issue.reason)}
        {issue.code && <p>কারণ কোড · {issue.code}</p>}
        {issue.reason==='acceptance_unknown' && <p>ডেলিভারি নিশ্চিত হওয়ার অপেক্ষায়। Meta-র রসিদ আগের পাঠানোর রেকর্ডের সঙ্গে মিললে অবস্থা হালনাগাদ হবে।</p>}
        {issue.receipt && <p>Meta রসিদ · {issue.receipt}</p>}</td>
        <td>{issue.attempts??'—'}</td><td>
        {visible && issue.inquiry && <InquiryTimeline id={issue.inquiry}/>}
        {canRetry && issue.reason==='incoming_processing_failed' &&
          <button disabled={Boolean(working)} type="button" onClick={()=>void retry(issue)}>ইভেন্ট আবার প্রক্রিয়া করুন</button>}
      </td></tr>)}</tbody></table></div>}
  </>;
}

export default function ChannelFailures({canEdit,children,scope='all'}:{canEdit:boolean;children?:ReactNode;scope?:string}) {
  const embedded=!!useAgencyManagement();
  const sectionVisible=useManagementSectionVisible();
  const [open,setOpen]=useState(embedded);
  const [cursor,setCursor]=useState(''),[revision,refresh]=useState(0),[page,setPage]=useState<Queue|null>(null);
  const [error,setError]=useState(''),[working,setWorking]=useState(''),[notice,setNotice]=useState('');
  useEffect(()=>{
    if(!open||!sectionVisible||scope!=='all') return;
    const abort=new AbortController(),query=new URLSearchParams(cursor);
    query.set('view','channel-failures');
    let reading=false;
    async function read() {
      if (reading || document.visibilityState==='hidden') return;
      reading=true;
      try {
        const res=await getReportResponse('/api/admin/communication?'+query,abort.signal);
        const data=await res.json();
        if (!Array.isArray(data.items)||data.items.some((issue:Issue)=>
          typeof issue?.reason!=='string'||!issue.reason||typeof issue.id!=='string'||
          (issue.receipt!=null&&typeof issue.receipt!=='string')))
          throw Error('চ্যানেলের ব্যর্থতার তালিকা পাওয়া যায়নি।');
        if (!abort.signal.aborted) {setPage(data);setError('');}
      } catch(e) {if (!abort.signal.aborted) {setPage(null);setError(e instanceof Error?e.message:'তালিকা পাওয়া যায়নি।');}}
      finally {reading=false;}
    }
    void read();
    const timer=window.setInterval(read,30000);
    document.addEventListener('visibilitychange',read);
    return ()=>{abort.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',read);};
  },[cursor,revision,open,scope,sectionVisible]);

  async function retry(issue:Issue) {
    if (working || !canEdit || !page?.canRetry || issue.reason!=='incoming_processing_failed') return;
    setWorking(issue.id);setNotice('');
    try {
      const response=await fetch('/api/admin/communication',{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'retry-inbound',issue:issue.id})});
      if (!response.ok) throw Error();
      setNotice('গ্রাহকের ইভেন্টটি আবার প্রক্রিয়া করার সারিতে রাখা হয়েছে।');
    } catch {setNotice('সারিতে রাখা নিশ্চিত হয়নি। তালিকার সর্বশেষ অবস্থা দেখুন।');}
    finally {setWorking('');refresh(n=>n+1);}
  }
  return <AgencyAccordion open={embedded?true:undefined} onToggle={e=>setOpen(e.currentTarget.open)} className={s.detail} icon={History} label={['লগ ও পুনরুদ্ধার','Logs & recovery']}>
    {open&&embedded&&sectionVisible&&<RecoveryOverview scope={scope}/>}
    {open&&scope==='all'&&<>{error?<p role="alert">{error}</p>:!page?<p role="status">তালিকা লোড হচ্ছে…</p>:<>
      <RecoveryReview key={cursor} items={page.items} canRetry={canEdit&&page.canRetry} working={working} retry={retry} embedded={embedded}/>
      {page.next && <button type="button" onClick={()=>{setPage(null);setCursor(new URLSearchParams(page.next!).toString());}}>আগের ঘটনাগুলি</button>}
    </>}
    {cursor && <button type="button" onClick={()=>{setPage(null);setCursor('');}}>সর্বশেষ ঘটনাগুলি</button>}
    <button type="button" onClick={()=>refresh(n=>n+1)}>তালিকা হালনাগাদ করুন</button>
    {notice && <p role="status">{notice}</p>}
    {children}</>}
  </AgencyAccordion>;
}
