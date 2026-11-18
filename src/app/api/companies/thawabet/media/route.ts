import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {accessFailure,AccessError} from '@/lib/security/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
export async function GET(request:Request){
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  const business=await companyBusinessData(actor,request);
  const q=new URL(request.url).searchParams;
  if([...q.keys()].some(k=>!['conversation','message','at','attempt'].includes(k)))throw new AccessError(400,'INVALID_INPUT');
  const response=await fetch(`${business.edgeUrl('whatsapp')}/media?${q}`,{headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`,...(request.headers.get('range')?{Range:request.headers.get('range')!}:{})},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)});
  const headers=new Headers({'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"});
  for(const key of ['content-type','content-disposition','content-range','accept-ranges','content-length']){const value=response.headers.get(key);if(value)headers.set(key,value);}
  return new Response(response.body,{status:response.status,headers});
 }catch(error){return accessFailure(error);}
}
