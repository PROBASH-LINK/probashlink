'use client';
import {useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {parseLeadReportRequest, type LeadReportFilters} from '@/lib/reports/lead-performance';
import {useQuery} from '@tanstack/react-query';
import {dhakaDay} from '@/lib/dashboard/overview';
import css from './LeadReports.module.css';
import LeadPerformanceReport from '@/components/reports/LeadPerformanceReport';
type Counts={leads:number;new_leads:number;interested:number;visits:number;attempts:number;connected:number;sales:number|null};
type Data={salesAvailable?:boolean;from:string;to:string;totals:Counts;staff:(Counts&{name:string})[];sources:(Counts&{name:string})[];staffOptions:string[];sourceOptions:string[]};
type CompanyReportWorkspace={key:string;load:(filters:Record<string,string>,signal?:AbortSignal)=>Promise<Data>};
export default function LeadReports({workspace}:{workspace?:CompanyReportWorkspace}={}){
 return workspace?<CompanyLeadReports workspace={workspace}/>:<LeadCenterPerformance/>;
}
function LeadCenterPerformance(){
 const params=useSearchParams(), key=params.toString();
 let initialFilters:LeadReportFilters|undefined;
 if(['from','to','country','staff','source','as_of','asOf','status','page','page_size','report_metric'].some(name=>params.has(name))){
  try{initialFilters=parseLeadReportRequest(new URLSearchParams(key));}
  catch{return <div className={css.panel} role="alert"><h1>রিপোর্টের ফিল্টার সঠিক নয়</h1><p>লিংকের তারিখ, দেশ অথবা snapshot যাচাই করা যায়নি। এই ফিল্টারের পরিবর্তে অন্য হিসাব দেখানো হচ্ছে না।</p><a href="/management/dashboard/whatsapp-chat?view=reports">নতুন রিপোর্ট নির্বাচন করুন</a></div>;}
 }
 return <LeadPerformanceReport key={key} initialCountry={null} initialFilters={initialFilters}/>;
}
function CompanyLeadReports({workspace}:{workspace:CompanyReportWorkspace}){
 const [filters,setFilters]=useState(()=>({from:dhakaDay(new Date(Date.now()-29*86400000)),to:dhakaDay(new Date()),staff:'',source:''}));
 const [applied,setApplied]=useState(filters);
 const query=useQuery({queryKey:['lead-center',workspace?.key??'al-islah','full-report',applied],queryFn:async({signal}):Promise<Data>=>{
  if(workspace)return workspace.load(applied,signal);
  const response=await fetch(`/api/lead-center/report?${new URLSearchParams(applied)}`,{cache:'no-store',signal});
  if(!response.ok)throw Error(response.status===401?'Please sign in again.':response.status===400?'Choose a valid date range of up to 367 days.':'Could not load reports. Please retry.');
  return response.json();
 },placeholderData:previous=>previous,staleTime:15000,refetchOnWindowFocus:true,retry:false});
 const data=query.isError||query.isPlaceholderData?undefined:query.data;
 const number=(n:number|null)=>n===null?'—':Number(n).toLocaleString('en-GB');
 return <div className={css.root}><header className={css.heading}><h1>Work reports</h1><button onClick={()=>query.refetch()} disabled={query.isFetching}>Refresh</button><button onClick={()=>window.print()} disabled={!data||query.isFetching}>Print report</button></header>
 <form className={css.panel} onSubmit={e=>{e.preventDefault();setApplied({...filters});}}>
 <div className="flex flex-wrap items-end gap-3">
 <label>Start date<input className="block border rounded p-2" aria-label="Start date" type="date" required value={filters.from} onChange={e=>setFilters({...filters,from:e.target.value})}/></label>
 <label>End date<input className="block border rounded p-2" aria-label="End date" type="date" required min={filters.from} value={filters.to} onChange={e=>setFilters({...filters,to:e.target.value})}/></label>
 <label>Staff<select className="block border rounded p-2" aria-label="Report staff" value={filters.staff} onChange={e=>setFilters({...filters,staff:e.target.value})}><option value="">All authorized staff</option>{query.data?.staffOptions.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Source<select className="block border rounded p-2" aria-label="Report source" value={filters.source} onChange={e=>setFilters({...filters,source:e.target.value})}><option value="">All sources</option>{query.data?.sourceOptions.map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select></label>
 <button className="border rounded p-2" type="submit" disabled={query.isFetching}>Show report</button></div></form>
 {query.error&&<p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Retry</button></p>}
 {query.isFetching&&<p role="status">Loading report…</p>}
 {data&&<section className={css.panel}><h2>{data.from} — {data.to} · Dhaka time</h2><p>All matching records.</p>
 <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">{[['Leads created',data.totals.leads],['Call attempts',data.totals.attempts],['Connected calls',data.totals.connected],['Sales (unique leads)',data.totals.sales]].map(([label,n])=><div key={label} className="border rounded p-3"><p>{label}</p><strong>{n===null?'—':number(Number(n))}</strong></div>)}</div>
 <p>Counts use lead creation dates, recorded calls and sale events within this period. Calls to older leads are included. Connected calls use staff-reported outcomes, not call duration; sales require a recorded sale event.</p>
 {data.salesAvailable===false&&<p>Sale records are not connected for this company yet. A dash means unavailable, not zero.</p>}
 <h3>Results by source</h3><div className={css.table}><table><thead><tr><th>Source</th><th>Lead</th><th>New status</th><th>Interested</th><th>Visit planned</th><th>Attempts</th><th>Connected</th><th>Sale</th></tr></thead><tbody>{data.sources.map(r=><tr key={r.name}><td>{r.name.replaceAll('_',' ')}</td>{[r.leads,r.new_leads,r.interested,r.visits,r.attempts,r.connected,r.sales].map((n,i)=><td key={i}>{number(n)}</td>)}</tr>)}</tbody></table></div>
 <h3>Results by staff</h3><p>Leads and sales use the assigned owner; calls use the recorded caller. A staff filter matches both lead ownership and caller.</p><div className={css.table}><table><thead><tr><th>Staff</th><th>Lead</th><th>Attempts</th><th>Connected</th><th>Sale</th></tr></thead><tbody>{data.staff.map(r=><tr key={r.name}><td>{r.name}</td>{[r.leads,r.attempts,r.connected,r.sales].map((n,i)=><td key={i}>{number(n)}</td>)}</tr>)}</tbody></table></div>
 {!data.sources.length&&<p>No activity matches these filters.</p>}
 </section>}</div>;
}
