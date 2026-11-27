import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {employeeDraft,connectionDetails,employeeRoleChange,isEmployeeRole,staffRecordId,type EmployeeRow} from '@/lib/master-staff/model';
import {scopedStaffDirectory,scopedStaffHistory,staffObject} from '@/lib/master-staff/contracts';
import {isUuid} from '@/lib/security/policy';

type Actor=Awaited<ReturnType<typeof requireMasterOwner>>;
const conflicts=new Set(['ACCOUNT_ALREADY_CONNECTED','STAFF_SETUP_EXISTS','EMAIL_ALREADY_REGISTERED','USERNAME_ALREADY_REGISTERED',
 'REQUEST_CONFLICT','INVALID_EMPLOYEE','OWNER_PROTECTED','ACCOUNT_NOT_MANAGED','INVALID_ACTION','EMAIL_COOLDOWN','SETUP_STILL_PROCESSING',
 'IDENTITY_CONFLICT','ADS_ACCESS_UNAVAILABLE','STAFF_STATE_CHANGED','STAFF_DELETED','STAFF_TRANSFERRED','STAFF_SETUP_NOT_ENABLED']);

function rpcError(error:{code?:string;message:string}) {
 if(conflicts.has(error.message))return new AccessError(409,error.message);
 if(error.code==='42501')return new AccessError(403,'STAFF_ACCESS_DENIED');
 return new AccessError(503,'STAFF_SERVICE_UNAVAILABLE');
}

const staffReadOnly=(authPreview:boolean)=>authPreview||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview';
const reply=(value:unknown)=>Response.json(value,{headers:privateHeaders});

export async function GET(request:Request) {
 try {
  const actor=await requireMasterOwner(request);
  const query=new URL(request.url).searchParams;
  const company=query.get('company')??'alislah', pageText=query.get('page')??'1';
  const search=query.get('search')??'',role=query.get('role')??'',deleted=query.get('deleted')??'0';
  if(!isCompanyId(company)||!(/^[1-9]\d{0,5}$/).test(pageText)||Number(pageText)>100000||
     search.length>80||(role&&!isEmployeeRole(role))||!['0','1'].includes(deleted)||
     [...query.keys()].some(key=>!['company','page','search','role','history','deleted'].includes(key)||query.getAll(key).length!==1))
    throw new AccessError(400,'INVALID_FILTER');
  if(query.has('history')) {
   const staff=staffRecordId(query.get('history'));
   if(!staff)throw new AccessError(400,'INVALID_FILTER');
   const {data,error}=await actor.supabase.rpc('app_master_staff_history',{p_company:company,p_staff:staff});
   if(error)throw rpcError(error);
   return reply({company,staff,history:scopedStaffHistory(data,company,staff)});
  }
  const page=Number(pageText);
  const {data,error}=await actor.supabase.rpc(deleted==='1'?'app_master_staff_deleted_directory':'app_master_staff_directory',
   {p_company:company,p_search:search,p_role:role,p_page:page});
  if(error)throw rpcError(error);
  return reply({...scopedStaffDirectory(data,company,page),readOnly:staffReadOnly((await authConfiguration()).preview)});
 } catch(error) { return accessFailure(error); }
}

