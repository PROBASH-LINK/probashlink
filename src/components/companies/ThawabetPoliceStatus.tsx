'use client';
import {useState} from 'react';
import toast from 'react-hot-toast';
import {workflowSource,type WorkflowPassport} from '@/app/management/dashboard/passports/workflow/workflow-types';
import type {PoliceStatus,companyPoliceUpdater} from '@/lib/companies/thawabet-workflow';

export default function ThawabetPoliceStatus({item,role,save,reload}:{item:WorkflowPassport;role:string;save:ReturnType<typeof companyPoliceUpdater>;reload:()=>void}){
 const [busy,setBusy]=useState(false);
 const raw=item[workflowSource].police_status;
 const expected=typeof raw==='string'?raw:null;
 const editable=role==='Admin'||role==='HR'&&['','PENDING','NO'].includes((expected??'').toUpperCase());
 return <select aria-label={`Police clearance · ${item.name||item.id}`} value={expected??''} disabled={busy||!editable}
   onChange={async event=>{
    const value=event.target.value as PoliceStatus;
    setBusy(true);
    try{await save(item.id,expected,value);reload();}catch(error){toast.error(error instanceof Error?error.message:'Could not confirm police clearance.');}finally{setBusy(false);}
   }}>
   {!['YES','NO'].includes(expected??'')&&<option value={expected??''}>{expected||'Pending'}</option>}
   <option value="YES">YES</option><option value="NO">NO</option>
 </select>;
}
