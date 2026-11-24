import 'server-only';
import type {ManagementRole} from '@/lib/security/management-access';
const companyRoles:Record<string,ManagementRole>={owner:'Admin',admin:'Admin',hr:'HR',staff:'Staff',operations:'Operations'};
import {companyServices,isIsolatedCompanyId,type IsolatedCompanyId} from './catalog';
import {createServerSupabase} from '@/utils/supabase/server';
import {AccessError,authenticationFailureStatus} from '@/lib/security/access';
import {configuredIdentityAllowed} from '@/lib/security/auth-config';
import {companySameOrigin} from './request-origin';
import {workspaceHostMatches,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {employeeOnboardingStatus,OnboardingReadError} from '@/lib/security/onboarding';
import {isUuid} from '@/lib/security/policy';

function masterCompanyProfile(value:unknown,company:IsolatedCompanyId,userId:string){
 const grant=value as Record<string,unknown>|null;
 if(!grant||grant.company!==company||grant.master!==true||grant.role!=='owner'||grant.identityScope!=='management'||
  !isUuid(userId)||grant.authUserId!==userId||!isUuid(grant.organizationId)||
  typeof grant.staffId!=='number'||!Number.isSafeInteger(grant.staffId)||grant.staffId<=0||grant.staffId===7||
  typeof grant.name!=='string'||!grant.name.trim()||typeof grant.username!=='string'||!grant.username.trim()){
  throw new AccessError(403,'COMPANY_ACCESS_DENIED');
 }
 // This ID is the real Auth identity used by UI caches. A central staff number
 // must never be interpreted as a staff record belonging to another company.
 return {id:userId,name:grant.name,username:grant.username,role:'Admin' as const,
  identityScope:'management' as const,masterStaffId:String(grant.staffId),organizationId:grant.organizationId};
}
export async function requireCompanyAccess(company:IsolatedCompanyId,request?:Request,scope:'company-or-master'|'company-only'='company-or-master'){
 if(!isIsolatedCompanyId(company))throw new AccessError(404,'COMPANY_NOT_FOUND');
 if(request){if(process.env.NODE_ENV==='production'&&!['GET','HEAD','OPTIONS'].includes(request.method)&&!process.env.APP_ORIGIN)throw new AccessError(503,'APP_ORIGIN_NOT_CONFIGURED');const requestOrigin=new URL(request.url).origin;const companyDomain=company==='thawabet'&&['https://thawabetra.com','https://www.thawabetra.com'].includes(requestOrigin);if(!workspaceSameOrigin(request,process.env.APP_ORIGIN)&&!(companyDomain&&workspaceHostMatches(request)&&companySameOrigin(request,company,process.env.APP_ORIGIN)))throw new AccessError(403,'INVALID_ORIGIN');}
 const supabase=await createServerSupabase();const {data:{user},error}=await supabase.auth.getUser();if(error||!user){const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}if(!await configuredIdentityAllowed(user))throw new AccessError(403,'PREVIEW_OWNER_REQUIRED');
 try{if(await employeeOnboardingStatus(supabase)==='pending')throw new AccessError(403,'ACCOUNT_SETUP_REQUIRED');}catch(error){if(error instanceof OnboardingReadError)throw new AccessError(error.status,error.message);throw error;}
 const {data,error:membershipError}=await supabase.rpc(companyServices[company].accessRpc);
 // A missing company membership is not a fake company identity. Only this
 // separate, caller-session-bound grant can authorize a delegated Master.
 if(membershipError?.code==='42501'||!membershipError&&data===null){
  if(scope==='company-only')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  const {data:grant,error:grantError}=await supabase.rpc('app_master_company_access',{p_company:company});
  if(grantError)throw new AccessError(grantError.code==='42501'?403:503,'COMPANY_ACCESS_DENIED');
  return {supabase,user,company,profile:masterCompanyProfile(grant,company,user.id),companyRole:'owner' as const};
 }
 if(membershipError||data?.company!==company||!Object.hasOwn(companyRoles,data.role))throw new AccessError(membershipError?.code==='42501'?403:503,'COMPANY_ACCESS_DENIED');
 const id=typeof data.id==='string'?data.id:Number.isSafeInteger(data.id)?String(data.id):'';
 const ownerIdentity=data.role==='owner' && id===company+'-owner';
 if((!ownerIdentity&&!/^[1-9]\d{0,18}$/.test(id))||typeof data.name!=='string'||!data.name.trim()||
    typeof data.username!=='string'||!data.username.trim())throw new AccessError(403,'COMPANY_ACCESS_DENIED');
 return {supabase,user,company,profile:{id,name:data.name,username:data.username,role:companyRoles[data.role],identityScope:'company' as const},companyRole:data.role as 'owner'|'admin'|'hr'|'staff'|'operations'};
}

export const requireThawabetAccess=(request?:Request)=>requireCompanyAccess('thawabet',request);
