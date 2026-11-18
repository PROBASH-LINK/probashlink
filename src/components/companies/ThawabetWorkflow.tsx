'use client';
import {useWorkspaceCompany} from './CompanyRuntime';
import {companies,companyDetails,hasCompanyFinance} from '@/lib/companies/catalog';
import {useMemo,useEffect,useRef,useState} from 'react';
import ThawabetPoliceStatus from './ThawabetPoliceStatus';
import {companyPoliceUpdater} from '@/lib/companies/thawabet-workflow';
import WorkflowView from '@/components/passports/WorkflowView';
import type {useWorkflowPageLogic} from '@/app/management/dashboard/passports/workflow/useWorkflowPageLogic';
import toast from 'react-hot-toast';
import {workflowPassport,workflowSource,type WorkflowPassport} from '@/app/management/dashboard/passports/workflow/workflow-types';
import {useRouter} from 'next/navigation';
import {createSrpOperations,type OperationsProfile} from '@/lib/companies/srp-operations';
import {createMahmudaOperations} from '@/lib/companies/mahmuda-operations';
import {createAymanOperations} from '@/lib/companies/ayman-operations';
export default function ThawabetWorkflow({profile}:{profile:OperationsProfile}){
 const company=useWorkspaceCompany(),router=useRouter();
 const savePolice=useMemo(()=>companyPoliceUpdater(company),[company]);
 const workspace=useMemo(()=>company==='srp'?createSrpOperations(profile):company==='mahmuda'?createMahmudaOperations(profile):company==='ayman'?createAymanOperations(profile):undefined,[company,profile]);
 const [modalConfig,setModalConfig]=useState<{isOpen:boolean;passport:WorkflowPassport|null;editingField:string;currentStatus:string}>({isOpen:false,passport:null,editingField:'',currentStatus:''}),[costModalConfig,setCostModalConfig]=useState<{isOpen:boolean;item:WorkflowPassport|null}>({isOpen:false,item:null}),[jobCost,setJobCost]=useState<string|number>(''),[otherCost,setOtherCost]=useState<string|number>(''),[savingCost,setSavingCost]=useState(false),[costData,setCostData]=useState<Record<string,unknown>|null>(null),[staffList,setStaffList]=useState<string[]>([]);
 useEffect(()=>{if(workspace)workspace.config().then(v=>setStaffList(v.staff.map(st=>String(st.name)))).catch(()=>toast.error('Could not load company staff.'));},[workspace]);
 const openStage=async(value:React.SetStateAction<ReturnType<typeof useWorkflowPageLogic>['states']['modalConfig']>)=>{const config=typeof value==='function'?value(modalConfig):value;if(!workspace)return;try{if(!config.isOpen){setModalConfig(config);return;}if(!config.passport)return;const data=await workspace.read('passport',config.passport.id);setModalConfig({...config,passport:workflowPassport(data.passport)});}catch(e){toast.error(e instanceof Error?e.message:'Could not open workflow.');}};
 const reload=()=>setRefresh(n=>n+1);
 const canEdit=!!workspace&&['Admin','HR'].includes(profile.role);
 const update=async(id:number,patch:Record<string,unknown>)=>{
  if(!workspace)return;
  try{
   const displayed=current?.rows?.find(row=>row.id===id)?.[workflowSource];
   if(!displayed)throw Error('Refresh the workflow before saving.');
   const record=(await workspace.read('passport',id)).passport;
   if(record.id!==id||Object.keys(patch).some(field=>!Object.hasOwn(displayed,field)||(displayed[field]??null)!==(record[field]??null)))
    throw Error('The workflow changed. Refresh before saving.');
   await workspace.workflow(record,patch);reload();toast.success('Workflow saved.');
  }catch(e){toast.error(e instanceof Error?e.message:'The update was not confirmed.');}
 };

 const [page,setPage]=useState(0),[searchTerm,setSearchTerm]=useState(''),[issuedFilter,setIssuedFilter]=useState('ALL_PASSPORT'),[refresh,setRefresh]=useState(0),[isDownloading,setIsDownloading]=useState(false);
 const reportRef=useRef<HTMLDivElement>(null);
 type Row=ReturnType<typeof useWorkflowPageLogic>['states']['displayPassports'][number];
 const [result,setResult]=useState<{key:string;rows?:Row[];total?:number;error?:string;editable?:string[]}>();
 const key=JSON.stringify([company,page,searchTerm,issuedFilter,refresh]);
 const current=result?.key===key?result:undefined;
 useEffect(()=>{
  const abort=new AbortController();const timer=setTimeout(()=>{
   fetch(`/api/companies/${company}/read-model?${new URLSearchParams({view:'workflow',page:String(page),search:searchTerm,filter:issuedFilter})}`,{signal:abort.signal,cache:'no-store'}).then(async response=>{
    if(!response.ok)throw Error('Could not load workflows. Try again.');const data=await response.json();
    if(data.company!==company||data.page!==page||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||data.total<0)throw Error('Could not verify workflow data.');
    if(!abort.signal.aborted)setResult({key,rows:data.rows.map(workflowPassport),total:data.total,editable:Array.isArray(data.editableSimpleStages)?data.editableSimpleStages:[]});
   }).catch(e=>{if(!abort.signal.aborted)setResult({key,error:e.message});});
  },200);return()=>{clearTimeout(timer);abort.abort();};
 },[company,key,page,searchTerm,issuedFilter]);
 const blocked=()=>{toast('Changes are unavailable in this preview.');};
 const model:ReturnType<typeof useWorkflowPageLogic>={
  states:{currentUser:profile,loading:!current,searchTerm,selectedStaff:'',staffList,issuedFilter,page,totalCount:current?.total??0,canEdit,modalConfig,displayPassports:current?.rows??[],selectedCountry:'Saudi Arabia',isDownloading,reportRef,costModalConfig,jobCost,otherCost,savingCost},
  setters:{setSearchTerm,setSelectedStaff:blocked,setIssuedFilter,setPage,setModalConfig:openStage,setCostModalConfig,setJobCost,setOtherCost},
  handlers:{handleDelivered:async(id)=>{if(window.confirm('Mark this passport as delivered?'))await update(id,{status:'Delivered'});},handleUpdateOptimistic:()=>reload(),handleQuickStatusUpdate:async(id,val)=>{if(!workspace)return;try{const record=(await workspace.read('passport',id)).passport;await update(id,{ksa_status:val,...(val==='In Room'&&!record.in_room_date?{in_room_date:new Date().toISOString()}:{}),...(val==='In Work'&&!record.in_work_date?{in_work_date:new Date().toISOString()}:{})});}catch(e){toast.error(e instanceof Error?e.message:'Could not load this passport.');}},handleOpenCostModal:async(item)=>{if(hasCompanyFinance(company)){router.push(`/management/companies/${company}?module=expenses&passport_id=${encodeURIComponent(item.id)}`);return;}if(!workspace)return;try{const data=await workspace.read('passport',item.id);setCostData(data.cost);setJobCost(String(data.cost?.job_arrangement_cost??''));setOtherCost(String(data.passport.other_costs??''));setCostModalConfig({isOpen:true,item});}catch(e){toast.error(e instanceof Error?e.message:'Could not load costs.');}},handleSaveCosting:async(e)=>{e.preventDefault();if(!workspace||savingCost)return;setSavingCost(true);try{await workspace.save('cost',{id:costModalConfig.item!.id,job:Number(jobCost||0),other:Number(otherCost||0),expectedCost:costData});setCostModalConfig({isOpen:false,item:null});reload();toast.success('Cost saved.');}catch(err){toast.error(err instanceof Error?err.message:'Cost was not confirmed.');}finally{setSavingCost(false);}},handleDownloadPNG:async()=>{
   if(!reportRef.current||!current?.rows?.length)return;setIsDownloading(true);
   try{const {toPng}=await import('html-to-image');const url=await toPng(reportRef.current,{backgroundColor:'#ffffff',pixelRatio:2});const a=document.createElement('a');a.download=`${company}-workflow.png`;a.href=url;a.click();}catch{toast.error('Could not download this report.');}finally{setIsDownloading(false);}
  }}
 };
 return <WorkflowView model={model} policeStatus={company==='thawabet'||current?.editable?.includes('police_status')?item=><ThawabetPoliceStatus item={item} role={profile.role} save={savePolice} reload={reload}/>:undefined} workspace={workspace} readOnly={!workspace} error={current?.error} onRetry={()=>setRefresh(n=>n+1)} brand={{name:companies[company].name.toUpperCase(),license:companies[company].license.replace('RL-','RL - '),...(hasCompanyFinance(company)?{affiliation:companyDetails[company].affiliation,logo:companyDetails[company].logo}:{})}}/>;
}
