import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
 requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
 if(request.method==='POST'&&process.env.COMPANY_GROUP_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
 const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const raw=request.method==='POST'?await request.text():undefined;if(raw&&raw.length>1000)throw new AccessError(400,'INVALID_INPUT');
 const query=new URLSearchParams({view:'group-reactions',ids:new URL(request.url).searchParams.get('ids')||''});
 const response=await fetch(`${companyFunctionUrl(actor.company,'workspace')}?${query}`,{method:request.method,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:raw,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
 return Response.json(await response.json(),{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle;export const POST=handle;
