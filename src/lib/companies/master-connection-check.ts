import 'server-only';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import {requireCompanyAccess} from './access';
import {businessProject,companyProjectRefs} from './business-project';
import {localCompanyConnectionPreview} from './connection-transport';
import type {IsolatedCompanyId} from './catalog';

export async function masterConnectionCheck(request:Request,company:IsolatedCompanyId,expectedRun?:string){
 if(!localCompanyConnectionPreview(request)||
    (request.method==='POST'&&request.headers.get('origin')!==process.env.APP_ORIGIN))throw new AccessError(404,'NOT_FOUND');
 // Both authorization helpers see the actual validated same-origin wire Host, including on POST.
 const verifiedRequest=new Request(process.env.APP_ORIGIN+new URL(request.url).pathname,{method:request.method,headers:request.headers});
 const master=await requireMasterOwner(verifiedRequest),agency=await requireCompanyAccess(company,verifiedRequest);
 if(master.user.id!==agency.user.id||agency.company!==company||agency.companyRole!=='owner'||
    master.masterStaffId!=='7'||!agency.profile.username.trim())throw new AccessError(403,'MASTER_CONNECTION_DENIED');

 // This preview capability is independently limited to its single approved activity journal event.
 // It does not enable ordinary destination business mutations.
 const config=businessProject(company,false,process.env);
 const action=request.method==='POST'?'WRITE':'READ';
 const capability=process.env[company.toUpperCase()+'_MASTER_CONNECTION_'+action+'_CAPABILITY'];
 if(!capability||!/^[a-f0-9]{64}$/.test(capability))throw new AccessError(503,'MASTER_CONNECTION_CAPABILITY_UNAVAILABLE');
 const response=await fetch(config.url+'/rest/v1/rpc/company_master_connection_review',{
  method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
  body:JSON.stringify({p_company:company,p_project:companyProjectRefs[company],p_actor:master.user.id,p_organization:master.organizationId,
   p_master_staff:master.masterStaffId,p_username:agency.profile.username,p_record:request.method==='POST',p_expected_run:expectedRun??null,p_capability:capability})
 });
 if(!response.ok)throw new AccessError(response.status===403?403:response.status===409?409:503,'MASTER_CONNECTION_UNAVAILABLE');
 const data=await response.json();
 if(data?.company!==company||data.project!==companyProjectRefs[company]||typeof data.run!=='string'||
   !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(data.run)||
   !Number.isSafeInteger(data.categories)||data.categories<0||
   (data.journalId!==null&&(!Number.isSafeInteger(data.journalId)||data.journalId<=0))||
   (expectedRun!==undefined&&(data.run!==expectedRun||data.journalId===null)))throw new AccessError(503,'MASTER_CONNECTION_RESPONSE_INVALID');
 return {company,project:companyProjectRefs[company],run:data.run as string,categories:data.categories as number,journalId:data.journalId as number|null};
}
