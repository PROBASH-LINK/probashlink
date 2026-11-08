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
export async function requireCompanyAccess(company:IsolatedCompanyId,request?:Request){
 if(!isIsolatedCompanyId(company))throw new AccessError(404,'COMPANY_NOT_FOUND');
 if(request){if(process.env.NODE_ENV==='production'&&!['GET','HEAD','OPTIONS'].includes(request.method)&&!process.env.APP_ORIGIN)throw new AccessError(503,'APP_ORIGIN_NOT_CONFIGURED');const requestOrigin=new URL(request.url).origin;const companyDomain=company==='thawabet'&&['https://thawabetra.com','https://www.thawabetra.com'].includes(requestOrigin);if(!workspaceSameOrigin(request,process.env.APP_ORIGIN)&&!(companyDomain&&workspaceHostMatches(request)&&companySameOrigin(request,company,process.env.APP_ORIGIN)))throw new AccessError(403,'INVALID_ORIGIN');}
 const supabase=await createServerSupabase();const {data:{user},error}=await supabase.auth.getUser();if(error||!user){const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}if(!await configuredIdentityAllowed(user))throw new AccessError(403,'PREVIEW_OWNER_REQUIRED');
 try{if(await employeeOnboardingStatus(supabase)==='pending')throw new AccessError(403,'ACCOUNT_SETUP_REQUIRED');}catch(error){if(error instanceof OnboardingReadError)throw new AccessError(error.status,error.message);throw error;}
 const {data,error:membershipError}=await supabase.rpc(companyServices[company].accessRpc);
 if(membershipError||data?.company!==company||!Object.hasOwn(companyRoles,data.role))throw new AccessError(membershipError?.code==='42501'?403:503,'COMPANY_ACCESS_DENIED');
 return {supabase,user,company,profile:{id:String(data.id),name:String(data.name||''),username:String(data.username||''),role:companyRoles[data.role]},companyRole:data.role as 'owner'|'admin'|'hr'|'staff'|'operations'};
}

export const requireThawabetAccess=(request?:Request)=>requireCompanyAccess('thawabet',request);
