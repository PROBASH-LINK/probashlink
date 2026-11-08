'use client';
import {useMemo} from 'react';
import {useSearchParams} from 'next/navigation';
import {CompanyRuntime} from '@/components/companies/CompanyRuntime';
import {companies,companyDetails,isIsolatedCompanyId,type IsolatedCompanyId} from '@/lib/companies/catalog';
import MoneyReceiptWorkspace,{type ReceiptWorkspaceAdapter} from './MoneyReceiptWorkspace';
import type {OperationsAdapter,OperationsResult} from '@/lib/companies/srp-operations';
const records=Array.from({length:25},(_,i)=>({id:i+1,voucher_no:`MR-${2041+i}`,passport_id:i%3+1,passport_name:['Sample Customer','Sample Applicant','Sample Traveller'][i%3],passport_no:`TEST${i%3+1}0001`,date:'2026-10-29',method:i%2?'Bank':'Cash',purpose:'Visa Payment',gross_amount:[7500,12000,8000][i%3],charge_amount:0,amount:[7500,12000,8000][i%3],status:['Pending','Approved','Rejected'][i%3],admin:'Sample Admin',note:'Preview sample only',transaction_id:i%2?`SAMPLE-${i}`:null,attachment_url:null}));
const passports=[1,2,3].map(id=>({id,name:['Sample Customer','Sample Applicant','Sample Traveller'][id-1],passport_no:`TEST${id}0001`,unique_id:`SAMPLE-${id}`,amount:350000,paid:50000,due:300000,staff:'Sample Staff'}));
// AL ISLAH uses its own (non-adapter) receipt page; this sample-only adapter has no
// operations, so it never touches Supabase. readOnly keeps approve/new receipt from
// reaching the real AL finance API.
function AlislahReceiptsPreview(){
 const workspace=useMemo(()=>({name:'Al Islah International',brand:undefined as unknown as ReceiptWorkspaceAdapter['brand'],profile:{name:'Sample Admin',role:'Admin'},readOnly:true,load:async()=>records}) as ReceiptWorkspaceAdapter,[]);
 return <MoneyReceiptWorkspace key="alislah" workspace={workspace}/>;
}
const previewNav=(current:string)=><nav className="mb-4 flex flex-wrap items-center gap-3 text-xs" aria-label="Company receipt previews"><strong>নমুনা তথ্য · Save/Approval বন্ধ</strong>{(['alislah','thawabet','srp','mahmuda','ayman'] as const).map(id=><a className="rounded-lg border p-2" aria-current={current===id?'page':undefined} key={id} href={`?company=${id}`}>{companies[id].name}</a>)}</nav>;
export default function CompanyReceiptsPreview(){
 const query=useSearchParams(),key=query.get('company');
 if(key==='alislah')return <main className="min-h-screen bg-surface-slate-50 p-3 md:p-6">{previewNav('alislah')}<AlislahReceiptsPreview/></main>;
 return <IsolatedReceiptsPreview company={isIsolatedCompanyId(key)?key:'thawabet'}/>;
}
function IsolatedReceiptsPreview({company}:{company:IsolatedCompanyId}){
 const workspace=useMemo(()=>{const blocked=async()=>{throw Error('Preview only. No receipt, approval, upload or balance is saved.');};const operations:OperationsAdapter={company,profile:{name:'Sample Admin',role:'Admin'},read:async(view,_id,search='',page=0)=>{const term=search.toLowerCase();const rows=view==='passport-search'?passports.filter(p=>`${p.name} ${p.passport_no}`.toLowerCase().includes(term)):records.filter(r=>`${r.voucher_no} ${r.passport_name} ${r.passport_no}`.toLowerCase().includes(term));return {company,rows:view==='passport-search'?rows:rows.slice(page*20,(page+1)*20),total:rows.length,page} as unknown as OperationsResult;},config:async()=>({company,categories:[],offices:[],takamol:[],staff:[],ledgerClosed:false}),save:blocked,upload:blocked,workflow:blocked};return {name:companies[company].name,brand:{name:companies[company].name,license:companies[company].license,...companyDetails[company]},profile:operations.profile,operations,readOnly:false,load:async()=>records};},[company]);
 return <CompanyRuntime company={company}><main className="min-h-screen bg-surface-slate-50 p-3 md:p-6">{previewNav(company)}<MoneyReceiptWorkspace key={company} workspace={workspace}/></main></CompanyRuntime>;
}
