import {primaryBusinessEnabled,primaryCategoryRows} from '@/lib/companies/primary-business';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';
import {readCompanyModule} from '@/lib/companies/resources-gateway';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {isCompanyModule} from '@/lib/companies/modules';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const actor=await requireCompanyAccess(requestCompany(request),request);if(actor.profile.role==='Operations')throw new AccessError(403,'COMPANY_ACCESS_DENIED');requireCompanyWorkspaces();
  const url=new URL(request.url),resource=url.searchParams.get('module'),pageText=url.searchParams.get('page')||'1',search=(url.searchParams.get('search')||'').trim();
  if(!isCompanyModule(resource)||!/^\d{1,6}$/.test(pageText)||Number(pageText)<1||search.length>80)throw new AccessError(400,'INVALID_FILTER');
  if(resource==='categories'&&actor.companyRole==='owner'&&actor.profile.identityScope==='company'&&primaryBusinessEnabled(actor.company)){
   return Response.json(await primaryCategoryRows(actor,request,Number(pageText),search),{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  }
  const business=await companyBusinessData(actor,request);
  return Response.json(await readCompanyModule(business.accessToken,resource,Number(pageText),search,business.edgeUrl('workspace'),business.publicKey,actor.company),{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){
  if(error instanceof AccessError)return accessFailure(error);
  const code=error instanceof Error?error.message:'';
  return accessFailure(new AccessError(code==='SIGN_IN_REQUIRED'?401:code==='COMPANY_ACCESS_DENIED'?403:code==='INVALID_FILTER'?400:503,['SIGN_IN_REQUIRED','COMPANY_ACCESS_DENIED','INVALID_FILTER'].includes(code)?code:'COMPANY_DATA_UNAVAILABLE'));
 }
}
