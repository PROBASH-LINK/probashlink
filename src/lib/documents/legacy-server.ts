import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {createServerSupabase} from '@/utils/supabase/server';
import {configuredIdentityAllowed} from '@/lib/security/auth-config';
import {AccessError,authenticationFailureStatus,requirePermission} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {detectFile} from './format';
import {legacyStorageOrigins,legacyReadReference,type LegacyReference} from './legacy-reference';
import {LegacyDocumentError,readLegacyFile,readLegacyMultipart,type LegacyDependencies,type LegacyUpload} from './legacy-handler';
import type { WithdrawalProofDependencies } from './withdrawal-proof';

export async function legacyDocumentActor(request:Request){
 if(!['GET','HEAD'].includes(request.method)&&(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview'))throw new LegacyDocumentError(403,'PREVIEW_READ_ONLY');
 if(!workspaceSameOrigin(request,process.env.APP_ORIGIN)||request.headers.get('sec-fetch-site')==='cross-site')throw new LegacyDocumentError(403,'INVALID_ORIGIN');
 const supabase=await createServerSupabase();const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user||user.is_anonymous){const status=authenticationFailureStatus(error);throw new LegacyDocumentError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}
 if(!await configuredIdentityAllowed(user))throw new LegacyDocumentError(403,'DOCUMENT_ACCESS_DENIED');
 return {supabase,user,request};
}
type Actor=Awaited<ReturnType<typeof legacyDocumentActor>>;
function rpcError(error:{code?:string;message?:string}|null):never {
 if(error?.code==='42501')throw new LegacyDocumentError(403,'DOCUMENT_ACCESS_DENIED');
 if(error?.code==='22023')throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
 if(error?.code==='42P01'||error?.code==='42883'||error?.code==='PGRST202')throw new LegacyDocumentError(503,'LEGACY_DOCUMENT_SETUP_PENDING');
 if(error?.code==='23505'||error?.code==='P0002')throw new LegacyDocumentError(409,'DOCUMENT_RECORD_CONFLICT');
 if(error?.code==='40001')throw new LegacyDocumentError(409,'DOCUMENT_RECORD_CONFLICT');
 if(error?.code==='55000')throw new LegacyDocumentError(503,'DOCUMENT_UPLOAD_NOT_CONFIRMED');
 if(error?.code==='54000'||error?.code==='P0001'&&error.message==='DOCUMENT_UPLOAD_LIMIT')throw new LegacyDocumentError(429,'DOCUMENT_UPLOAD_RATE_LIMITED');
 throw new LegacyDocumentError(503,'DOCUMENT_UNAVAILABLE');
}
export async function authorizeLegacyDocument(actor:Actor,ref:LegacyReference){
 // Database validates auth.sessions, current verified membership, record scope
 // and original file binding; knowing an object URL does not grant access.
 const ownedProof=ref.bucket==='payment_proofs' && ref.name.startsWith('sec03/');
 let {data,error}=ownedProof
   ? await actor.supabase.rpc('phase03_withdrawal_proof_access',{p_name:ref.name})
   : await actor.supabase.rpc('app_legacy_document_access',{p_bucket:ref.bucket,p_name:ref.name});
 if(error?.code==='42501'&&ref.bucket==='tickets'&&ref.name.startsWith('sec01/alislah/passport-draft/')){
  const agent=await legacyPortalActor(actor.request,'portal.agent');
  ({data,error}=await agent.supabase.rpc('app_agent_passport_document_access',{
   p_organization_id:agent.organizationId,p_object_name:ref.name,
  }));
 }
 if(error)rpcError(error);
 if(!data||data.bucket!==ref.bucket||data.name!==ref.name)throw new LegacyDocumentError(403,'DOCUMENT_ACCESS_DENIED');
}
async function reserve(actor:Actor,input:LegacyUpload):Promise<LegacyReference>{
 await requirePrivateUploadBucket(storageAdmin(15000),input.bucket);
 const recordId=input.recordId===null?null:Number(input.recordId);
 let result;
 if(input.bucket==='payment_proofs'){
  if(input.recordType!=='interview'||input.purpose!=='commission-proof'||!recordId)throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
  const manager=await legacyPortalActor(actor.request,'portal.management');
  result=await manager.supabase.rpc('app_withdrawal_proof_reserve',{
   p_organization_id:manager.organizationId,p_record_id:recordId,p_extension:input.extension,
  });
 }else{
  result=await actor.supabase.rpc('app_legacy_document_reserve',{p_bucket:input.bucket,p_record_type:input.recordType,p_record_id:recordId,p_purpose:input.purpose,p_extension:input.extension});
 }
 const {data,error}=result;
 if(error)rpcError(error);
 if(!data||data.company!=='alislah')throw new LegacyDocumentError(503,'DOCUMENT_RESERVATION_INVALID');
 return {bucket:data.bucket,name:data.name};
}
async function legacyPortalActor(request:Request, permission:'portal.management'|'portal.agent'){
 try{return await requirePermission(permission,request);}
 catch(error){if(error instanceof AccessError)throw new LegacyDocumentError(error.status,error.code);throw error;}
}
function storageConfig(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!(legacyStorageOrigins as readonly string[]).includes(url)||!key||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new LegacyDocumentError(503,'LEGACY_DOCUMENT_SETUP_PENDING');
 return {url,key};
}
function storageAdmin(timeout:number){
 const {url,key}=storageConfig();
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(timeout)})}});
}
async function requirePrivateUploadBucket(admin:ReturnType<typeof storageAdmin>,bucket:LegacyReference['bucket']){
 const {data,error}=await admin.storage.getBucket(bucket);
 if(error||data?.id!==bucket||data.public!==false)throw new LegacyDocumentError(503,'LEGACY_DOCUMENT_BUCKET_NOT_PRIVATE');
}
/** Existing notification media keeps its 5 MB bound, independent of new uploads. */
export async function downloadLegacyDocument(ref:LegacyReference):Promise<Uint8Array>{
 const {url,key}=storageConfig(),objectPath=ref.name.split('/').map(encodeURIComponent).join('/');
 const response=await fetch(`${url}/storage/v1/object/authenticated/${ref.bucket}/${objectPath}`,{headers:{Authorization:`Bearer ${key}`,apikey:key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok||!response.body){void response.body?.cancel();throw new LegacyDocumentError(response.status===404?404:503,'DOCUMENT_UNAVAILABLE');}
 const notificationMaxBytes=5_000_000;
 const declared=response.headers.get('content-length');
 if(declared&&Number(declared)>notificationMaxBytes){await response.body.cancel();throw new LegacyDocumentError(413,'DOCUMENT_TOO_LARGE');}
 const reader=response.body.getReader(),parts:Uint8Array[]=[];let length=0;
 try{for(;;){const chunk=await reader.read();if(chunk.done)break;length+=chunk.value.length;if(length>notificationMaxBytes){await reader.cancel();throw new LegacyDocumentError(413,'DOCUMENT_TOO_LARGE');}parts.push(chunk.value);}}
 finally{reader.releaseLock();}
 const result=new Uint8Array(length);let at=0;for(const p of parts){result.set(p,at);at+=p.length;}return result;
}
async function inspect(bytes:Uint8Array){
 const kind=detectFile(bytes);if(!kind)throw new LegacyDocumentError(415,'DOCUMENT_FORMAT_INVALID');
 try{
  if(kind.extension==='pdf'){
   const {PDFDocument}=await import('pdf-lib');const pdf=await PDFDocument.load(bytes,{ignoreEncryption:false,updateMetadata:false,throwOnInvalidObject:true});
   if(pdf.getPageCount()<1||pdf.getPageCount()>100)throw Error();
  }else{
   const sharp=(await import('sharp')).default;
   await sharp(bytes,{limitInputPixels:24_000_000,failOn:'error'}).resize(1,1).raw().toBuffer();
  }
 }catch{throw new LegacyDocumentError(415,'DOCUMENT_FORMAT_INVALID');}
 return kind;
}
async function upload(ref:LegacyReference,bytes:Uint8Array,mime:string){
 const admin=storageAdmin(30000);
 await requirePrivateUploadBucket(admin,ref.bucket);
 const {error}=await admin.storage.from(ref.bucket).upload(ref.name,bytes,{contentType:mime,upsert:false,cacheControl:'0'});
 if(error)throw new LegacyDocumentError(503,'DOCUMENT_UPLOAD_NOT_CONFIRMED');
}
const previewExtensions=new Map([['application/pdf','pdf'],['image/jpeg','jpg'],['image/png','png'],['image/webp','webp'],['audio/webm','webm'],['video/webm','webm']]);
async function signedUrl(ref:LegacyReference,download=false){
 const admin=storageAdmin(15000);
 const storage=admin.storage.from(ref.bucket),{data:info,error:infoError}=await storage.info(ref.name);
 if(infoError||!info)throw new LegacyDocumentError(404,'DOCUMENT_UNAVAILABLE');
 // Legacy files include large photos, HEIC and voice attachments. Preserve the
 // files without proxy buffering or applying the new upload cap retroactively.
 const extension=previewExtensions.get(info.contentType||'');
 const attachmentName=extension?'document.'+extension:'document';
 const {data,error}=await storage.createSignedUrl(ref.name,60,{download:download||!extension?attachmentName:false});
 if(error||!data?.signedUrl)throw new LegacyDocumentError(503,'DOCUMENT_UNAVAILABLE');
 return data.signedUrl;
}
export const legacyDocumentDependencies:LegacyDependencies<Actor>={authenticate:legacyDocumentActor,authorize:authorizeLegacyDocument,reserve,signedUrl,inspect,upload};

type WithdrawalManager = Awaited<ReturnType<typeof legacyPortalActor>>;
export const withdrawalProofDependencies: WithdrawalProofDependencies<WithdrawalManager> = {
 async authenticate(request) {
   await legacyDocumentActor(request);
   return legacyPortalActor(request,'portal.management');
 },
 async reserve(actor,input) {
   const {data,error}=await actor.supabase.rpc('phase03_withdrawal_proof_reserve',{
     p_organization_id:actor.organizationId,p_record_id:input.recordId,p_request_id:input.requestId,
     p_expected_sha256:input.expected,p_extension:input.extension,p_bytes:input.bytes,p_sha256:input.digest,
   });
   if(error)rpcError(error);
   return data;
 },
 inspect,
 async upload(name,content,mime,input) {
   const admin=storageAdmin(30000);
   await requirePrivateUploadBucket(admin,'payment_proofs');
   const {error}=await admin.storage.from('payment_proofs').upload(name,content,{
     contentType:mime,cacheControl:'0',upsert:false,
     metadata:{phase03_sha256:input.digest,phase03_request_id:input.requestId},
   });
   // A retry can encounter the immutable object written before the previous response was lost.
   // Commit checks its record, actor, length, type and server-attached digest before linking it.
   if(error && error.status!==409 && !('code' in error && ['Duplicate','ResourceAlreadyExists','KeyAlreadyExists'].includes(String(error.code)))) {
     throw new LegacyDocumentError(503,'DOCUMENT_UPLOAD_NOT_CONFIRMED');
   }
 },
 async commit(actor,input) {
   const {data,error}=await actor.supabase.rpc('phase03_withdrawal_proof_commit',{
     p_organization_id:actor.organizationId,p_record_id:input.recordId,p_request_id:input.requestId,
   });
   if(error)rpcError(error);
   return data;
 },
};

export async function saveAgentPassportDraft(request:Request){
 await legacyDocumentActor(request);
 const agent=await legacyPortalActor(request,'portal.agent');
 const form=await readLegacyMultipart(request,['file','name','passportNumber','country','category']);
 function field(name:string,max:number){
  const value=form.get(name);
  if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x1f\x7f]/.test(value))throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
  return value.trim();
 }
 const name=field('name',150),passportNumber=field('passportNumber',64).toUpperCase();
 const country=field('country',100),category=field('category',150);
 const {content,detected}=await readLegacyFile(form.get('file'));
 await requirePrivateUploadBucket(storageAdmin(15000),'tickets');
 const draft=await agent.supabase.rpc('app_agent_passport_draft_reserve',{
  p_organization_id:agent.organizationId,p_extension:detected.extension,
 });
 if(draft.error)rpcError(draft.error);
 const {id,objectName}=draft.data??{};
 if(!isUuid(id)||objectName!==`sec01/alislah/passport-draft/${id}.${detected.extension}`)throw new LegacyDocumentError(503,'DOCUMENT_RESERVATION_INVALID');
 const kind=await inspect(content);
 if(kind.extension!==detected.extension||kind.mime!==detected.mime)throw new LegacyDocumentError(415,'DOCUMENT_FORMAT_INVALID');
 await upload({bucket:'tickets',name:objectName},content,kind.mime);
 const result=await agent.supabase.rpc('app_agent_passport_draft_commit',{
  p_organization_id:agent.organizationId,p_draft:id,p_name:name,p_passport_number:passportNumber,p_country:country,p_category:category,
 });
 if(result.error)rpcError(result.error);
 if(!result.data?.recordId)throw new LegacyDocumentError(503,'DOCUMENT_UNAVAILABLE');
}

/** Existing owner-only notification endpoint remains owner-only. No public file link is enqueued. */
export async function legacyNotificationSource(request:Request,source:string):Promise<string>{
 try{
 const ref=legacyReadReference(source);
 if(ref==='invalid')throw new LegacyDocumentError(400,'INVALID_DOCUMENT');
 if(!ref)return source;
 const actor=await legacyDocumentActor(request);await authorizeLegacyDocument(actor,ref);
 const bytes=await downloadLegacyDocument(ref),kind=detectFile(bytes);
 if(!kind||bytes.length>5_000_000)throw new LegacyDocumentError(413,'NOTIFICATION_DOCUMENT_TOO_LARGE');
 await authorizeLegacyDocument(actor,ref);
 return `data:${kind.mime};base64,${Buffer.from(bytes).toString('base64')}`;
 }catch(error){if(error instanceof LegacyDocumentError)throw new AccessError(error.status,error.code);throw error;}
}
