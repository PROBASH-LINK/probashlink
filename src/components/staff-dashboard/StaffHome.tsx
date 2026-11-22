'use client';
import {useEffect,useState} from 'react';
import {useDashboardScope} from '@/components/command-center/DashboardScope';
import {ReadFailure} from '@/lib/dashboard/read-json';
import dynamic from 'next/dynamic';
// Fetch verified data while the selected presentation bundle loads.
const StaffContent=dynamic(()=>import('./StaffDashboard').then(module=>module.StaffContent),{loading:()=> <div role="status">Loading workspace…</div>});
import {useStaffLanguage} from './StaffPreferences';
import {useStaffRuntime} from './StaffRuntime';
import {loadStaffSnapshot,staffCanRead,staffIdentity,staffRequestKey} from './data';
import StaffWorkflowTasks from './StaffWorkflowTasks';
import type {StaffFilter,StaffSnapshot} from './model';
type Result={key:string;data:StaffSnapshot|null;denied:boolean;failed:boolean};
type Controls={identity:string;filter:StaffFilter;query:string;page:number};
export default function StaffHome(){
 const runtime=useStaffRuntime(),scope=useDashboardScope(),{language}=useStaffLanguage();
 const company=runtime?.company??'alislah',allowed=!!runtime&&!!scope&&staffCanRead(company,runtime.profile);
 const identity=runtime&&scope?staffIdentity(company,runtime.profile,scope):'unverified';
 const [controls,setControls]=useState<Controls|null>(null),[revision,setRevision]=useState(0),[result,setResult]=useState<Result|null>(null);
 const currentControls=controls?.identity===identity?controls:{identity,filter:'all' as StaffFilter,query:'',page:0};
 const {filter,query,page}=currentControls,key=staffRequestKey(identity,{filter,query,page,revision}),current=result?.key===key?result:null;
 const id=runtime?.profile.id,name=runtime?.profile.name,username=runtime?.profile.username,role=runtime?.profile.role;
 useEffect(()=>{
  if(!allowed||id===undefined||name===undefined)return;
  const controller=new AbortController();
  void loadStaffSnapshot(company,{id,name,username,role},{filter,query,page},controller.signal)
   .then(data=>{if(!controller.signal.aborted)setResult({key,data,denied:false,failed:false});})
   .catch(error=>{if(!controller.signal.aborted)setResult({key,data:null,denied:error instanceof ReadFailure&&[401,403].includes(error.status),failed:true});});
  return()=>controller.abort();
 },[allowed,company,id,name,username,role,key,filter,query,page]);
 const denied=!allowed||current?.denied===true;
 const error=current?.failed&&!denied?(language==='bn'?'আপনার বরাদ্দ করা কাজ যাচাই করা যায়নি। আবার চেষ্টা করুন।':'Your assigned work could not be verified. Please try again.'):null;
 return <StaffContent key={identity} company={company} profile={runtime?.profile} data={allowed&&!denied?current?.data??null:null} loading={allowed&&!current} error={error} denied={denied} filter={filter} query={query} page={page}
  workflowTasks={runtime&&allowed&&!denied?<StaffWorkflowTasks company={company} profile={runtime.profile} identity={identity} language={language}/>:null}
  onFilter={value=>{if(['all','today','overdue','new'].includes(value))setControls({...currentControls,filter:value,page:0});}}
  onQuery={value=>setControls({...currentControls,query:value.slice(0,120).replace(/[\u0000-\u001f\u007f]/g,''),page:0})}
  onPage={value=>{if(Number.isSafeInteger(value)&&value>=0&&value<=10000)setControls({...currentControls,page:value});}}
  onReset={()=>setControls({identity,filter:'all',query:'',page:0})}
  onRefresh={()=>setRevision(value=>value+1)}/>;
}
