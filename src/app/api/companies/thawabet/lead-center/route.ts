import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(request.method==='POST'&&process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const business=await companyBusinessData(actor,request);
  const query=new URLSearchParams();
  if(request.method==='GET'){const incoming=new URL(request.url).searchParams;const allowed=new Set(['section','period','page','search','country','from','to','staff','source']);if([...incoming.keys()].some(key=>!allowed.has(key)))throw new AccessError(400,'INVALID_FILTER');incoming.forEach((value,key)=>query.set(key,value));}
  query.set('view','lead-center');
  const body=request.method==='POST'?await request.text():undefined;if(body&&body.length>10000)throw new AccessError(400,'INVALID_INPUT');
  const response=await fetch(`${business.edgeUrl('workspace')}?${query}`,{method:request.method,headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`,'Content-Type':'application/json'},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  return new Response(response.body,{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle;export const POST=handle;
