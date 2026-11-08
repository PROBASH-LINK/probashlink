import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {readJson,privateHeaders} from '@/lib/security/http';
export const dynamic='force-dynamic';
type Context={params:Promise<{company:string}>};
async function actorFor(request:Request,context:Context){requireCompanyWorkspaces();const {company}=await context.params;if(!isIsolatedCompanyId(company))throw new AccessError(404,'COMPANY_NOT_FOUND');return requireCompanyAccess(company,request);}
export async function GET(request:Request,context:Context){try{
 const actor=await actorFor(request,context);
 const {data,error}=await actor.supabase.rpc('app_company_my_account',{p_company:actor.company});
 if(error||data?.company!==actor.company)throw new AccessError(error?.code==='42501'?403:503,'ACCOUNT_UNAVAILABLE');
 return Response.json({...data,readOnly:previewRuntime(process.env)||(await authConfiguration()).preview},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function PATCH(request:Request,context:Context){try{
 const actor=await actorFor(request,context);
 if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 const body=await readJson(request,1024);
 if(Object.keys(body).some(key=>key!=='phone')||typeof body.phone!=='string'||body.phone.trim().length>30||/[\u0000-\u001f\u007f]/.test(body.phone))throw new AccessError(400,'INVALID_PHONE');
 const {data,error}=await actor.supabase.rpc('app_company_my_account',{p_company:actor.company,p_phone:body.phone.trim(),p_update:true});
 if(error||data?.company!==actor.company)throw new AccessError(error?.code==='42501'?403:503,'ACCOUNT_UPDATE_FAILED');
 return Response.json({success:true,phone:data.phone},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
