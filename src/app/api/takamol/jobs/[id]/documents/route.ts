import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const bucket='takamol-documents',maxBytes=10*1024*1024;

function service(){
 // Explicit staging/production target gate; preview cannot use production storage.
 const testOrigin=takamolStorageOrigin();
 if(process.env.TAKAMOL_DOCUMENT_UPLOAD_ENABLED!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!==testOrigin||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new AccessError(503,'TAKAMOL_UPLOAD_NOT_CONFIGURED');
 return createClient(testOrigin,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
}
async function form(request:Request){
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data;')||!request.body)throw new AccessError(400,'INVALID_UPLOAD');
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes+65536){await reader.cancel();throw new AccessError(413,'UPLOAD_TOO_LARGE');}chunks.push(value);}}finally{reader.releaseLock();}
 try{return await new Request(request.url,{method:'POST',headers:{'content-type':request.headers.get('content-type')!},body:Buffer.concat(chunks)}).formData();}catch{throw new AccessError(400,'INVALID_UPLOAD');}
}
function dbFailure(code?:string):never{throw new AccessError(code==='42501'?403:code==='PT409'?409:code==='P0429'?429:code==='22023'?400:503,'TAKAMOL_UPLOAD_UNAVAILABLE');}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');
 if(process.env.TAKAMOL_WORKFLOW_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const admin=service(),{id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_JOB');
 const actor=await requireMedicalPaymentActor('alislah',request),body=await form(request);
 const keys=Array.from(body.keys());if(keys.length!==4||new Set(keys).size!==4||keys.some(k=>!['kind','revision','requestId','file'].includes(k)))throw new AccessError(400,'INVALID_UPLOAD');
 const kind=body.get('kind'),revision=Number(body.get('revision')),requestId=body.get('requestId'),file=body.get('file');
 if(typeof kind!=='string'||!['proof','schedule','certificate'].includes(kind)||!Number.isSafeInteger(revision)||revision<1||typeof requestId!=='string'||!isUuid(requestId)||!(file instanceof File)||file.size<1||file.size>maxBytes||!['application/pdf','image/jpeg','image/png'].includes(file.type)||(kind!=='proof'&&file.type!=='application/pdf'))throw new AccessError(400,'INVALID_UPLOAD');
 if(kind!=='proof'&&!actor.master)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 const bytes=new Uint8Array(await file.arrayBuffer());await validatePassportReaderBytes(bytes,{byte_size:bytes.length,mime_type:file.type});
 const sha=createHash('sha256').update(bytes).digest('hex');
 const {data:reservation,error}=await actor.supabase.rpc('app_takamol_upload_reserve',{p_job:id,p_revision:revision,p_id:requestId,p_kind:kind,p_mime:file.type,p_size:bytes.length,p_sha256:sha});if(error)dbFailure(error.code);
 const path=`alislah/${id}/${requestId}`;
 if(!reservation||reservation.id!==requestId||reservation.job_id!==id||reservation.actor!==actor.user.id||reservation.path!==path||reservation.kind!==kind||reservation.mime!==file.type||reservation.byte_size!==bytes.length||reservation.sha256!==sha)throw new AccessError(503,'INVALID_UPLOAD_RESERVATION');
 const files=admin.storage.from(bucket),upload=await files.upload(path,bytes,{contentType:file.type,upsert:false});
 if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw new AccessError(503,'UPLOAD_FAILED');
 const stored=await files.download(path);if(stored.error||!stored.data)throw new AccessError(503,'UPLOAD_NOT_VERIFIED');
 const check=new Uint8Array(await stored.data.arrayBuffer());
 if(check.length!==bytes.length||createHash('sha256').update(check).digest('hex')!==sha)throw new AccessError(409,'UPLOAD_BYTES_CHANGED');
 // Recheck session, membership and the exact reservation after the Storage round trip.
 const fresh=await requireMedicalPaymentActor('alislah',request);if(fresh.user.id!==actor.user.id)throw new AccessError(403,'ACCESS_DENIED');
 const again=await fresh.supabase.rpc('app_takamol_upload_reserve',{p_job:id,p_revision:revision,p_id:requestId,p_kind:kind,p_mime:file.type,p_size:bytes.length,p_sha256:sha});if(again.error)dbFailure(again.error.code);
 const verified=await admin.rpc('app_takamol_upload_verified',{p_upload:requestId,p_actor:actor.user.id,p_sha256:sha});if(verified.error)dbFailure(verified.error.code);
 if(!verified.data||!isUuid(verified.data.id)||verified.data.jobId!==id||verified.data.kind!==kind)throw new AccessError(503,'INVALID_UPLOAD_RESPONSE');
 return Response.json(verified.data,{headers:privateHeaders});
 }catch(e){return accessFailure(e);}
}
