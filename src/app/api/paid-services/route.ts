import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders,readBody,readJson} from '@/lib/security/http';
import {detectFile} from '@/lib/documents/format';
import {availablePaymentOrigin} from '@/lib/paid-services/company-merchant';
import {paidServiceAccess,paidRpc,paidCompany,createCheckout,verifyCheckout} from '@/lib/paid-services/server';
import {serviceInput,validRequestId,passportCopyMaxBytes,paidServiceBucket} from '@/lib/paid-services/model';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request){
 try{
  const actor=await paidServiceAccess(paidCompany(request),request),q=new URL(request.url).searchParams;
  const view=q.get('view')||'requests';
  if(view==='passports'){
   const search=q.get('search')||'';if(search.length>80)throw new AccessError(400,'INVALID_SEARCH');
   return Response.json({company:actor.company,rows:await paidRpc(actor,'app_paid_service_passports',{p_search:search})},{headers:privateHeaders});
  }
  if(view==='document'){
   const id=q.get('request_id');if(!validRequestId(id))throw new AccessError(400,'INVALID_REQUEST');
   const path=await paidRpc(actor,'app_paid_service_document_path',{p_request_id:id});
   const parts=typeof path==='string'?path.split('/'):[];
   if(parts.length!==4||parts[0]!==actor.company||!validRequestId(parts[1])||parts[2]!==id||!/^([a-f0-9-]+)\.(pdf|png|jpg)$/i.test(parts[3])||!validRequestId(parts[3].split('.')[0]))throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
   const {data,error}=await actor.client.storage.from(paidServiceBucket).createSignedUrl(path,60);
   if(error||!data?.signedUrl)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
   const link=new URL(data.signedUrl);
   if(link.origin!==actor.origin||link.username||link.password||link.hash||link.pathname!=='/storage/v1/object/sign/'+paidServiceBucket+'/'+parts.join('/')||link.searchParams.size!==1||!link.searchParams.get('token'))throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
   return Response.json({url:link.href},{headers:privateHeaders});
  }
  if(view!=='requests')throw new AccessError(400,'INVALID_VIEW');
  return Response.json({company:actor.company,role:actor.profile.role,paymentOrigin:await availablePaymentOrigin(actor.company,'paid_services'),requests:await paidRpc(actor,'app_paid_service_requests')},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
 try{
  const actor=await paidServiceAccess(paidCompany(request),request);
  if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
   const size=Number(request.headers.get('content-length'));if(size>passportCopyMaxBytes+100000)throw new AccessError(413,'PASSPORT_COPY_TOO_LARGE');
   const bytesIn=await readBody(request,passportCopyMaxBytes+100000);
   const form=await new Response(bytesIn as unknown as BodyInit,{headers:{'Content-Type':request.headers.get('content-type')!}}).formData(),id=form.get('request_id'),file=form.get('file');
   if(!validRequestId(id)||!(file instanceof File)||file.size<8||file.size>passportCopyMaxBytes)throw new AccessError(400,'INVALID_PASSPORT_COPY');
   // Authorize first; user storage policy authorizes the immutable object again.
   await paidRpc(actor,'app_paid_service_upload_check',{p_request_id:id});
   const bytes=new Uint8Array(await file.arrayBuffer()),kind=detectFile(bytes);
   if(!kind)throw new AccessError(400,'PASSPORT_COPY_PDF_JPG_PNG_ONLY');
   const path=`${actor.company}/${actor.user.id}/${id}/${crypto.randomUUID()}.${kind.extension}`;
   const {error}=await actor.client.storage.from(paidServiceBucket).upload(path,bytes,{contentType:kind.mime,upsert:false});
   if(error)throw new AccessError(503,'PASSPORT_COPY_UPLOAD_FAILED');
   await paidRpc(actor,'app_paid_service_attach_document',{p_request_id:id,p_path:path});
   return Response.json({success:true},{headers:privateHeaders});
  }
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new AccessError(415,'JSON_REQUIRED');
  const v=await readJson(request,4096);
  if(v.action==='create'){
   // Preserve historical requests and their original quotes, but do not create
   // fresh Mahmuda requests through the old shared-price service catalogue.
   if(actor.company==='mahmuda')throw new AccessError(409,'MAHMUDA_FINANCE_REQUIRED');
   let input;try{input=serviceInput({...v,company:actor.company});}catch(error){throw new AccessError(400,error instanceof Error?error.message:'INVALID_REQUEST');}
   return Response.json({request:await paidRpc(actor,'app_paid_service_create',{p_request_id:input.requestId,p_service:input.service,p_passport_id:input.passportId,p_name:input.name,p_passport_no:input.passportNo})},{headers:privateHeaders});
  }
  if(!validRequestId(v.requestId))throw new AccessError(400,'INVALID_REQUEST');
  if(v.action==='checkout')return Response.json(await createCheckout(actor,v.requestId),{headers:privateHeaders});
  if(v.action==='verify')return Response.json(await verifyCheckout(actor,v.requestId,String(v.invoiceId||'')),{headers:privateHeaders});
  if(v.action==='work-status'){
   if(typeof v.status!=='string'||!['in_progress','completed'].includes(v.status))throw new AccessError(400,'INVALID_WORK_STATUS');
   return Response.json({request:await paidRpc(actor,'app_paid_service_work_status',{p_request_id:v.requestId,p_status:v.status})},{headers:privateHeaders});
  }
  throw new AccessError(400,'INVALID_ACTION');
 }catch(error){return accessFailure(error);}
}