export async function POST(request:Request) {
 try {
  const actor=await requireMasterOwner(request);
  const config=await authConfiguration();
  if(staffReadOnly(config.preview))throw new AccessError(403,'PREVIEW_READ_ONLY');
  const body=await readJson(request,4096);
  const {action,company,requestId}=body;
  const staff=staffRecordId(body.staffId);
  if(action==='delete'||action==='restore') {
   if(!isCompanyId(company)||!staff||body.confirmed!==true||typeof body.expectedUsername!=='string'||
      body.expectedUsername.length>80||!isEmployeeRole(body.expectedRole))throw new AccessError(400,'INVALID_EMPLOYEE');
   const {data,error}=await actor.supabase.rpc('app_master_staff_delete',{p_company:company,p_staff:staff,p_action:action,
    p_expected_username:body.expectedUsername,p_expected_role:body.expectedRole});
   if(error)throw rpcError(error);
   return reply(data);
  }
  if(action==='ads'&&isCompanyId(company)&&staff&&typeof body.enabled==='boolean'&&
     (typeof body.expected==='boolean'||body.expected===null)) {
   const {data,error}=await actor.supabase.rpc('app_master_staff_ads',{p_company:company,p_staff:staff,
    p_enabled:body.enabled,p_expected:body.expected});
   if(error)throw rpcError(error);
   return reply(data);
  }
  if(action==='register'||action==='connect') {
   const employee=staffObject(body.employee);
   if(!isUuid(requestId)||!employee)throw new AccessError(400,'INVALID_EMPLOYEE');
   assertInvitationOrigin(config.url);
   if(action==='register') {
    let draft;
    try {draft=employeeDraft(employee);}catch {throw new AccessError(400,'INVALID_EMPLOYEE');}
    const {data,error}=await actor.supabase.rpc('app_master_staff_reserve',{p_request:requestId,p_data:draft});
    if(error)throw rpcError(error);
    return invite(actor,requestId,data?.state);
   }
   const expected=staffObject(body.expected);
   if(!isCompanyId(company)||!staff||!expected||Object.keys(expected).some(key=>!['name','username','phone','department','role'].includes(key)))
     throw new AccessError(400,'INVALID_EMPLOYEE');
   let draft;
   try {draft=connectionDetails(employee);}catch {throw new AccessError(400,'INVALID_EMPLOYEE');}
   const {data,error}=await actor.supabase.rpc('app_master_staff_connect_reserve',{
    p_request:requestId,p_company:company,p_staff:staff,p_data:draft,p_expected:expected});
   if(error)throw rpcError(error);
   return invite(actor,requestId,data?.state);
  }
  if(action==='reconcile'||action==='invite'||action==='resend') {
   if(!isUuid(requestId)||!isCompanyId(company)||(body.staffId!==null&&!staff))
     throw new AccessError(400,'INVALID_EMPLOYEE');
   if(action!=='reconcile')assertInvitationOrigin(config.url);
   const row=await currentStaffRow(actor,company,body.expectedUsername,candidate=>candidate.id===staff&&candidate.request_id===requestId);
   if(!row)throw new AccessError(409,'INVITATION_SCOPE_CHANGED');
   if(action==='reconcile') {
    const {data,error}=await actor.supabase.rpc('app_master_staff_reconcile',{p_request:requestId});
    if(error)throw rpcError(error);
    return reply(data);
   }
   return invite(actor,requestId,action==='resend'?'resend':'reserved');
  }
  if(action==='role'&&isCompanyId(company)&&staff) {
   let change;
   try {change=employeeRoleChange(body.role,body.expectedRole);}catch {throw new AccessError(400,'INVALID_EMPLOYEE');}
   const {data,error}=await actor.supabase.rpc('app_master_staff_role',{p_company:company,p_staff:staff,
    p_role:change.role,p_expected_role:change.expectedRole});
   if(error)throw rpcError(error);
   return reply(data);
  }
  if((action==='disable'||action==='enable')&&isCompanyId(company)&&staff) {
   const expectedActive=action==='disable';
   if(body.confirmed!==true||body.expectedActive!==expectedActive)throw new AccessError(400,'INVALID_EMPLOYEE');
   const row=await currentStaffRow(actor,company,body.expectedUsername,candidate=>candidate.id===staff);
   if(!row||row.active!==expectedActive)throw new AccessError(409,'STAFF_STATE_CHANGED');
   const {data,error}=await actor.supabase.rpc('app_master_staff_manage',{
    p_company:company,p_staff:staff,p_action:action,p_role:null});
   if(error)throw rpcError(error);
   return reply(data);
  }
  throw new AccessError(400,'INVALID_ACTION');
 } catch(error) {return accessFailure(error);}
}

async function currentStaffRow(actor:Actor,company:CompanyId,username:unknown,match:(row:EmployeeRow)=>boolean) {
 if(typeof username!=='string'||!username.trim()||username.length>80||/[\u0000-\u001f\u007f]/.test(username))
   throw new AccessError(400,'INVALID_EMPLOYEE');
 let lastPage=1;
 for(let page=1;page<=lastPage;page++) {
  const {data,error}=await actor.supabase.rpc('app_master_staff_directory',{
   p_company:company,p_search:username,p_role:'',p_page:page});
  if(error)throw rpcError(error);
  const directory=scopedStaffDirectory(data,company,page);
  const row=directory.rows.find(candidate=>candidate.username===username&&match(candidate));
  if(row)return row.protected||['Deleted','Transferred'].includes(row.status)?null:row;
  lastPage=Math.ceil(directory.total/directory.pageSize);
 }
 return null;
}

function assertInvitationOrigin(origin:string) {
 if(origin!==ownerPilotOrigin)throw new AccessError(503,'STAFF_SERVICE_UNAVAILABLE');
}

async function invite(actor:Actor,requestId:string,state:unknown) {
 if(state==='invited')return reply({state});
 if(state!=='reserved'&&state!=='resend')throw new AccessError(409,'INVITATION_NEEDS_REVIEW');
 const {data:{session},error}=await actor.supabase.auth.getSession();
 if(error||!session?.access_token||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const response=await fetch(ownerPilotOrigin+'/functions/v1/master-staff',{method:'POST',
  headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',
   Origin:new URL(process.env.APP_ORIGIN||'https://alislahint.com').origin},
  body:JSON.stringify({requestId,action:state==='resend'?'resend':'invite'}),
  redirect:'error',signal:AbortSignal.timeout(25000),cache:'no-store'});
 const result=staffObject(await response.json().catch(()=>null));
 if(!response.ok) {
  const code=typeof result?.error==='string'&&conflicts.has(result.error)?result.error:'STAFF_SERVICE_UNAVAILABLE';
  return Response.json({error:code},{status:response.status,headers:privateHeaders});
 }
 if(state==='resend')return reply({requested:true});
 if(result?.state!=='invited')throw new AccessError(409,'INVITATION_NEEDS_REVIEW');
 return reply({state:'invited'});
}
