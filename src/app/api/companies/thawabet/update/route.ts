import {requestCompany} from '@/lib/companies/request-company';
import {companyFunctionUrl} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(process.env.COMPANY_WORKSPACE_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');
  const raw=await request.text();if(raw.length>4096)throw new AccessError(400,'INVALID_INPUT');
  const {data:{session}}=await actor.supabase.auth.getSession();if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  if(actor.profile.role==='Operations'){let payload;try{payload=JSON.parse(raw);}catch{throw new AccessError(400,'INVALID_INPUT');}if(payload?.action!=='lead.update')throw new AccessError(403,'COMPANY_ACCESS_DENIED');}
  const response=await fetch(companyFunctionUrl(actor.company,'workspace')+(actor.profile.role==='Operations'?'?view=lead-update':''),{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:raw,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
  const data=await response.json();
  return Response.json(data,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
