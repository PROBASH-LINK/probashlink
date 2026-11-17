'use client';
import {useState,useEffect} from 'react';
import Link from 'next/link';
import {companies,isCompanyId} from '@/lib/companies/catalog';
import styles from './company-workspace.module.css';
type Report={checkedAt:string;companies:{id:keyof typeof companies;leads:number;passports:number}[];totalLeads:number;totalPassports:number};
function isReport(value:unknown):value is Report {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const report=value as Record<string,unknown>;
 const isCount=(count:unknown):count is number=>typeof count==='number'&&Number.isSafeInteger(count)&&count>=0;
 if(!Array.isArray(report.companies)||report.companies.length!==Object.keys(companies).length||!isCount(report.totalLeads)||!isCount(report.totalPassports)||typeof report.checkedAt!=='string'||!Number.isFinite(Date.parse(report.checkedAt)))return false;
 const ids=new Set<string>();let leads=0,passports=0;
 for(const value of report.companies){
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const company=value as Record<string,unknown>;
  if(!isCompanyId(company.id)||ids.has(company.id)||!isCount(company.leads)||!isCount(company.passports))return false;
  ids.add(company.id);leads+=company.leads;passports+=company.passports;
 }
 return Number.isSafeInteger(leads)&&Number.isSafeInteger(passports)&&leads===report.totalLeads&&passports===report.totalPassports;
}
export default function CombinedCompanyReport(){
 const[data,setData]=useState<Report|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{const abort=new AbortController();fetch('/api/companies/report',{cache:'no-store',signal:abort.signal}).then(async r=>{if(!r.ok)throw Error(r.status===403?'This report is available only to the company owner.':'Could not load the company reports. Please try again.');const d:unknown=await r.json();if(!isReport(d))throw Error('Could not verify this report.');if(!abort.signal.aborted){setData(d);setError('');}}).catch(e=>{if(!abort.signal.aborted){setData(null);setError(e.message);}});return()=>abort.abort();},[revision]);
 return <main className={`${styles.content} ${styles.moduleContent}`}><Link href="/management/companies">← Company workspaces</Link><div className={styles.heading} style={{marginTop:24}}><div><p>OWNER REPORT</p><h1>All companies, one view</h1></div></div>{error?<div className={styles.empty} role="alert"><p>{error}</p><button onClick={()=>setRevision(n=>n+1)}>Try again</button></div>:!data?<div role="status">Loading company reports…</div>:<><div className={styles.tableWrap}><table><thead><tr><th>Company</th><th>Lead records</th><th>Passport records</th></tr></thead><tbody>{data.companies.map(c=><tr key={c.id}><td>{companies[c.id].name}</td><td>{c.leads.toLocaleString()}</td><td>{c.passports.toLocaleString()}</td></tr>)}<tr><td>Total records</td><td>{data.totalLeads.toLocaleString()}</td><td>{data.totalPassports.toLocaleString()}</td></tr></tbody></table></div><p className={styles.notice}>Records are counted separately in each company. The totals are not a count of unique people across companies.</p><p className={styles.notice}>Updated {new Date(data.checkedAt).toLocaleString()}</p></>}</main>;
}
