'use client';
import OperationsShell from '@/components/it-operations/OperationsShell';
import LegacyPassportWorkspace from './LegacyPassportWorkspace';
import type {CompanyId} from '@/lib/companies/catalog';
const profile={id:'preview',name:'Sample IT user',username:'sample.it',role:'Operations' as const};
const rows=Array.from({length:10},(_,i)=>({id:1001+i,unique_id:String(1231+i),name:`Sample Candidate ${i+1}`,passport_no:`SAMPLE${1001+i}`,staff:i%2?'Sample Staff Two':'Sample Staff One',country:'Saudi Arabia',date:'2026-10-27',category:'Sample Work',amount:390000,paid:0,due:390000,status:'Active',mobile:'01900000000',passport_scan:null,takamol_ticket_status:'Pending',takamol_status:'Pending'}));
export default function LegacyPassportPreview({company='alislah',workflow=false}:{company?:CompanyId;workflow?:boolean}){return <OperationsShell company={company} profile={profile} preview onSignOut={()=>{}}><p className="text-xs mb-4">নমুনা তথ্য · কোনো পরিবর্তন বা রিকোয়েস্ট সেভ হবে না</p><LegacyPassportWorkspace company={company} profile={profile} workflow={workflow} preview={{data:{company,page:0,total:10,rows,stats:{total:10,currentMonth:10,previousMonth:0},staff:[{id:1,name:'Sample Staff One',username:'sample.one'},{id:2,name:'Sample Staff Two',username:'sample.two'}],categories:[{trade:'Sample Work',type:'Normal',rate:'390000'}]}}}/></OperationsShell>;}
