import{createHash}from'node:crypto';
import{AccessError,accessFailure}from'@/lib/security/access';
import{privateHeaders}from'@/lib/security/http';
import{isUuid}from'@/lib/security/policy';
import{paymentLinkService,tokenValid,linkFailure,boundedUpload}from'@/lib/takamol/payment-link-server';
import{validatePassportReaderBytes}from'@/lib/passport-reader/file-validation';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const service=paymentLinkService(request),form=await boundedUpload(request),token=form.get('token'),id=form.get('requestId'),file=form.get('file');
 if([...form.keys()].some(k=>!['token','requestId','file','reference','amount'].includes(k))||['token','requestId','file'].some(k=>form.getAll(k).length!==1)||!tokenValid(token)||!isUuid(id)||!(file instanceof File)||file.size<1||file.size>10485760||!['application/pdf','image/png','image/jpeg','image/webp'].includes(file.type))throw new AccessError(400,'INVALID_UPLOAD');
 const reference=form.get('reference'),amount=form.get('amount');
 if((reference!==null||amount!==null)&&(file.size>4194304||typeof reference!=='string'||!reference.trim()||reference.length>120||/[\x00-\x1f\x7f]/.test(reference)||amount!=='25000.00'||form.getAll('reference').length!==1||form.getAll('amount').length!==1))throw new AccessError(400,'INVALID_PAYMENT_REFERENCE');
 const bytes=new Uint8Array(await file.arrayBuffer());await validatePassportReaderBytes(bytes,{mime_type:file.type,byte_size:bytes.length});const hash=createHash('sha256').update(bytes).digest('hex');
 const r=await service.rpc('app_takamol_link_upload_reserve',{p_token:token,p_id:id,p_mime:file.type,p_size:bytes.length,p_sha256:hash});if(r.error)linkFailure(r.error);const u=r.data;
 if(!isUuid(u?.job_id)||u.id!==id||u.token!==token||u.path!==`alislah/${u.job_id}/${id}`||u.sha256!==hash||u.size!==bytes.length||u.mime!==file.type)throw new AccessError(503,'INVALID_UPLOAD_RESPONSE');
 if(typeof reference==='string'){const details=await service.rpc('app_takamol_link_upload_reference',{p_token:token,p_id:id,p_reference:reference,p_amount:2500000});if(details.error)linkFailure(details.error);if(details.data!==true)throw new AccessError(503,'PAYMENT_REFERENCE_UNCONFIRMED');}
 if(!u.document_id){const upload=await service.storage.from('takamol-documents').upload(u.path,bytes,{contentType:file.type,upsert:false});if(upload.error&&!/already exists|duplicate/i.test(upload.error.message)&&String(upload.error.statusCode)!=='409')throw new AccessError(503,'UPLOAD_FAILED');
 const stored=await service.storage.from('takamol-documents').download(u.path);if(stored.error||!stored.data||stored.data.size!==bytes.length)throw new AccessError(503,'UPLOAD_INCOMPLETE');if(createHash('sha256').update(new Uint8Array(await stored.data.arrayBuffer())).digest('hex')!==hash)throw new AccessError(409,'UPLOAD_CHANGED');}
 const finish=await service.rpc('app_takamol_link_upload_finish',{p_token:token,p_id:id,p_sha256:hash});if(finish.error)linkFailure(finish.error);if(finish.data?.jobId!==u.job_id||finish.data?.submitted!==true)throw new AccessError(503,'INVALID_UPLOAD_RESPONSE');
 return Response.json(finish.data,{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
