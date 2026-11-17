'use client';
import {useMemo,useState} from 'react';
import CompanyAdminShell from './CompanyAdminShell';
import CompanyWorkflow from './CompanyWorkflow';
import type {OperationsAdapter} from '@/lib/companies/srp-operations';
import type {useWorkflowPageLogic} from '@/app/management/dashboard/passports/workflow/useWorkflowPageLogic';
const records=Array.from({length:25},(_,i)=>({id:1042+i,name:['Sample Candidate','Sample Applicant','Sample Traveller'][i%3],passport_no:`SAMPLE${String(i+1).padStart(3,'0')}`,category:i%2?'Work visa':'Non-Takamol',staff:i%2?'Sample Nila':'Sample Rafi',date:'2026-10-26T09:30:00Z',takamol_ticket_status:i%3===0?'SCHEDULED|2026-11-02':'Pending',tasheer_status:i%4===0?'DONE':'Pending',bmet_training_status:i%5===0?'DONE':'Pending'}));
export default function CompanyWorkflowPreview(){
 const [searchTerm,setSearchTerm]=useState(''),[page,setPage]=useState(0);
 const [modalConfig,setModalConfig]=useState<{isOpen:boolean;passport:Record<string,unknown>|null;editingField:string;currentStatus:string}>({isOpen:false,passport:null,editingField:'',currentStatus:''});
 const workspace=useMemo(()=>{const blocked=async()=>{throw Error('Preview only: requests, uploads and notifications are disabled.');};return {company:'srp',profile:{role:'Admin'},config:async()=>({offices:[{name:'AL ISLAH INT'}],takamol:[{id:1,name:'LOAD-UNLOAD WORKER',is_non_takamol:false}],staff:[]}),workflow:blocked,save:blocked,upload:blocked,read:blocked} as unknown as OperationsAdapter;},[]);
 const filtered=useMemo(()=>records.filter(r=>`${r.name} ${r.passport_no}`.toLowerCase().includes(searchTerm.toLowerCase())),[searchTerm]);
 const model={states:{currentUser:{role:'Admin'},loading:false,searchTerm,selectedStaff:'',staffList:[],issuedFilter:'ALL_PASSPORT',page,totalCount:filtered.length,canEdit:true,modalConfig,displayPassports:filtered.slice(page*21,(page+1)*21),selectedCountry:'Saudi Arabia'},setters:{setSearchTerm,setPage,setModalConfig},handlers:{fetchWorkflows:()=>{},handleUpdateOptimistic:()=>{}}} as unknown as ReturnType<typeof useWorkflowPageLogic>;
 return <CompanyAdminShell company="alislah" profile={{id:'preview',name:'Sample Admin',username:'sample-admin',role:'Admin'}} counts={{unread:0,overdue:0,newLeads:0,groupUnread:0,total:25}} activePage="workflow" onSignOut={()=>{}}><p style={{fontSize:11,marginBottom:14}}>ডিজাইন প্রিভিউ · নমুনা তথ্য · রিকোয়েস্ট পাঠানো বন্ধ আছে</p><CompanyWorkflow model={model} workspace={workspace}/></CompanyAdminShell>;
}
