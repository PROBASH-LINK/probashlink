import {companyBusinessData} from '@/lib/companies/business-data';
import {AccessError,accessFailure} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {privateHeaders,readBody} from '@/lib/security/http';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';

export const dynamic='force-dynamic';
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export async function GET(request:Request){
 try{
  const q=new URL(request.url).searchParams,company=q.get('company'),id=q.get('id'),field=q.get('field');
  if([...q.keys()].some(k=>!['company','id','field'].includes(k)||q.getAll(k).length!==1)||!isIsolatedCompanyId(company)||company==='thawabet'||!id||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||!['passport_scan','person_photo'].includes(field??''))throw new AccessError(400,'INVALID_DOCUMENT');
  const actor=await requireCompanyAccess(company,request);
  if(actor.profile.role!=='Operations')throw new AccessError(403,'OPERATIONS_ACCESS_DENIED');
  requireCompanyWorkspaces();
  const business=await companyBusinessData(actor,request);
  const query=new URLSearchParams({view:'operations-document',id,field:field!});
  const response=await fetch(`${business.edgeUrl('workspace')}?${query}`,{headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw new AccessError(response.status===401?401:response.status===403?403:503,'DOCUMENT_UNAVAILABLE');
  const value:unknown=await response.json();
  if(!value||typeof value!=='object'||!('url'in value)||typeof value.url!=='string')throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  const url=new URL(value.url),path=new RegExp(`^/storage/v1/object/sign/${company}-operations/${uuid}/${uuid}$`);
  if(url.origin!==business.origin||url.username||url.password||url.hash||!path.test(url.pathname)||[...url.searchParams.keys()].some(k=>k!=='token')||url.searchParams.getAll('token').length!==1||!url.searchParams.get('token'))throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  const file=await fetch(url,{cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)});
  const mime=file.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  const limit=5*1024*1024;
  if(!file.ok||!file.body||!mime||!['image/png','image/jpeg','image/webp','application/pdf'].includes(mime)||
     Number(file.headers.get('content-length'))>limit)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  const bytes=await readBody(file,limit);
  if(!bytes.length)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  return new Response(bytes,{headers:{...privateHeaders,'Content-Type':mime,'Content-Length':String(bytes.length),
    'Content-Security-Policy':"sandbox; default-src 'none'",'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'}});
 }catch(error){return accessFailure(error);}
}
