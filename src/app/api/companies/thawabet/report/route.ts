import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';
import {readThawabetReport} from '@/lib/companies/report-gateway';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  // Authenticate before touching another project's service credential.
  // Thawabet independently verifies the same user in its private membership table.
  const actor=await requireCompanyAccess(requestCompany(request),request);if(actor.profile.role==='Operations')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  requireCompanyWorkspaces();
  const {data:{session},error:sessionError}=await actor.supabase.auth.getSession();
  if(sessionError||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const result=await readThawabetReport(session.access_token,fetch,actor.company);
  return Response.json(result,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){
  if(error instanceof AccessError)return accessFailure(error);
  const code=error instanceof Error?error.message:'';
  return accessFailure(new AccessError(code==='SIGN_IN_REQUIRED'?401:code==='COMPANY_ACCESS_DENIED'?403:503,code==='SIGN_IN_REQUIRED'?'SIGN_IN_REQUIRED':code==='COMPANY_ACCESS_DENIED'?'COMPANY_ACCESS_DENIED':'COMPANY_DATA_UNAVAILABLE'));
 }
}
