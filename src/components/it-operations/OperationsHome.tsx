'use client';
import {useEffect,useState} from 'react';
import {useDashboardScope} from '@/components/command-center/DashboardScope';
import {ReadFailure} from '@/lib/dashboard/read-json';
import dynamic from 'next/dynamic';
// Fetch verified data while the selected presentation bundle loads.
const OperationsContent=dynamic(()=>import('./OperationsDashboard').then(module=>module.OperationsContent),{loading:()=> <div role="status">Loading workspace…</div>});
import {useOperationsLanguage} from './OperationsPreferences';
import {useOperationsRuntime} from './OperationsRuntime';
import {loadOperationsSnapshot,operationsCanRead,operationsIdentity,operationsRequestKey} from './data';
import type {OperationsSnapshot} from './model';

type Result={key:string;data:OperationsSnapshot|null;denied:boolean;failed:boolean};
export default function OperationsHome(){
 const runtime=useOperationsRuntime(),scope=useDashboardScope(),{language}=useOperationsLanguage();
 const company=runtime?.company??'alislah',allowed=!!runtime&&!!scope&&operationsCanRead(company,runtime.profile);
 const identity=runtime&&scope?operationsIdentity(company,runtime.profile,scope):'unverified';
 const [revision,setRevision]=useState(0),[result,setResult]=useState<Result|null>(null);
 const key=operationsRequestKey(identity,revision),current=result?.key===key?result:null;
 const id=runtime?.profile.id,name=runtime?.profile.name,username=runtime?.profile.username,role=runtime?.profile.role;
 useEffect(()=>{
  if(!allowed||id===undefined||name===undefined)return;
  const controller=new AbortController();
  void loadOperationsSnapshot(company,{id,name,username,role},controller.signal)
   .then(data=>{if(!controller.signal.aborted)setResult({key,data,denied:false,failed:false});})
   .catch(error=>{if(!controller.signal.aborted)setResult({key,data:null,denied:error instanceof ReadFailure&&[401,403].includes(error.status),failed:true});});
  return()=>controller.abort();
 },[allowed,company,id,name,username,role,key]);
 const denied=!allowed||current?.denied===true;
 const error=current?.failed&&!denied?(language==='bn'?'বর্তমান কাজের সারাংশ যাচাই করা যায়নি। আবার চেষ্টা করুন।':'The current operations summary could not be verified. Please try again.'):null;
 return <OperationsContent role={role} company={company} data={allowed&&!denied?current?.data??null:null} loading={allowed&&!current} error={error} denied={denied} onRefresh={()=>setRevision(value=>value+1)}/>;
}
