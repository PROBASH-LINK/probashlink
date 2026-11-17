import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {boundedUpload} from '@/lib/takamol/payment-link-server';
import {checkedPoliceDocumentContext,POLICE_DOCUMENT_MAX_BYTES,POLICE_CANONICAL_MAX_BYTES,POLICE_DOCUMENT_MIMES,POLICE_REQUIRED_DOCUMENTS,POLICE_PROOF_BUCKET} from './model';
import {policeActor,policeEnabled,policeId,policeRpc,policeService,policeToken,policeWritesAllowed} from './server';
export async function policeCaseActor(request:Request){
 policeEnabled();if(!['GET','HEAD'].includes(request.method)){
  if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
  if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 }return requirePermission('portal.management',request);
}
export async function policeDocuments(client:SupabaseClient,scope:{jobId?:string;token?:string}){
 return checkedPoliceDocumentContext(await policeRpc(client,'app_police_clearance_documents',{p_job:scope.jobId??null,p_token:scope.token??null}));
}
type Descriptor={source?:'storage'|'inline';kind?:string;bucket?:string;path?:string;base64?:string;name?:string;mime:string;size:number;sha256:string};
export async function policeDocumentBytes(client:SupabaseClient,value:unknown){
 const d=value as Descriptor|null;
 if(!d||!POLICE_DOCUMENT_MIMES.includes(d.mime as typeof POLICE_DOCUMENT_MIMES[number])||!Number.isSafeInteger(d.size)||d.size<1||d.size>(['passport','photo'].includes(d.kind??'')?POLICE_CANONICAL_MAX_BYTES:POLICE_DOCUMENT_MAX_BYTES)||!/^[a-f0-9]{64}$/.test(d.sha256))throw new AccessError(404,'POLICE_DOCUMENT_MISSING');
 let bytes:Uint8Array;
 if(d.source==='inline'){
  if(!['passport','photo'].includes(d.kind??'')||typeof d.base64!=='string'||d.base64.length>13981016||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.base64))throw new AccessError(404,'POLICE_DOCUMENT_MISSING');bytes=new Uint8Array(Buffer.from(d.base64,'base64'));
 }else{
  const parts=d.path?.split('/')??[];
  if(!['passport-reader-private',POLICE_PROOF_BUCKET].includes(d.bucket??'')||parts.length!==3||parts[0]!=='alislah'||!isUuid(parts[1])||!isUuid(parts[2]))throw new AccessError(404,'POLICE_DOCUMENT_MISSING');
  const r=await client.storage.from(d.bucket!).download(d.path!);if(r.error||!r.data||r.data.size!==d.size)throw new AccessError(404,'POLICE_DOCUMENT_MISSING');bytes=new Uint8Array(await r.data.arrayBuffer());
 }
 if(bytes.length!==d.size||createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw new AccessError(409,'POLICE_DOCUMENT_CHANGED');
 await validatePassportReaderBytes(bytes,{mime_type:d.mime,byte_size:d.size});return {bytes,mime:d.mime,sha256:d.sha256};
}
/** Verified canonical files may exceed the platform's buffered-response limit. */
export function policeByteStream(bytes:Uint8Array){let offset=0;return new ReadableStream<Uint8Array>({pull(controller){if(offset>=bytes.length){controller.close();return;}const end=Math.min(offset+65536,bytes.length);controller.enqueue(bytes.subarray(offset,end));offset=end;}});}
/** Stored files are immutable; changing a current required document never starts work. */
export async function submitPoliceDocument(request:Request,options:{jobId?:string;publicLink?:boolean;complete?:boolean}){
 const actor=options.publicLink?null:options.complete?await policeActor(request):await policeCaseActor(request);
 const service=options.publicLink?policeService(request):passportReaderService();
 if(options.publicLink)await policeWritesAllowed();
 const form=await boundedUpload(request),allowed=['requestId','file',...(options.publicLink?['token']:[]),...(options.complete?['revision']:['kind'])];
 if([...form.keys()].some(k=>!allowed.includes(k))||allowed.some(k=>form.getAll(k).length!==1))throw new AccessError(400,'INVALID_POLICE_DOCUMENT');
 const token=options.publicLink?policeToken(form.get('token')):null,jobId=options.publicLink?null:policeId(options.jobId),requestId=policeId(form.get('requestId'));
 const file=form.get('file'),kind=options.complete?'clearance':form.get('kind'),revision=options.complete?Number(form.get('revision')):null;
 if(!(file instanceof File)||!file.name.trim()||file.name.trim().length>150||/[\u0000-\u001f\u007f]/.test(file.name)||!POLICE_DOCUMENT_MIMES.includes(file.type as typeof POLICE_DOCUMENT_MIMES[number])||file.size<1||file.size>POLICE_DOCUMENT_MAX_BYTES||typeof kind!=='string'||!([...POLICE_REQUIRED_DOCUMENTS,'clearance'] as string[]).includes(kind)||!options.complete&&kind==='clearance'||options.complete&&(!Number.isSafeInteger(revision)||Number(revision)<1))throw new AccessError(400,'INVALID_POLICE_DOCUMENT');
 const scope={...(jobId?{jobId}:{}),...(token?{token}:{})},current=await policeDocuments(actor?.supabase??service,scope);
 const bytes=new Uint8Array(await file.arrayBuffer());await validatePassportReaderBytes(bytes,{mime_type:file.type,byte_size:bytes.length});const hash=createHash('sha256').update(bytes).digest('hex');
 const args={p_job:jobId,p_token:token,p_actor:actor?.user.id??null,p_request:requestId};
 const d=await policeRpc(service,'app_police_clearance_document_reserve',{...args,p_kind:kind,p_name:file.name.trim(),p_mime:file.type,p_size:bytes.length,p_sha256:hash,p_revision:revision});
 if(d?.id!==requestId||d.jobId!==current.payment.id||d.kind!==kind||d.path!==`alislah/${current.payment.id}/${requestId}`||d.name!==file.name.trim()||d.mime!==file.type||d.size!==bytes.length||d.sha256!==hash)throw new AccessError(503,'INVALID_POLICE_RESPONSE');
 const uploaded=await service.storage.from(POLICE_PROOF_BUCKET).upload(d.path,bytes,{contentType:file.type,upsert:false});
 if(uploaded.error&&String(uploaded.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(uploaded.error.message))throw new AccessError(503,'POLICE_UPLOAD_FAILED');
 await policeDocumentBytes(service,{...d,bucket:POLICE_PROOF_BUCKET,source:'storage'});
 if(actor){const fresh=options.complete?await policeActor(request):await policeCaseActor(request);if(fresh.user.id!==actor.user.id)throw new AccessError(403,'POLICE_ACCESS_DENIED');await policeDocuments(fresh.supabase,scope);}else await policeDocuments(service,scope);
 return checkedPoliceDocumentContext(await policeRpc(service,'app_police_clearance_document_finish',{...args,p_sha256:hash,p_size:bytes.length}));
}
