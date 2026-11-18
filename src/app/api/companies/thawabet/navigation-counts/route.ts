import {companyBusinessData} from '@/lib/companies/business-data';
import {requireThawabetAccess} from '@/lib/companies/access';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  if(requestCompany(request)!=='thawabet')throw new AccessError(404,'COMPANY_NOT_FOUND');
  requireCompanyWorkspaces();const actor=await requireThawabetAccess(request);
  const {client}=await companyBusinessData(actor,request);
  const {data,error}=await client.rpc('app_thawabet_navigation_counts');
  if(error||data?.company!=='thawabet'||['unread','newLeads','overdue','groupUnread','total'].some(key=>!Number.isSafeInteger(data?.[key])||data[key]<0))throw new AccessError(503,'COUNT_UNAVAILABLE');
  return Response.json({company:'thawabet',total:data.total},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
