import {AccessError,accessFailure} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyFunctionUrl,isIsolatedCompanyId} from '@/lib/companies/catalog';
import {privateHeaders} from '@/lib/security/http';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';

export const dynamic='force-dynamic';
const storageOrigin='https://qxuxaymcsrjpzjserwzd.supabase.co';
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export async function GET(request:Request){
 try{
  const q=new URL(request.url).searchParams,company=q.get('company'),id=q.get('id'),field=q.get('field');
  if([...q.keys()].some(k=>!['company','id','field'].includes(k)||q.getAll(k).length!==1)||!isIsolatedCompanyId(company)||company==='thawabet'||!id||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||!['passport_scan','person_photo'].includes(field??''))throw new AccessError(400,'INVALID_DOCUMENT');
  const actor=await requireCompanyAccess(company,request);
  if(actor.profile.role!=='Operations')throw new AccessError(403,'OPERATIONS_ACCESS_DENIED');
  requireCompanyWorkspaces();
  const {data:{session},error}=await actor.supabase.auth.getSession();
  if(error||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const query=new URLSearchParams({view:'operations-document',id,field:field!});
  const response=await fetch(`${companyFunctionUrl(company,'workspace')}?${query}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new AccessError(response.status===401?401:response.status===403?403:503,'DOCUMENT_UNAVAILABLE');
  const value:unknown=await response.json();
  if(!value||typeof value!=='object'||!('url'in value)||typeof value.url!=='string')throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  const url=new URL(value.url),path=new RegExp(`^/storage/v1/object/sign/${company}-operations/${uuid}/${uuid}$`);
  if(url.origin!==storageOrigin||url.username||url.password||url.hash||!path.test(url.pathname)||[...url.searchParams.keys()].some(k=>k!=='token')||url.searchParams.getAll('token').length!==1||!url.searchParams.get('token'))throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  return new Response(null,{status:302,headers:{...privateHeaders,Location:url.href,'Referrer-Policy':'no-referrer'}});
 }catch(error){return accessFailure(error);}
}
