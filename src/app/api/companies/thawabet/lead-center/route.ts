import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(request.method==='POST'&&process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const query=new URLSearchParams();
  if(request.method==='GET'){const incoming=new URL(request.url).searchParams;const allowed=new Set(['section','period','page','search','country','from','to','staff','source']);if([...incoming.keys()].some(key=>!allowed.has(key)))throw new AccessError(400,'INVALID_FILTER');incoming.forEach((value,key)=>query.set(key,value));}
  query.set('view','lead-center');
  const body=request.method==='POST'?await request.text():undefined;if(body&&body.length>10000)throw new AccessError(400,'INVALID_INPUT');
  const response=await fetch(`${companyFunctionUrl(actor.company,'workspace')}?${query}`,{method:request.method,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  return new Response(response.body,{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle;export const POST=handle;
