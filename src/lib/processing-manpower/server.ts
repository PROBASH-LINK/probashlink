import 'server-only';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {readJson,textField} from '@/lib/security/http';
import {requireMedicalPaymentActor,type MedicalPaymentActor} from '@/lib/medical-payments/server';
import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';
import {okalaCountry,okalaWorkspace} from '@/lib/okala-visa/server';
import {validateVisaPdfBytes,VISA_PDF_MAX_BYTES} from '@/lib/okala-visa/notice-pdf';
const bucket='manpower-ec-documents';
export const EC_PDF_MAX_BYTES=VISA_PDF_MAX_BYTES;
export type EcUpload={country:string;requestId:string;recordId:string;passportId:null;processingPassportId:string;revision:number;name:string;mime:'application/pdf';size:number;sha256:string};
export type EcIntent=EcUpload&{documentId:string;company:'alislah';passportNo:string;actorId:string;bucket:typeof bucket;path:string;expiresAt:string;verified:boolean;committed:boolean};
type EcDocument={id:string;recordId:string;passportId:null;processingPassportId:string;kind:'ec';name:string;mime:'application/pdf';size:number;sha256:string;company:'alislah';country:string;passportNo:string;bucket:typeof bucket;path:string};
function onlyKeys(v:Record<string,unknown>,keys:string[]){if(Object.keys(v).some(k=>!keys.includes(k)))throw new AccessError(400,'INVALID_MANPOWER_EC_INPUT');}
function positive(v:unknown){if(!Number.isSafeInteger(v)||Number(v)<1)throw new AccessError(400,'INVALID_MANPOWER_EC_INPUT');return Number(v);}
export function ecId(v:unknown){if(!isUuid(v))throw new AccessError(400,'INVALID_MANPOWER_EC_INPUT');return v;}
export function manpowerEnabled(){if(process.env.OKALA_VISA_ENABLED!=='true')throw new AccessError(503,'MANPOWER_NOT_ENABLED');}
const validName=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=200&&!/[\x00-\x1f\x7f/\\]/.test(v);
const validHash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const validSize=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>0&&Number(v)<=EC_PDF_MAX_BYTES;
export async function manpowerCall(actor:Pick<MedicalPaymentActor,'supabase'>,name:string,args:Record<string,unknown>){
 const {data,error}=await actor.supabase.rpc(name,args);if(error){const allowed=['INVALID_MANPOWER_EC_INPUT','INVALID_COUNTRY','MANPOWER_NOT_FOUND','MANPOWER_CHANGED','MANPOWER_EC_REQUIRED','MANPOWER_EC_REQUEST_CONFLICT','MANPOWER_EC_UPLOAD_NOT_FOUND','MANPOWER_EC_UPLOAD_EXPIRED','MANPOWER_EC_UPLOAD_RATE_LIMITED','MANPOWER_EC_UPLOAD_CHANGED','MANPOWER_EC_UPLOAD_UNVERIFIED','MANPOWER_EC_DOCUMENT_NOT_FOUND','WORKFLOW_WRITE_DENIED','MEDICAL_PAYMENT_ACCESS_DENIED'];throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'?400:error.code==='P0429'?429:503,allowed.includes(error.message)?error.message:'MANPOWER_EC_UNAVAILABLE');}return data;
}
function service(){if(!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new AccessError(503,'MANPOWER_EC_STORAGE_NOT_CONFIGURED');return createClient(takamolStorageOrigin(),process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)})}});}
async function input(request:Request):Promise<EcUpload>{const b=await readJson(request,4096);onlyKeys(b,['country','requestId','recordId','passportId','processingPassportId','revision','name','mime','size','sha256']);const name=textField(b.name,200);if(b.passportId!==null||!validName(name)||b.mime!=='application/pdf'||!validSize(b.size)||!validHash(b.sha256))throw new AccessError(400,'INVALID_MANPOWER_EC_INPUT');return{country:okalaCountry(b.country),requestId:ecId(b.requestId),recordId:ecId(b.recordId),passportId:null,processingPassportId:ecId(b.processingPassportId),revision:positive(b.revision),name,mime:b.mime,size:Number(b.size),sha256:b.sha256 as string};}
export function checkedEcIntent(value:unknown,actor:Pick<MedicalPaymentActor,'user'>,country:string,requestId:string,expected?:EcUpload):EcIntent{
 const r=value as EcIntent|null;if(!r||r.requestId!==requestId||!isUuid(r.documentId)||r.company!=='alislah'||r.country!==country||r.actorId!==actor.user.id||!isUuid(r.recordId)||r.passportId!==null||!isUuid(r.processingPassportId)||!Number.isSafeInteger(r.revision)||r.revision<1||typeof r.passportNo!=='string'||!r.passportNo||!validName(r.name)||r.mime!=='application/pdf'||!validSize(r.size)||!validHash(r.sha256)||r.bucket!==bucket||typeof r.expiresAt!=='string'||!Number.isFinite(Date.parse(r.expiresAt))||typeof r.verified!=='boolean'||typeof r.committed!=='boolean')throw new AccessError(503,'INVALID_MANPOWER_EC_CONTEXT');
 if(r.path!==`alislah/processing/${r.recordId}/${r.documentId}`||expected&&Object.keys(expected).some(k=>r[k as keyof EcIntent]!==expected[k as keyof EcUpload]))throw new AccessError(409,'MANPOWER_EC_UPLOAD_CHANGED');
 if(!r.committed&&Date.parse(r.expiresAt)<=Date.now())throw new AccessError(409,'MANPOWER_EC_UPLOAD_EXPIRED');return r;
}
export function checkedEcSignedUploadUrl(value:unknown,path:string){let u:URL;try{if(typeof value!=='string')throw Error();u=new URL(value);}catch{throw new AccessError(503,'INVALID_MANPOWER_EC_URL');}if(u.origin!==takamolStorageOrigin()||u.protocol!=='https:'||u.pathname!==`/storage/v1/object/upload/sign/${bucket}/${path}`||u.username||u.password||u.hash||u.searchParams.size!==1||!u.searchParams.get('token')||u.searchParams.get('token')!.length>8192)throw new AccessError(503,'INVALID_MANPOWER_EC_URL');return u.toString();}
const immutable=['requestId','documentId','company','country','recordId','passportId','processingPassportId','passportNo','revision','actorId','name','mime','size','sha256','bucket','path'] as const;
function sameIntent(a:EcIntent,b:EcIntent){if(immutable.some(k=>a[k]!==b[k]))throw new AccessError(409,'MANPOWER_EC_UPLOAD_CHANGED');}
async function reserve(actor:MedicalPaymentActor,r:EcUpload){return checkedEcIntent(await manpowerCall(actor,'app_processing_ec_prepare',{p_country:r.country,p_request:r.requestId,p_record:r.recordId,p_passport:r.processingPassportId,p_revision:r.revision,p_name:r.name,p_mime:r.mime,p_size:r.size,p_sha256:r.sha256}),actor,r.country,r.requestId,r);}
async function context(actor:MedicalPaymentActor,country:string,id:string){return checkedEcIntent(await manpowerCall(actor,'app_processing_ec_context',{p_country:country,p_request:id}),actor,country,id);}
async function freshActor(actor:MedicalPaymentActor,request:Request){const fresh=await requireMedicalPaymentActor('alislah',request);if(fresh.user.id!==actor.user.id)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');return fresh;}
export async function validateEcBytes(bytes:Uint8Array,r:{size:number;sha256:string}){if(bytes.length!==r.size||createHash('sha256').update(bytes).digest('hex')!==r.sha256)throw new AccessError(409,'MANPOWER_EC_UPLOAD_CHANGED');try{await validateVisaPdfBytes(bytes,r.size);}catch{throw new AccessError(422,'INVALID_MANPOWER_EC_PDF');}}
export async function prepareEcUpload(actor:MedicalPaymentActor,request:Request){const i=await input(request),r=await reserve(actor,i),files=service().storage.from(bucket),exists=await files.exists(r.path),e=exists.error as {status?:number;statusCode?:string;originalError?:{status?:number}}|null;
 const missing=exists.data===false&&['400','404'].includes(String(e?.status??e?.statusCode??e?.originalError?.status));if(typeof exists.data!=='boolean'||exists.error&&!missing)throw new AccessError(503,'MANPOWER_EC_PREPARE_FAILED');let uploadUrl:string|null=null;
 if(!exists.data){if(r.committed)throw new AccessError(503,'MANPOWER_EC_DOCUMENT_UNAVAILABLE');const signed=await files.createSignedUploadUrl(r.path,{upsert:false});if(signed.error||!signed.data||signed.data.path!==r.path)throw new AccessError(503,'MANPOWER_EC_PREPARE_FAILED');uploadUrl=checkedEcSignedUploadUrl(signed.data.signedUrl,r.path);}
 const fresh=await freshActor(actor,request);sameIntent(r,await reserve(fresh,i));return{...i,documentId:r.documentId,uploadUrl,alreadyUploaded:exists.data,expiresAt:r.expiresAt};
}
export async function commitEcUpload(actor:MedicalPaymentActor,request:Request){const b=await readJson(request,1024);onlyKeys(b,['country','requestId']);const country=okalaCountry(b.country),id=ecId(b.requestId),r=await context(actor,country,id),admin=service(),file=await admin.storage.from(bucket).download(r.path);
 if(file.error||!file.data||file.data.size!==r.size)throw new AccessError(503,'MANPOWER_EC_UPLOAD_INCOMPLETE');const bytes=new Uint8Array(await file.data.arrayBuffer());await validateEcBytes(bytes,r);
 const fresh=await freshActor(actor,request);sameIntent(r,await context(fresh,country,id));const verified=await admin.rpc('app_processing_ec_verified',{p_request:id,p_actor:fresh.user.id,p_sha256:createHash('sha256').update(bytes).digest('hex'),p_size:bytes.length});if(verified.error||verified.data!==true)throw new AccessError(503,'MANPOWER_EC_UPLOAD_UNVERIFIED');
 const w=okalaWorkspace(await manpowerCall(fresh,'app_processing_ec_commit',{p_country:country,p_request:id}),country),row=w.manpower?.find(x=>x.id===r.recordId);
 // A retry of an older intent must not claim that it restored Done or replaced
 // the latest EC if someone has edited the row since the original commit.
 if(!row||row.passportId!==null||row.processingPassportId!==r.processingPassportId||row.status!=='Done'||row.revision!==r.revision+1||!row.ecDocument||row.ecDocument.id!==r.documentId)throw new AccessError(409,'MANPOWER_CHANGED');return w;
}
function checkedDocument(value:unknown,id:string,country:string){const r=value as EcDocument|null;if(!r||r.id!==id||r.company!=='alislah'||r.country!==country||!isUuid(r.recordId)||r.passportId!==null||!isUuid(r.processingPassportId)||typeof r.passportNo!=='string'||!r.passportNo||r.kind!=='ec'||!validName(r.name)||r.mime!=='application/pdf'||!validSize(r.size)||!validHash(r.sha256)||r.bucket!==bucket||r.path!==`alislah/processing/${r.recordId}/${id}`)throw new AccessError(503,'INVALID_MANPOWER_EC_DOCUMENT');return r;}
export async function openEcDocument(actor:MedicalPaymentActor,id:string,country:string,request:Request){const args={p_country:country,p_document:id},r=checkedDocument(await manpowerCall(actor,'app_processing_ec_document',args),id,country),file=await service().storage.from(bucket).download(r.path);if(file.error||!file.data||file.data.size!==r.size)throw new AccessError(503,'MANPOWER_EC_DOCUMENT_UNAVAILABLE');const bytes=new Uint8Array(await file.data.arrayBuffer());await validateEcBytes(bytes,r);const fresh=await freshActor(actor,request),again=checkedDocument(await manpowerCall(fresh,'app_processing_ec_document',args),id,country);if(Object.keys(r).some(k=>r[k as keyof EcDocument]!==again[k as keyof EcDocument]))throw new AccessError(409,'MANPOWER_EC_UPLOAD_CHANGED');return{bytes,name:r.name};}

export async function updateProcessingManpowerStatus(actor:MedicalPaymentActor,request:Request){
 const b=await readJson(request,2048);onlyKeys(b,['country','recordId','processingPassportId','revision','status']);
 const country=okalaCountry(b.country),recordId=ecId(b.recordId),passportId=ecId(b.processingPassportId),revision=positive(b.revision);
 if(b.status==='Done')throw new AccessError(400,'MANPOWER_EC_REQUIRED');
 if(typeof b.status!=='string'||!['Not Ready','Ready','Processing'].includes(b.status))throw new AccessError(400,'INVALID_MANPOWER_EC_INPUT');
 return okalaWorkspace(await manpowerCall(actor,'app_processing_manpower_status',{p_country:country,p_record:recordId,p_passport:passportId,p_revision:revision,p_status:b.status}),country);
}

export async function transferProcessingManpower(actor:MedicalPaymentActor,request:Request){
 const b=await readJson(request,2048);onlyKeys(b,['country','issuanceId','processingPassportId','memberId','revision']);
 const country=okalaCountry(b.country),issuanceId=ecId(b.issuanceId),passportId=ecId(b.processingPassportId),memberId=ecId(b.memberId),revision=positive(b.revision);
 return okalaWorkspace(await manpowerCall(actor,'app_processing_manpower_transfer',{p_country:country,p_issuance:issuanceId,p_passport:passportId,p_member:memberId,p_revision:revision}),country);
}
