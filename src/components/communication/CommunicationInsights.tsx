'use client';

import {useState} from 'react';
import {queryOptions,useQuery} from '@tanstack/react-query';
import {Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {getReportResponse,reportPath,stamp,type InquiryRow,type Report} from '@/lib/lead-routing/master-communication-report';
import styles from './management-widgets.module.css';

type Page={items:InquiryRow[];next:string|null;matchedCount:number;asOf:string;revision:string};

export function reportPageQuery(query:URLSearchParams) {
  const path=reportPath+'?'+query.toString();
  return queryOptions({queryKey:['master-inquiry-report-page',path],retry:false,staleTime:Infinity,gcTime:0,
    queryFn:async({signal}):Promise<Page>=>{
      const body=await (await getReportResponse(path,signal)).json();
      if(!Array.isArray(body?.items)||body.asOf!==query.get('asOf')||body.revision!==query.get('revision'))
        throw Error('রিপোর্টের বিস্তারিত তথ্য পাওয়া যায়নি।');
      const agency=query.get('drillAgency')??query.get('agency'),staff=query.get('staff'),channel=query.get('channel');
      if(!body.items.every((row:InquiryRow)=>row&&(!agency||(row.agency??row.routingPreference??'__central')===agency)
        &&(!staff||row.staff===staff)&&(!channel||row.channel===channel)))
        throw Error('নির্বাচিত ফিল্টারে রিপোর্ট পাওয়া যায়নি।');
      return body;
    }});
}

export function reportSummaryQuery(search:string) {
  const path=reportPath+'?'+search;
  return queryOptions({queryKey:['master-inquiry-report-summary',path],retry:false,staleTime:15000,gcTime:1000,
    queryFn:async({signal}):Promise<Report>=>await (await getReportResponse(path,signal)).json()});
}

type DeadlineMetric='followups'|'overdue';

function detailQuery(search:string,report:Report,metric:'inquiries'|DeadlineMetric,before?:string) {
  const query=new URLSearchParams(search);
  query.set('metric',metric);query.set('asOf',report.asOf);query.set('revision',report.revision);
  if(before) query.set('before',before);
  return reportPageQuery(query);
}

function buckets(times:number[],locale:string,outgoing:number[]=[]) {
  const timestamps=[...times,...outgoing];
  const first=Math.min(...timestamps),last=Math.max(...timestamps);
  const hour=3600000,day=24*hour;
  const unit=last-first<day?hour:Math.max(1,Math.ceil((last-first)/day/14))*day;
  const start=Math.floor((first+6*hour)/unit)*unit-6*hour;
  const clock=new Intl.DateTimeFormat(locale,{timeZone:'Asia/Dhaka',month:'short',day:'numeric',...(unit===hour?{hour:'numeric'}:{})});
  const points=Array.from({length:Math.floor((last-start)/unit)+1},(_,index)=>({label:clock.format(start+index*unit),count:0,outgoing:0}));
  for(const t of times) points[Math.floor((t-start)/unit)].count++;
  for(const t of outgoing) points[Math.floor((t-start)/unit)].outgoing++;
  return {points,days:unit/day};
}

function TimeSeries({times,unit,outgoing}:{times:number[];unit:string;outgoing?:number[]}) {
  const label=useAgencyLabel(),locale=label(['bn-BD','en-GB']);
  const series=buckets(times,locale,outgoing);
  const sentLabel=label(['বহির্গামী','Outgoing']);
  return <>
    <div aria-hidden="true"><ResponsiveContainer width="100%" height={125} minWidth={0}>
      <LineChart data={series.points} margin={{top:7,right:12,bottom:2,left:0}}>
        <XAxis dataKey="label" minTickGap={24} tick={{fontSize:10,fill:'var(--agency-muted)'}} stroke="var(--agency-line)"/>
        <YAxis width={32} allowDecimals={false} tick={{fontSize:10,fill:'var(--agency-muted)'}} stroke="var(--agency-line)"/>
        <Tooltip labelStyle={{color:'var(--agency-ink)'}} contentStyle={{background:'var(--agency-surface)',borderColor:'var(--agency-line)'}}/>
        <Line dataKey="count" name={unit} stroke="var(--agency-blue)" strokeWidth={2} isAnimationActive={false}/>
        {outgoing&&<Line dataKey="outgoing" name={sentLabel} stroke="var(--agency-purple)" strokeDasharray="5 3" strokeWidth={2} isAnimationActive={false}/>}
      </LineChart>
    </ResponsiveContainer></div>
    <details><summary>{label(['চার্টের হিসাব · ঢাকা','Chart values · Dhaka'])}</summary>
      <p>{series.days<1?label(['প্রতি ঘণ্টা','Hourly intervals']):label(['প্রতি বাক্সে দিন','Days per interval'])+' · '+series.days}</p>
      <ul>{series.points.map((point,i)=><li key={i}>{point.label} · {unit} {point.count.toLocaleString(locale)}
        {outgoing&&<> · {sentLabel} {point.outgoing.toLocaleString(locale)}</>}</li>)}</ul>
    </details></>;
}

function MessageTrend({inquiry,search}:{inquiry:string;search:string}) {
  const label=useAgencyLabel(),visible=useManagementSectionVisible();
  const query=useQuery({queryKey:['master-inquiry-message-trend',search,inquiry],enabled:visible,retry:false,gcTime:0,refetchOnWindowFocus:false,
    queryFn:async({signal})=>{
      const params=new URLSearchParams({view:'message-status',id:inquiry});
      const body=await (await getReportResponse('/api/admin/communication?'+params,signal)).json();
      if(!Array.isArray(body.items)) throw Error('বার্তার সময় পাওয়া যায়নি।');
      const filter=new URLSearchParams(search),from=filter.get('from'),to=filter.get('to'),channel=filter.get('channel');
      const start=from?Date.parse(from+'T'+(filter.get('startTime')??'00:00')+':00+06:00'):-Infinity;
      const end=to?Date.parse(to+'T'+(filter.get('endTime')??'23:59')+':00+06:00')+60000:Infinity;
      const incoming:number[]=[],outgoing:number[]=[];
      for(const row of body.items){
        const t=Date.parse(row?.occurred_at);
        if((channel&&row?.channel!==channel)||!Number.isFinite(t)||t<start||t>=end) continue;
        if(row.direction==='inbound') incoming.push(t);
        if(row.direction==='outbound') outgoing.push(t);
      }
      return {incoming,outgoing,returned:body.items.length,olderPossible:Boolean(body.next)};
    }});
  if(query.isError)return <p role="alert">{query.error.message} <button type="button" onClick={()=>void query.refetch()}>{label(['আবার চেষ্টা করুন','Retry'])}</button></p>;
  if(!query.data)return <p role="status">{label(['বার্তার সময় পড়া হচ্ছে…','Loading message times…'])}</p>;
  const {incoming,outgoing,returned,olderPossible}=query.data;
  return <><p>{label(['প্রাপ্ত · অবিচ্ছিন্ন রেখা','Incoming · solid line'])} {incoming.length} · {label(['বহির্গামী · ছেদযুক্ত রেখা','Outgoing · dashed line'])} {outgoing.length} · {label(['পরীক্ষিত সাম্প্রতিক বার্তার রেকর্ড','Recent message records examined'])} {returned}
    {olderPossible&&<> · {label(['পুরোনো বার্তা এই পাতার বাইরে থাকতে পারে','Older messages may exist beyond this page'])}</>}</p>
    {incoming.length+outgoing.length>0?<TimeSeries times={incoming} outgoing={outgoing} unit={label(['প্রাপ্ত','Incoming'])}/>:<p>{label(['এই পাতায় নির্বাচিত সময় ও চ্যানেলের বার্তা নেই।','No messages match the time and channel filters on this page.'])}</p>}
    {outgoing.length>0&&<p>{label(['বহির্গামী বার্তার নথিভুক্ত সময় দেখানো হয়েছে। ডেলিভারির ফল ডেলিভারি টেবিলে পাওয়া যায়।','Outgoing records use the recorded message time. Delivery outcomes appear in the delivery table.'])}</p>}</>;
}

export function InquiryReceiptTrend({search,report}:{search:string;report:Report}) {
  const label=useAgencyLabel(),locale=label(['bn-BD','en-GB']);
  const visible=useManagementSectionVisible();
  const [selected,setSelected]=useState('');
  const query=useQuery({...detailQuery(search,report,'inquiries'),enabled:visible&&report.totals.inquiries>0});
  const count=report.totals.inquiries;
  const data=query.data;
  const times=(data?.items??[]).map(row=>Date.parse(row.receivedAt??'')).filter(Number.isFinite);
  const agency=new URLSearchParams(search).get('agency');
  const options=(data?.matchedCount===count?data.items:[]).filter(row=>/^[1-9]\d*$/.test(row.id)&&(!agency||(row.agency??row.routingPreference??'__central')===agency));
  return <figure className={styles.figure}>
    <figcaption>{label(['অনুসন্ধান প্রাপ্তির প্রবণতা','Incoming inquiry trend'])}</figcaption>
    {count===0?<p>{label(['এই ফিল্টারে কোনো অনুসন্ধান নেই।','No inquiries match these filters.'])}</p>:
      query.isError?<p role="alert">{query.error.message} <button type="button" onClick={()=>void query.refetch()}>{label(['আবার চেষ্টা করুন','Retry'])}</button></p>:
      !data?<p role="status">{label(['প্রাপ্তির সময় পড়া হচ্ছে…','Loading receipt times…'])}</p>:
      data.matchedCount!==count?<p role="status">{label(['রিপোর্ট বদলেছে। হালনাগাদ করুন।','The report changed. Refresh to view the trend.'])}</p>:
      !times.length?<p>{label(['প্রাপ্তির সময় পাওয়া যায়নি।','Receipt timestamps unavailable.'])}</p>:
      <><p>{label(['নির্বাচিত অনুসন্ধান','Matching inquiries'])} {count.toLocaleString(locale)} · {label(['এই চার্টে সময়সহ রেকর্ড','Timestamped records plotted'])} {times.length.toLocaleString(locale)}{data.next&&<> · {label(['প্রথম পাতার রেকর্ড','First report page only'])}</>}</p>
        <TimeSeries times={times} unit={label(['অনুসন্ধান','Inquiries'])}/></>}
    <p>{label(['প্রতিটি অনুসন্ধান একবার গণনা হয়। সকল অনুসন্ধানের প্রাপ্ত ও বহির্গামী বার্তার পূর্ণ সময়ভিত্তিক হিসাব এখানে পাওয়া যায় না।','Each inquiry counts once. Historical incoming and outgoing totals across all inquiries are unavailable in this report.'])}</p>
    {options.length>0&&<><label>{label(['একটি অনুসন্ধানের প্রাপ্ত ও বহির্গামী বার্তার প্রবণতা','Incoming and outgoing message trends for one inquiry'])} <select value={options.some(row=>row.id===selected)?selected:''} onChange={e=>setSelected(e.target.value)}>
      <option value="">{label(['অনুসন্ধান নির্বাচন করুন','Select an inquiry'])}</option>{options.map(row=><option key={row.id} value={row.id}>#{row.id}</option>)}</select></label>
      {selected&&options.some(row=>row.id===selected)&&<MessageTrend key={search+'/'+selected} inquiry={selected} search={search}/>}</>}
  </figure>;
}

function DeadlinePage({search,report,metric}:{search:string;report:Report;metric:DeadlineMetric}) {
  const label=useAgencyLabel(),visible=useManagementSectionVisible();
  const [cursors,setCursors]=useState<string[]>([]);
  const count=report.totals[metric],overdue=metric==='overdue';
  const result=useQuery({...detailQuery(search,report,metric,cursors.at(-1)),enabled:visible&&count>0});
  if(count===0) return <p>{overdue?label(['সময়সীমা পেরিয়েছে এমন ফলো-আপ নেই।','No overdue follow-ups.']):label(['নির্ধারিত ফলো-আপ নেই।','No scheduled follow-ups.'])}</p>;
  if(result.isError) return <p role="alert">{result.error.message} <button type="button" onClick={()=>void result.refetch()}>{label(['আবার চেষ্টা করুন','Retry'])}</button></p>;
  if(!result.data) return <p role="status">{label(['সময়সীমা পড়া হচ্ছে…','Loading deadlines…'])}</p>;
  if(result.data.matchedCount!==count) return <p>{label(['রিপোর্ট বদলেছে। সময়সীমা আবার খুলুন।','The report changed. Reopen the deadlines.'])}</p>;
  const {items,next}=result.data;
  const rows=items.filter(row=>Number.isFinite(Date.parse(row.dueAt??''))).sort((a,b)=>Date.parse(a.dueAt!)-Date.parse(b.dueAt!));
  return <><p>{overdue?label(['সময়সীমা পেরিয়েছে','Overdue follow-ups']):label(['নির্ধারিত ফলো-আপ','Scheduled follow-ups'])} {count} · {label(['এই পাতায় সময়সহ রেকর্ড','Dated records on this page'])} {rows.length}</p>
    {!!rows.length&&<div className={styles.table}><table><thead><tr><th>{label(['অনুসন্ধান','Inquiry'])}</th><th>{label(['সময়সীমা · ঢাকা','Due · Dhaka'])}</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.id}><th scope="row">#{row.id}</th><td>{stamp(row.dueAt)}</td></tr>)}</tbody></table></div>}
    {cursors.length>0&&<button type="button" onClick={()=>setCursors(history=>history.slice(0,-1))}>{label(['আগের পাতা','Previous page'])}</button>}
    {next&&<button type="button" onClick={()=>setCursors(history=>[...history,next])}>{label(['পরের পাতা','Next page'])}</button>}</>;
}

function Deadlines({agency}:{agency:string}) {
  const [metric,setMetric]=useState<DeadlineMetric>('followups');
  const search=agency==='all'?'':new URLSearchParams({agency}).toString();
  const visible=useManagementSectionVisible();
  const query=useQuery({...reportSummaryQuery(search),enabled:visible});
  const label=useAgencyLabel();
  if(query.isError) return <p role="alert">{query.error.message} <button type="button" onClick={()=>void query.refetch()}>{label(['আবার চেষ্টা করুন','Retry'])}</button></p>;
  return <><label>{label(['ফলো-আপের তালিকা','Follow-up queue'])} <select value={metric} onChange={e=>setMetric(e.target.value==='overdue'?'overdue':'followups')}>
    <option value="followups">{label(['সব নির্ধারিত সময়','All deadlines'])}</option>
    <option value="overdue">{label(['সময়সীমা পেরিয়েছে','Overdue only'])}</option></select></label>
    {query.data?<DeadlinePage key={metric+'/'+query.data.revision} search={search} report={query.data} metric={metric}/>:<p role="status">{label(['লোড হচ্ছে…','Loading…'])}</p>}</>;
}

export function FollowupDeadlines({agency}:{agency:string}) {
  const [open,setOpen]=useState(false);
  const label=useAgencyLabel();
  return <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>{label(['ফলো-আপের নির্ধারিত সময় ও বিলম্বিত কাজ','Follow-up deadlines and overdue queue'])}</summary>
    {open&&<Deadlines key={agency} agency={agency}/>}</details>;
}
