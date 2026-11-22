import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
// Private 1:1 staff messages. Same gate as the staff group writes; the company gateway binds the caller.
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
  if(process.env.COMPANY_GROUP_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
  const contentType=request.headers.get('content-type')??'';
  const multipart=contentType.split(';')[0]==='multipart/form-data';
  if(!multipart&&contentType.split(';')[0]!=='application/json')throw new AccessError(400,'INVALID_INPUT');
  if(Number(request.headers.get('content-length'))>4_400_000)throw new AccessError(413,'FILE_TOO_LARGE');
  // Files (image/PDF/voice) travel as the original multipart body; the gateway validates and stores them.
  const raw=multipart?new Uint8Array(await request.arrayBuffer()):await request.text();
  if(typeof raw==='string'?raw.length>18000:raw.byteLength>4_400_000)throw new AccessError(400,'INVALID_INPUT');
  const business=await companyBusinessData(actor,request);
  const response=await fetch(`${business.edgeUrl('workspace')}?view=direct`,{method:'POST',headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`,'Content-Type':contentType},body:raw,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(60000)});
  const data=await response.json();
  return Response.json(data,{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
