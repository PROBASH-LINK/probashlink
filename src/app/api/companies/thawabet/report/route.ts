import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyBusinessData} from '@/lib/companies/business-data';
import {accessFailure,AccessError} from '@/lib/security/access';
import {readFixedCompanyReport} from '@/lib/companies/report-gateway';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const actor=await requireCompanyAccess(requestCompany(request),request);if(actor.profile.role==='Operations')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
  requireCompanyWorkspaces();
  const business=await companyBusinessData(actor,request);
  const result=await readFixedCompanyReport(actor.company,business.edgeUrl('workspace'),business.publicKey,business.accessToken,request.signal);
  return Response.json(result,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){
  if(error instanceof AccessError)return accessFailure(error);
  const code=error instanceof Error?error.message:'';
  return accessFailure(new AccessError(code==='SIGN_IN_REQUIRED'?401:code==='COMPANY_ACCESS_DENIED'?403:503,code==='SIGN_IN_REQUIRED'?'SIGN_IN_REQUIRED':code==='COMPANY_ACCESS_DENIED'?'COMPANY_ACCESS_DENIED':'COMPANY_DATA_UNAVAILABLE'));
 }
}
