import {GET as readCompanyInbox} from '@/app/api/companies/thawabet/read-model/route';
import {requestCompany} from '@/lib/companies/request-company';
import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {companyAttentionTotal} from '@/lib/companies/navigation-counts';

export const dynamic='force-dynamic';
export const maxDuration=60;

export async function GET(request:Request){
 try{
  if(requestCompany(request)!=='mahmuda')throw new AccessError(404,'COMPANY_NOT_FOUND');
  // The shared verified inbox contract requires a 100-row page. A smaller
  // requested page is rejected even when the underlying read succeeds.
  // Counts themselves cover the whole permitted inbox, not these page rows.
  const url=new URL('/api/companies/mahmuda/read-model',request.url);
  url.search=new URLSearchParams({view:'chat-inbox',limit:'100'}).toString();
  const response=await readCompanyInbox(new Request(url,{headers:request.headers,signal:request.signal}));
  if(!response.ok)return response;
  const data:unknown=await response.json();
  const total=companyAttentionTotal(data,'mahmuda');
  return Response.json({company:'mahmuda',total},{headers:privateHeaders});
 }catch(error){return accessFailure(error instanceof AccessError?error:new AccessError(503,'COUNT_UNAVAILABLE'));}
}
