'use client';

import {useEffect,useState,type ReactNode} from 'react';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {signOut} from '@/lib/security/browser-session';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import StaffShell from './StaffShell';

/** A presentation check only. The inbox API still verifies membership and assignment. */
export function inquiryStaffProfile(value:unknown,company:string):ManagementProfile|null {
 if(!isCompanyId(company)||!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 if(row.role!=='Staff'||typeof row.name!=='string'||!row.name.trim()||
   !(typeof row.id==='string'&&row.id.trim().length>0||typeof row.id==='number'&&Number.isSafeInteger(row.id)&&row.id>0))return null;
 if(company!=='alislah'&&row.company!==company)return null;
 if(company==='alislah'&&row.company!==undefined&&row.company!=='alislah')return null;
 if(row.username!==undefined&&typeof row.username!=='string')return null;
 return {id:row.id as string|number,name:row.name,role:'Staff',username:row.username as string|undefined};
}

export default function AssignedInquiryFrame({company,agencyView,children}:{company:string;agencyView:boolean;children:ReactNode}){
 const eligible=isCompanyId(company)&&!agencyView;
 const [result,setResult]=useState<{key:string;profile:ManagementProfile|null}>();
 useEffect(()=>{
  if(!eligible)return;
  const abort=new AbortController();
  const query=new URLSearchParams({portal:'management',view:'workspace',...(company==='alislah'?{}:{company})});
  // Read the existing authenticated profile, not browser caches or Google metadata.
  // Marketplace-only and other-role users retain their existing authorized inbox.
  fetch('/api/auth/profile?'+query,{credentials:'same-origin',cache:'no-store',signal:abort.signal})
   .then(async response=>response.ok?inquiryStaffProfile(await response.json(),company):null)
   .catch(()=>null).then(profile=>{if(!abort.signal.aborted)setResult({key:company,profile});});
  return()=>abort.abort();
 },[company,eligible]);
 if(eligible&&result?.key!==company)return <main role="status" className="p-6">Loading staff workspace…</main>;
 if(eligible&&result?.profile)return <StaffShell company={company as CompanyId} profile={result.profile} onSignOut={()=>{void signOut();}}><div data-central-staff-inbox>{children}</div></StaffShell>;
 return <main>{children}</main>;
}
