'use client';

import {useEffect,useState,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import dynamic from 'next/dynamic';
import MasterControlCenter from './MasterControlCenter';
import {MasterModuleContent} from './MasterModuleNavigation';
import {masterModules,masterModuleHref} from '@/lib/master-dashboard/menu-routes';
import type {CompanyId} from '@/lib/master-dashboard/companies';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import {isMasterSnapshot,type CompanyScope,type ControlView} from '@/lib/master-dashboard/control-center';
import {ReadFailure,readJsonWithRetry} from '@/lib/dashboard/read-json';
import {createClient} from '@/utils/supabase/client';
import {useMasterLanguage} from './MasterDashboardPreferences';

const MasterStaff=dynamic(()=>import('@/components/master-staff/MasterStaff'));

/** Auth remains in the existing server pages and snapshot API. This container only presents their data. */
export default function MasterDashboard({initialView='overview',initialCompany='alislah',initialScope,grandMaster=false,grandMasterEligible=false,moduleCompany,moduleId,children,leadRouting,agencyRegistry,agencyIntake,hasCentralRouting,hourlyReport=false,embeddedPage,platformWorkspace=false}:{
 initialView?:ControlView;initialCompany?:CompanyId;initialScope?:CompanyScope;grandMaster?:boolean;grandMasterEligible?:boolean;
 moduleCompany?:CompanyId;moduleId?:string;leadRouting?:ReactNode;agencyRegistry?:ReactNode;agencyIntake?:'read'|'write';hasCentralRouting?:boolean;children?:ReactNode;hourlyReport?:boolean;
 /** A standalone Master page rendered inside the shell with its own title; it loads its own data. */
 embeddedPage?:{bn:string;en:string};platformWorkspace?:boolean;
}) {
 const router=useRouter();
 const {language}=useMasterLanguage();
 const embedded=Boolean(moduleCompany&&moduleId);
 const standalone=hourlyReport||Boolean(embeddedPage);
 const activeCompany=moduleCompany??initialCompany;
 const scope:CompanyScope=embedded?activeCompany:initialScope??activeCompany;
 const activeModule=masterModules.find(item=>item.id===moduleId);
 const [result,setResult]=useState<{key:string;snapshot:MasterSnapshot|null;error:string}>({key:'',snapshot:null,error:''});
 const [actionError,setActionError]=useState('');
 const [revision,setRevision]=useState(0),[signingOut,setSigningOut]=useState(false);
 const staffView=initialView==='staff'&&scope!=='all';
 const executiveView=initialView==='overview';
 const requestKey=`${executiveView?'executive':'portfolio'}:${revision}`;
 const loading=result.key!==requestKey;
 const snapshot=result.snapshot;
 const error=actionError||(result.key===requestKey?result.error:'');
 useEffect(()=>{
  if(embedded||staffView||standalone)return;
  const abort=new AbortController();
  readJsonWithRetry(executiveView?'/api/admin/overview?details=executive':'/api/admin/overview',abort.signal).then((result:unknown)=>{
   if(!isMasterSnapshot(result))throw Error('Invalid portfolio snapshot');
   if(!abort.signal.aborted){setResult({key:requestKey,snapshot:result,error:''});}
  }).catch(error=>{
   if(abort.signal.aborted)return;
   if(error instanceof ReadFailure&&error.status===401){setResult({key:requestKey,snapshot:null,error:'refresh'});window.location.replace('/login');return;}
   if(error instanceof ReadFailure&&error.status===403){setResult({key:requestKey,snapshot:null,error:'refresh'});window.location.replace('/management/dashboard');return;}
   setResult(previous=>({key:requestKey,snapshot:previous.snapshot,error:'refresh'}));
  });
  return()=>abort.abort();
 },[requestKey,embedded,staffView,standalone,executiveView]);
 function navigate(view:ControlView,nextScope:CompanyScope){
  if(view==='staff'&&nextScope!=='all'){router.push(`/admin/staff?company=${nextScope}`);return;}
  const params=new URLSearchParams({view,...(nextScope==='all'?{scope:'all'}:{company:nextScope})});
  router.push(`/admin?${params}`);
 }
 function changeScope(next:CompanyScope){
  if(hourlyReport){router.push(`/admin/reports/hourly?company=${next}`);}
  else if(embedded&&next!=='all'){
   const nextModule=activeModule?.[next]!==null?moduleId:'reports';
   router.push(masterModuleHref(next,nextModule??'reports'));
  }else navigate(embedded?'overview':initialView,next);
 }
 function refresh(){
  if(loading)return;
  if(initialView==='companies' && agencyIntake) window.dispatchEvent(new Event('probashlink:refresh-agency-intake'));
  setActionError('');setRevision(value=>value+1);
 }
 async function signOut(){
  if(signingOut)return;
  setSigningOut(true);
  try{const client=await createClient();const result=await client.auth.signOut();if(result.error)throw result.error;window.location.replace('/login');}
  catch{setActionError('signout');setSigningOut(false);}
 }
 return <MasterControlCenter platformWorkspace={platformWorkspace} grandMaster={grandMaster} grandMasterEligible={grandMasterEligible} leadRouting={leadRouting} agencyRegistry={agencyRegistry} agencyIntake={agencyIntake} hasCentralRouting={hasCentralRouting} snapshot={snapshot} loading={!embedded&&!staffView&&!standalone&&loading} error={error}
  view={initialView} scope={scope} onScope={changeScope} onView={view=>navigate(view,staffView&&view==='staff'?'all':scope)}
  onRefresh={refresh} onSignOut={signOut} signingOut={signingOut}
  embeddedTitle={hourlyReport?(language==='bn'?'দৈনিক স্টাফ বরাদ্দ':'Daily staff assignments'):embeddedPage?embeddedPage[language]:embedded?activeModule?.label:undefined} compactStaff={staffView}>
  {standalone?children:embedded?<MasterModuleContent key={`${activeCompany}:${moduleId}`} company={activeCompany}>{children}</MasterModuleContent>:
   staffView?<MasterStaff key={activeCompany} initialCompany={activeCompany} lockCompany/>:undefined}
 </MasterControlCenter>;
}
