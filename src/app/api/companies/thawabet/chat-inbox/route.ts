import {companyBusinessData} from '@/lib/companies/business-data';
import {requireThawabetAccess} from '@/lib/companies/access';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {verifiedThawabetInbox} from '@/lib/companies/thawabet-inbox';
import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  if(requestCompany(request)!=='thawabet')throw new AccessError(404,'COMPANY_NOT_FOUND');
  requireCompanyWorkspaces();const actor=await requireThawabetAccess(request);
  const {client}=await companyBusinessData(actor,request);
  const {data,error}=await client.rpc('app_thawabet_chat_inbox');
  if(error)throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  return Response.json({company:'thawabet',...verifiedThawabetInbox(data)},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
