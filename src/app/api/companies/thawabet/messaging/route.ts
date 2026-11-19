import {companyBusinessData} from '@/lib/companies/business-data';
import {requestCompany} from '@/lib/companies/request-company';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure} from '@/lib/security/access';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
async function handle(request:Request){
 if(request.method==='POST'&&previewRuntime(process.env))return previewBlockedResponse();
 try{
 requireCompanyWorkspaces();const actor=await requireCompanyAccess(requestCompany(request),request);
 const q=new URL(request.url).searchParams,action=q.get('action');
 if(!['upload','attachment','capabilities','reactions'].includes(action||'')||(action!=='reactions'&&request.method!==(action==='capabilities'?'GET':'POST')))throw new AccessError(400,'INVALID_INPUT');
 if(request.method==='POST'&&process.env.COMPANY_MESSAGING_WRITES_ENABLED!=='true')throw new AccessError(403,'WRITES_NOT_ENABLED');
 const business=await companyBusinessData(actor,request);
 const bytes=request.method==='POST'?await request.arrayBuffer():undefined;if(bytes&&bytes.byteLength>4*1024*1024)throw new AccessError(400,'INVALID_INPUT');
 const upstream=new URL(`${business.edgeUrl('whatsapp')}/${action}`);if(q.has('conversation'))upstream.searchParams.set('conversation',q.get('conversation')!);
 const response=await fetch(upstream,{method:request.method,headers:{apikey:business.publicKey,Authorization:`Bearer ${business.accessToken}`,'Content-Type':request.headers.get('content-type')||'application/json'},body:bytes,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(55000)});
 return Response.json(await response.json(),{status:response.status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
 }catch(error){return accessFailure(error);}
}
export const GET=handle;export const POST=handle;
