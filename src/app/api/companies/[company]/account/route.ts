import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyBusinessData} from '@/lib/companies/business-data';
import {companyProjectRefs} from '@/lib/companies/business-project';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {readJson,privateHeaders} from '@/lib/security/http';

export const dynamic='force-dynamic';
type Context={params:Promise<{company:string}>};
type PhoneChange={phone:string;previous:string};

async function actorFor(request:Request,context:Context){
 requireCompanyWorkspaces();
 const {company}=await context.params;
 if(!isIsolatedCompanyId(company))throw new AccessError(404,'COMPANY_NOT_FOUND');
 const actor=await requireCompanyAccess(company,request);
 if(actor.profile.identityScope!=='company')throw new AccessError(403,'COMPANY_ACCOUNT_REQUIRED');
 return actor;
}

async function ownPhone(actor:Awaited<ReturnType<typeof actorFor>>,request:Request,change?:PhoneChange){
 const {company}=actor;
 const {origin,client}=await companyBusinessData(actor,request);
 if (process.env.PROBASHLINK_DATABASE_MODE === 'central') {
  const {data,error}=await client.rpc('probashlink_staff_account',{p_company:company,p_update:Boolean(change),
    p_phone:change?.phone??null,p_previous:change?.previous??null});
  if (error?.message==='COMPANY_ACCOUNT_WRITES_MOVED') throw new AccessError(409,'COMPANY_ACCOUNT_WRITES_MOVED');
  if (error) throw new AccessError(error.code==='PT409'?409:error.code==='42501'?403:503,
    error.code==='PT409'?'ACCOUNT_CHANGED':error.code==='42501'?'COMPANY_ACCESS_DENIED':'ACCOUNT_UNAVAILABLE');
  const contact=verifiedPhone(actor,data,change);
  if (!change && (process.env.PROBASHLINK_CENTRAL_WRITES_ENABLED !== 'true' || process.env.VERCEL_ENV === 'preview')) {
    return {...contact, can_edit_phone:false};
  }
  return contact;
 }
 const keyFor=(id:string)=>process.env[id.toUpperCase()+'_DATA_SERVICE_ROLE_KEY'];
 const service=keyFor(company);
 if(!service?.startsWith('sb_secret_')||service===process.env.SUPABASE_SERVICE_ROLE_KEY||
    Object.keys(companyProjectRefs).some(id=>id!==company&&keyFor(id)===service)){
  throw new AccessError(503,'ACCOUNT_DESTINATION_NOT_CONFIGURED');
 }
 const response=await fetch(origin+'/rest/v1/rpc/company_bound_account_phone',{
  method:'POST',headers:{apikey:service,'Content-Type':'application/json'},
  cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
  body:JSON.stringify({p_company:company,p_project:companyProjectRefs[company],p_subject:actor.user.id,
   p_central_staff:actor.profile.id,p_role:actor.companyRole,p_update:Boolean(change),
   p_phone:change?.phone??null,p_previous:change?.previous??null})
 });
 if(!response.ok){
  if(response.status===409)throw new AccessError(409,'ACCOUNT_CHANGED');
  if(response.status===403)throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  throw new AccessError(503,'ACCOUNT_UNAVAILABLE');
 }
 return verifiedPhone(actor,await response.json(),change);
}

function verifiedPhone(actor:Awaited<ReturnType<typeof actorFor>>,value:unknown,change?:PhoneChange){
 const result=value as {company?:unknown;phone?:unknown;can_edit_phone?:unknown}|null;
 if(result?.company!==actor.company||typeof result.phone!=='string'||typeof result.can_edit_phone!=='boolean'||
    (actor.companyRole==='owner'&&result.can_edit_phone)||(change&&(!result.can_edit_phone||result.phone!==change.phone))){
  throw new AccessError(503,'ACCOUNT_RESPONSE_INVALID');
 }
 return {phone:result.phone as string,can_edit_phone:result.can_edit_phone as boolean};
}

export async function GET(request:Request,context:Context){try{
 const actor=await actorFor(request,context);
 const contact=await ownPhone(actor,request);
 const user=actor.user;
 return Response.json({company:actor.company,name:actor.profile.name,username:actor.profile.username,role:actor.companyRole,
  email:user.email??'',identity_verified:Boolean(user.email_confirmed_at||user.phone_confirmed_at),
  setup_complete:true,last_sign_in_at:user.last_sign_in_at??null,...contact,
  readOnly:previewRuntime(process.env)||(await authConfiguration()).preview},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}

export async function PATCH(request:Request,context:Context){try{
 const actor=await actorFor(request,context);
 if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 if(actor.companyRole==='owner')throw new AccessError(403,'OWNER_PROTECTED');
 const body=await readJson(request,1024);
 if(Object.keys(body).some(key=>key!=='phone'&&key!=='previousPhone')||typeof body.phone!=='string'||
    body.phone.trim().length>30||/[\u0000-\u001f\u007f]/.test(body.phone))throw new AccessError(400,'INVALID_PHONE');
 if(typeof body.previousPhone!=='string')throw new AccessError(428,'ACCOUNT_REVISION_REQUIRED');
 const {phone}=await ownPhone(actor,request,{phone:body.phone.trim(),previous:body.previousPhone});
 return Response.json({success:true,phone},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
