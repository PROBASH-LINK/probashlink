import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isCompanyId} from '@/lib/companies/catalog';
import {employeeDraft,employeeRoles,connectionDetails,employeeRoleChange} from '@/lib/master-staff/model';
import {isUuid} from '@/lib/security/policy';
const errors=new Set(['ACCOUNT_ALREADY_CONNECTED','STAFF_SETUP_EXISTS','EMAIL_ALREADY_REGISTERED','USERNAME_ALREADY_REGISTERED','REQUEST_CONFLICT','INVALID_EMPLOYEE','OWNER_PROTECTED','ACCOUNT_NOT_MANAGED','INVALID_ACTION','EMAIL_COOLDOWN','SETUP_STILL_PROCESSING','IDENTITY_CONFLICT','ADS_ACCESS_UNAVAILABLE','STAFF_STATE_CHANGED','STAFF_DELETED','STAFF_TRANSFERRED']);
function rpcError(error:{message:string}){return new AccessError(errors.has(error.message)?409:503,errors.has(error.message)?error.message:'STAFF_SERVICE_UNAVAILABLE');}
export async function GET(request:Request){
 try{
  const actor=await requireMasterOwner(request),q=new URL(request.url).searchParams,company=q.get('company')||'alislah',page=Number(q.get('page')||1),search=q.get('search')||'',role=q.get('role')||'';
  if(!isCompanyId(company)||!Number.isSafeInteger(page)||page<1||page>100000||search.length>80||(role&&!employeeRoles.includes(role as typeof employeeRoles[number])))throw new AccessError(400,'INVALID_FILTER');
  if(q.get('history')){if(!/^\d{1,18}$/.test(q.get('history')!))throw new AccessError(400,'INVALID_FILTER');const {data,error}=await actor.supabase.rpc('app_master_staff_history',{p_company:company,p_staff:q.get('history')});if(error)throw rpcError(error);return Response.json({history:data},{headers:privateHeaders});}
  const {data,error}=await actor.supabase.rpc(q.get('deleted')==='1'?'app_master_staff_deleted_directory':'app_master_staff_directory',{p_company:company,p_search:search,p_role:role,p_page:page});
  if(error)throw rpcError(error);
  return Response.json({...data,readOnly:previewRuntime(process.env)||(await authConfiguration()).preview},{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
export async function POST(request:Request){
 try{
  const actor=await requireMasterOwner(request);
  if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
  const body=await readJson(request,4096);
  if(['delete','restore'].includes(String(body.action))){
   if(!isCompanyId(body.company)||!/^\d{1,18}$/.test(String(body.staffId))||body.confirmed!==true||typeof body.expectedUsername!=='string'||body.expectedUsername.length>80||!employeeRoles.includes(body.expectedRole as typeof employeeRoles[number]))throw new AccessError(400,'INVALID_EMPLOYEE');
   const {data,error}=await actor.supabase.rpc('app_master_staff_delete',{p_company:body.company,p_staff:body.staffId,p_action:body.action,p_expected_username:body.expectedUsername,p_expected_role:body.expectedRole});if(error)throw rpcError(error);return Response.json(data,{headers:privateHeaders});
  }
  if(body.action==='ads'&&isCompanyId(body.company)&&/^\d{1,18}$/.test(String(body.staffId))&&typeof body.enabled==='boolean'&&(typeof body.expected==='boolean'||body.expected===null)){
   const {data,error}=await actor.supabase.rpc('app_master_staff_ads',{p_company:body.company,p_staff:body.staffId,p_enabled:body.enabled,p_expected:body.expected});if(error)throw rpcError(error);return Response.json(data,{headers:privateHeaders});
  }
  if(body.action==='connect'){
   if(!isUuid(body.requestId)||!isCompanyId(body.company)||!/^\d{1,18}$/.test(String(body.staffId))||!body.employee||typeof body.employee!=='object'||Array.isArray(body.employee)||!body.expected||typeof body.expected!=='object'||Array.isArray(body.expected))throw new AccessError(400,'INVALID_EMPLOYEE');
   let draft;try{draft=connectionDetails(body.employee as Record<string,unknown>);}catch{throw new AccessError(400,'INVALID_EMPLOYEE');}
   const {data,error}=await actor.supabase.rpc('app_master_staff_connect_reserve',{p_request:body.requestId,p_company:body.company,p_staff:body.staffId,p_data:draft,p_expected:body.expected});if(error)throw rpcError(error);
   return invite(actor,body.requestId,data.state);
  }
  if(body.action==='register'){
   if(!isUuid(body.requestId)||!body.employee||typeof body.employee!=='object'||Array.isArray(body.employee))throw new AccessError(400,'INVALID_EMPLOYEE');
   let draft;try{draft=employeeDraft(body.employee as Record<string,unknown>);}catch{throw new AccessError(400,'INVALID_EMPLOYEE');}
   const {data,error}=await actor.supabase.rpc('app_master_staff_reserve',{p_request:body.requestId,p_data:draft});if(error)throw rpcError(error);
   return invite(actor,body.requestId,data.state);
  }
  if(body.action==='reconcile'&&isUuid(body.requestId)){const {data,error}=await actor.supabase.rpc('app_master_staff_reconcile',{p_request:body.requestId});if(error)throw rpcError(error);return Response.json(data,{headers:privateHeaders});}
  if(body.action==='invite'&&isUuid(body.requestId))return invite(actor,body.requestId,'reserved');
  if(body.action==='resend'&&isUuid(body.requestId))return invite(actor,body.requestId,'resend');
  if(body.action==='role'&&isCompanyId(body.company)&&/^\d{1,18}$/.test(String(body.staffId))){
   let change;try{change=employeeRoleChange(body.role,body.expectedRole);}catch{throw new AccessError(400,'INVALID_EMPLOYEE');}
   const {data,error}=await actor.supabase.rpc('app_master_staff_role',{p_company:body.company,p_staff:body.staffId,p_role:change.role,p_expected_role:change.expectedRole});if(error)throw rpcError(error);return Response.json(data,{headers:privateHeaders});
  }
  if(['disable','enable'].includes(String(body.action))&&isCompanyId(body.company)&&/^\d{1,18}$/.test(String(body.staffId))){
   const {data,error}=await actor.supabase.rpc('app_master_staff_manage',{p_company:body.company,p_staff:body.staffId,p_action:body.action,p_role:null});if(error)throw rpcError(error);return Response.json(data,{headers:privateHeaders});
  }
  throw new AccessError(400,'INVALID_ACTION');
 }catch(e){return accessFailure(e);}
}
async function invite(actor:Awaited<ReturnType<typeof requireMasterOwner>>,requestId:string,state:string){
 if(state==='invited')return Response.json({state},{headers:privateHeaders});
 if(!['reserved','resend'].includes(state))throw new AccessError(409,'INVITATION_NEEDS_REVIEW');
 const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const response=await fetch('https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/master-staff',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json',Origin:new URL(process.env.APP_ORIGIN||'https://alislahint.com').origin},body:JSON.stringify({requestId,action:state==='resend'?'resend':'invite'}),redirect:'error',signal:AbortSignal.timeout(25000),cache:'no-store'});
 const result=await response.json();return Response.json(result,{status:response.status,headers:privateHeaders});
}
