import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';
import {decodeTakamolInlineFile} from '@/lib/takamol/inline-file';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
export const dynamic='force-dynamic';export const runtime='nodejs';export const maxDuration=120;
export async function GET(request:Request,{params}:{params:Promise<{id:string;kind:string}>}){try{
 const origin=takamolStorageOrigin();
 if(process.env.TAKAMOL_ACCOUNT_API_ENABLED!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!==origin||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const {id,kind}=await params;if(!isUuid(id)||!['passport','photo'].includes(kind))throw new AccessError(400,'INVALID_DOCUMENT');
 const actor=await requireMedicalPaymentActor('alislah',request);
 if(!actor.master&&actor.appearanceRole!=='Operations')throw new AccessError(403,'TAKAMOL_FILE_ACCESS_DENIED');
 const {data:d,error}=await actor.supabase.rpc('app_takamol_account_file',{p_job:id,p_kind:kind});
 if(error)throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:503,'TAKAMOL_FILE_UNAVAILABLE');
 if(d?.jobId!==id||d.kind!==kind||!isUuid(d.id)||!Number.isSafeInteger(d.passportId)||d.passportId<1||!Number.isSafeInteger(d.size)||d.size<1||d.size>10*1024*1024||!/^[a-f0-9]{64}$/.test(d.sha256))throw new AccessError(503,'INVALID_DOCUMENT');
 const service=createClient(origin,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
 let bytes:Uint8Array;const mime=d.mime;
 if(d.storage==='inline'){if(d.id!==id)throw new AccessError(503,'INVALID_DOCUMENT');bytes=decodeTakamolInlineFile(d);}
 else{
  if(d.bucket!=='passport-reader-private'||!isUuid(d.actorId)||d.path!==`alislah/${d.actorId}/${d.id}`||!['application/pdf','image/jpeg','image/png','image/webp'].includes(d.mime))throw new AccessError(503,'INVALID_DOCUMENT');
  const file=await service.storage.from(d.bucket).download(d.path);if(file.error||!file.data||file.data.size!==d.size)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
  bytes=new Uint8Array(await file.data.arrayBuffer());if(createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw new AccessError(503,'DOCUMENT_CHANGED');
 }
 await validatePassportReaderBytes(bytes,{mime_type:d.mime,byte_size:bytes.length});
 let passportNo:string|undefined;
 if(kind==='passport'){
  const details=await actor.supabase.rpc('app_takamol_job_details',{p_job:id});
  if(details.error||details.data?.id!==id||details.data.passportId!==d.passportId||typeof details.data.passportNo!=='string')throw new AccessError(503,'INVALID_DOCUMENT');
  passportNo=details.data.passportNo;
 }
 const fresh=await requireMedicalPaymentActor('alislah',request);if(fresh.user.id!==actor.user.id)throw new AccessError(403,'TAKAMOL_FILE_ACCESS_DENIED');
 const check=await fresh.supabase.rpc('app_takamol_account_file',{p_job:id,p_kind:kind});if(check.error||check.data?.id!==d.id||check.data?.sha256!==d.sha256)throw new AccessError(409,'DOCUMENT_CHANGED');
 if(kind==='passport'){const details=await fresh.supabase.rpc('app_takamol_job_details',{p_job:id});if(details.error||details.data?.passportNo!==passportNo||details.data.passportId!==d.passportId)throw new AccessError(409,'DOCUMENT_CHANGED');}
 const ext=mime==='application/pdf'?'pdf':mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';
 return new Response(new Uint8Array(bytes),{headers:{...privateHeaders,'Content-Type':mime,'Content-Disposition':`${new URL(request.url).searchParams.get('download')==='1'?'attachment':'inline'}; filename="${kind}.${ext}"`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",'Cross-Origin-Resource-Policy':'same-origin'}});
}catch(e){return accessFailure(e);}}
