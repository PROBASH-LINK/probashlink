import 'server-only';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {validateFingerScheduleBytes,FINGER_SCHEDULE_MAX_BYTES} from './finger-validation';
import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';
import {fingerScheduleTemplateReady} from '@/lib/takamol/finger-template';
import {fingerNoticeStates, type MofaPassenger, type FingerNoticeState} from './model';
import {manualMofaEnabled,mofaPassengerRpc} from './manual';
import {mofaCall, mofaCountry, mofaResponse, type MofaActor} from './server';
const maxBytes = FINGER_SCHEDULE_MAX_BYTES;
const bucket = 'takamol-documents';
function service(manual=false) {
  const origin = takamolStorageOrigin();
  if ((manual?!manualMofaEnabled():process.env.TAKAMOL_DOCUMENT_UPLOAD_ENABLED !== 'true') || process.env.NEXT_PUBLIC_SUPABASE_URL !== origin || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new AccessError(503, 'FINGER_UPLOAD_NOT_CONFIGURED');
  return createClient(origin, process.env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
}
export function fingerDate(value:unknown):string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) throw new AccessError(400, 'INVALID_FINGER_DATE');
  const date = new Date(value+'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) throw new AccessError(400, 'INVALID_FINGER_DATE');
  return value;
}
export async function mofaFingerResponse(actor:MofaActor, base:MofaPassenger, supplied?:unknown):Promise<MofaPassenger> {
  const state = supplied ?? await mofaCall(actor,base.manualMofa?'app_mofa_manual_finger_state':'app_mofa_finger_state',{p_id:base.workflowId,p_country:base.country});
  if (!state || state.workflowId !== base.workflowId || state.passportId !== base.passportId || state.country !== base.country || typeof state.canUploadFingerSchedule !== 'boolean') throw new AccessError(503,'INVALID_FINGER_RESPONSE');
  if (state.canUploadFingerSchedule && (!actor.master || (!base.takamolCompleted&&!base.manualMofa) || state.fingerSchedule !== null)) throw new AccessError(503,'INVALID_FINGER_RESPONSE');
  const s=state.fingerSchedule;
  if(s===null)return {...base,canUploadFingerSchedule:state.canUploadFingerSchedule,fingerSchedule:null};
  if (!s || !isUuid(s.documentId) || typeof s.uploadedAt !== 'string' || !Number.isFinite(Date.parse(s.uploadedAt)) || !s.notifications || !['passenger','staff'].every(k=>fingerNoticeStates.includes(s.notifications[k]))) throw new AccessError(503,'INVALID_FINGER_RESPONSE');
  try {fingerDate(s.date);} catch {throw new AccessError(503,'INVALID_FINGER_RESPONSE');}
  const notice=(v:FingerNoticeState):FingerNoticeState=>v==='queued'&&!fingerScheduleTemplateReady()?'template_pending':v;
  return {...base,canUploadFingerSchedule:false,fingerSchedule:{date:s.date,uploadedAt:s.uploadedAt,documentUrl:`/api/mofa-passengers/${base.workflowId}/finger-schedule/document?country=${encodeURIComponent(base.country)}`,notifications:{passenger:notice(s.notifications.passenger),staff:notice(s.notifications.staff)}}};
}
type FingerUploadInput = {country:string;requestId:string;fingerDate:string;mime:'application/pdf';size:number;sha256:string};
async function input(request:Request):Promise<FingerUploadInput>{
  const body=await readJson(request,2048);
  if(Object.keys(body).length!==6||Object.keys(body).some(k=>!['country','requestId','fingerDate','mime','size','sha256'].includes(k)))throw new AccessError(400,'INVALID_FINGER_UPLOAD');
  const country=mofaCountry(body.country),date=fingerDate(body.fingerDate);
  if(!isUuid(body.requestId)||body.mime!=='application/pdf'||!Number.isSafeInteger(body.size)||Number(body.size)<1||Number(body.size)>maxBytes||typeof body.sha256!=='string'||!/^[a-f0-9]{64}$/.test(body.sha256))throw new AccessError(400,'INVALID_FINGER_UPLOAD');
  return {country,requestId:body.requestId,fingerDate:date,mime:'application/pdf',size:Number(body.size),sha256:body.sha256};
}
function reserveArgs(id:number,i:FingerUploadInput){return {p_id:id,p_country:i.country,p_request:i.requestId,p_date:i.fingerDate,p_mime:i.mime,p_size:i.size,p_sha256:i.sha256};}
async function manualOwner(actor:MofaActor,id:number,country:string){
  if(!manualMofaEnabled())return null;
  const base=mofaResponse(await mofaCall(actor,mofaPassengerRpc(),{p_id:id,p_country:country}),id,country);
  return base.manualMofa?base:null;
}
async function reserve(actor:MofaActor,id:number,i:FingerUploadInput){
  const mode=await manualOwner(actor,id,i.country);
  const r=await mofaCall(actor,mode?'app_mofa_manual_finger_reserve':'app_mofa_finger_reserve',reserveArgs(id,i));
  const owner=mode?mode.fingerOwnerId:r?.job_id,storageBucket=mode?'mofa-finger-documents':bucket;
  if(!r||r.id!==i.requestId||r.workflow_id!==id||r.country!==i.country||r.actor_id!==actor.user.id||!isUuid(owner)||mode&&(r.context_id!==owner||r.passport_id!==mode.passportId||(r.job_id??null)!==mode.jobId)||!Number.isSafeInteger(r.passport_id)||r.passport_id<1||r.finger_date!==i.fingerDate||r.mime!==i.mime||r.byte_size!==i.size||r.sha256!==i.sha256||r.path!==`alislah/${owner}/${i.requestId}`||typeof r.expires_at!=='string'||!Number.isFinite(Date.parse(r.expires_at)))throw new AccessError(503,'INVALID_FINGER_RESERVATION');
  return {...r,owner_id:owner,storage_bucket:storageBucket,manual:!!mode};
}
function signedUrl(value:unknown,path:string,upload:boolean,storageBucket:string=bucket):string{
  if(typeof value!=='string')throw new AccessError(503,'INVALID_FINGER_SIGNED_URL');
  let u:URL;try{u=new URL(value);}catch{throw new AccessError(503,'INVALID_FINGER_SIGNED_URL');}
  const expected=`/storage/v1/object/${upload?'upload/sign':'sign'}/${storageBucket}/${path}`;
  if(u.origin!==takamolStorageOrigin()||u.protocol!=='https:'||u.pathname!==expected||u.username||u.password||u.hash||!u.searchParams.get('token')||[...u.searchParams.keys()].some(k=>k!=='token'&&(!(!upload&&k==='download')))||u.searchParams.getAll('token').length!==1)throw new AccessError(503,'INVALID_FINGER_SIGNED_URL');
  return u.toString();
}
export async function prepareFingerSchedule(actor:MofaActor,id:number,request:Request){
  if(!actor.master)throw new AccessError(403,'MASTER_ACCESS_DENIED');
  const i=await input(request),r=await reserve(actor,id,i);
  let uploadUrl:string|null=null;
  const files=service(r.manual).storage.from(r.storage_bucket);
  const exists=await files.exists(r.path);
  const existenceError=exists.error as {status?:number;statusCode?:string;originalError?:{status?:number}}|null;
  const missing=exists.data===false&&['400','404'].includes(String(existenceError?.status??existenceError?.statusCode??existenceError?.originalError?.status));
  if(typeof exists.data!=='boolean'||exists.error&&!missing)throw new AccessError(503,'FINGER_UPLOAD_PREPARE_FAILED');
  // Existence is only a retry hint. Finalize always validates the bytes, hash,
  // PDF content and current access before committing or enqueueing messages.
  const alreadyUploaded=exists.data;
  if(!alreadyUploaded){
    const signed=await files.createSignedUploadUrl(r.path,{upsert:false});
    if(signed.error||!signed.data||signed.data.path!==r.path)throw new AccessError(503,'FINGER_UPLOAD_PREPARE_FAILED');
    uploadUrl=signedUrl(signed.data.signedUrl,r.path,true,r.storage_bucket);
  }
  // Issue no upload capability after the initiating session has been revoked.
  const fresh=await requireMedicalPaymentActor('alislah',request);
  if(!fresh.master||fresh.user.id!==actor.user.id)throw new AccessError(403,'MASTER_ACCESS_DENIED');
  const again=await reserve(fresh,id,i);
  if(again.owner_id!==r.owner_id||again.storage_bucket!==r.storage_bucket||again.job_id!==r.job_id||again.passport_id!==r.passport_id)throw new AccessError(409,'FINGER_UPLOAD_CHANGED');
  return {...(r.manual?{manualMofa:true,fingerOwnerId:r.owner_id,fingerStorageBucket:r.storage_bucket}:{}),workflowId:id,passportId:r.passport_id,jobId:r.job_id??null,country:i.country,requestId:i.requestId,fingerDate:i.fingerDate,size:i.size,sha256:i.sha256,uploadUrl,alreadyUploaded,expiresAt:r.expires_at};
}
export async function uploadFingerSchedule(actor:MofaActor,id:number,request:Request):Promise<MofaPassenger>{
  if(!actor.master)throw new AccessError(403,'MASTER_ACCESS_DENIED');
  const i=await input(request),r=await reserve(actor,id,i),admin=service(r.manual);
  const stored=await admin.storage.from(r.storage_bucket).download(r.path);
  if(stored.error||!stored.data||stored.data.size!==i.size)throw new AccessError(503,'FINGER_UPLOAD_INCOMPLETE');
  const bytes=new Uint8Array(await stored.data.arrayBuffer());
  if(createHash('sha256').update(bytes).digest('hex')!==i.sha256)throw new AccessError(409,'FINGER_UPLOAD_CHANGED');
  await validateFingerScheduleBytes(bytes,i.size);
  const fresh=await requireMedicalPaymentActor('alislah',request);
  if(!fresh.master||fresh.user.id!==actor.user.id)throw new AccessError(403,'MASTER_ACCESS_DENIED');
  const again=await reserve(fresh,id,i);
  if(again.owner_id!==r.owner_id||again.storage_bucket!==r.storage_bucket||again.job_id!==r.job_id||again.passport_id!==r.passport_id)throw new AccessError(409,'FINGER_UPLOAD_CHANGED');
  const verified=await admin.rpc(r.manual?'app_mofa_manual_finger_verified':'app_mofa_finger_verified',{p_upload:i.requestId,p_actor:actor.user.id,p_sha256:i.sha256,p_size:i.size});
  if(verified.error||verified.data!==true)throw new AccessError(503,'FINGER_UPLOAD_INCOMPLETE');
  const state=await mofaCall(fresh,r.manual?'app_mofa_manual_finger_commit':'app_mofa_finger_commit',{p_id:id,p_country:i.country,p_request:i.requestId});
  const base=mofaResponse(await mofaCall(fresh,mofaPassengerRpc(),{p_id:id,p_country:i.country}),id,i.country);
  return mofaFingerResponse(fresh,base,state);
}
export async function loadFingerDocument(actor:MofaActor,id:number,country:string,request:Request,download:boolean){
  const mode=await manualOwner(actor,id,country),rpc=mode?'app_mofa_manual_finger_document':'app_mofa_finger_document';
  const args={p_id:id,p_country:country},d=await mofaCall(actor,rpc,args),owner=mode?mode.fingerOwnerId:d?.jobId,storageBucket=mode?'mofa-finger-documents':bucket;
  if(!d||d.workflowId!==id||d.country!==country||d.company!=='alislah'||!isUuid(d.id)||!isUuid(owner)||!!mode&&(d.contextId!==owner||d.passportId!==mode.passportId||d.jobId!==mode.jobId)||!Number.isSafeInteger(d.passportId)||d.passportId<1||d.bucket!==storageBucket||d.path!==`alislah/${owner}/${d.id}`||d.kind!=='finger_schedule'||d.mime!=='application/pdf'||!Number.isSafeInteger(d.size)||d.size<1||d.size>maxBytes||!/^[a-f0-9]{64}$/.test(d.sha256))throw new AccessError(503,'INVALID_FINGER_DOCUMENT');
  const files=service(!!mode).storage.from(storageBucket),stored=await files.download(d.path);
  if(stored.error||!stored.data||stored.data.size!==d.size)throw new AccessError(503,'FINGER_DOCUMENT_UNAVAILABLE');
  const bytes=new Uint8Array(await stored.data.arrayBuffer());
  if(createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw new AccessError(409,'FINGER_UPLOAD_CHANGED');
  await validateFingerScheduleBytes(bytes,d.size);
  const fresh=await requireMedicalPaymentActor('alislah',request);
  if(fresh.user.id!==actor.user.id)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
  const again=await mofaCall(fresh,rpc,args);
  if(!again||['workflowId','passportId','country','company','id','jobId','contextId','bucket','kind','path','mime','size','sha256'].some(k=>again[k]!==d[k]))throw new AccessError(409,'FINGER_UPLOAD_CHANGED');
  const signed=await files.createSignedUrl(d.path,60,download?{download:'finger-schedule.pdf'}:undefined);
  if(signed.error||!signed.data)throw new AccessError(503,'FINGER_DOCUMENT_UNAVAILABLE');
  return signedUrl(signed.data.signedUrl,d.path,false,storageBucket);
}
