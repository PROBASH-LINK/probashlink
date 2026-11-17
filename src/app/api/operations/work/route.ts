import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {readJson,privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {authConfiguration} from '@/lib/security/auth-config';

async function actorFor(company:CompanyId,request:Request){
 if(company==='alislah')return requirePermission('portal.management',request);
 const actor=await requireCompanyAccess(company,request);
 if(actor.profile.role!=='Operations')throw new AccessError(403,'OPERATIONS_ACCESS_DENIED');
 return actor;
}
function rpcFailure(error:{code?:string;message?:string}){
 if(error.code==='42501')return new AccessError(403,'OPERATIONS_ACCESS_DENIED');
 if(error.code==='PT409'||error.code==='40001')return new AccessError(409,'RECORD_CHANGED');
 if(error.code==='22023')return new AccessError(400,'INVALID_WORKFLOW_VALUE');
 return new AccessError(503,'OPERATIONS_WORK_UNAVAILABLE');
}
export async function GET(request:Request){
 try{
  const q=new URL(request.url).searchParams,company=q.get('company'),after=q.get('after')||'0';
  if(!isCompanyId(company)||!/^\d{1,18}$/.test(after))throw new AccessError(400,'INVALID_FILTER');
  const actor=await actorFor(company,request);
  const {data,error}=await actor.supabase.rpc('app_operations_work',{p_company:company,p_after:after,p_limit:30});
  if(error)throw rpcFailure(error);
  return Response.json(data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
 try{
  const body=await readJson(request,2048);
  if(Object.keys(body).some(key=>!['company','id','field','value','expected'].includes(key))||!isCompanyId(body.company)||!/^\d{1,18}$/.test(String(body.id))||typeof body.field!=='string'||body.field.length>50||typeof body.value!=='string'||body.value.length>100||!(typeof body.expected==='string'||body.expected===null)||(typeof body.expected==='string'&&body.expected.length>300))throw new AccessError(400,'INVALID_WORKFLOW_VALUE');
  const actor=await actorFor(body.company,request);
  if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
  const {data,error}=await actor.supabase.rpc('app_operations_work_update',{p_company:body.company,p_id:body.id,p_field:body.field,p_value:body.value,p_expected:body.expected});
  if(error)throw rpcFailure(error);
  return Response.json(data,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
