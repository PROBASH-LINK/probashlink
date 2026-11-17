import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
export const dynamic='force-dynamic';export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{
 const origin=takamolStorageOrigin();
 if(process.env.TAKAMOL_WORKFLOW_API_ENABLED!=='true'||process.env.TAKAMOL_DOCUMENT_UPLOAD_ENABLED!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!==origin||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const {id}=await params;if(!isUuid(id))throw new AccessError(400,'INVALID_JOB');
 const actor=await requireMasterOwner(request),{data:d,error}=await actor.supabase.rpc('app_takamol_payment_proof',{p_job:id});
 if(error)throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:503,'TAKAMOL_PROOF_UNAVAILABLE');
 if(!isUuid(d?.id)||d.jobId!==id||typeof d.path!=='string'||!d.path.startsWith(`alislah/${id}/`)||!isUuid(d.path.split('/')[2])||d.path.split('/').length!==3||!/^[a-f0-9]{64}$/.test(d.sha256)||!['application/pdf','image/jpeg','image/png'].includes(d.mime))throw new AccessError(503,'INVALID_PROOF');
 const service=createClient(origin,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
 const file=await service.storage.from('takamol-documents').download(d.path);if(file.error||!file.data||file.data.size>10*1024*1024)throw new AccessError(503,'PROOF_UNAVAILABLE');
 const bytes=new Uint8Array(await file.data.arrayBuffer());if(createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw new AccessError(503,'PROOF_CHANGED');
 await validatePassportReaderBytes(bytes,{mime_type:d.mime,byte_size:bytes.length});
 await requireMasterOwner(request);
 return new Response(bytes,{headers:{...privateHeaders,'Content-Type':d.mime,'Content-Disposition':'inline','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",'Cross-Origin-Resource-Policy':'same-origin'}});
}catch(e){return accessFailure(e);}}
