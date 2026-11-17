import 'server-only';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isUuid} from '@/lib/security/policy';
import {isCompanyId} from '@/lib/companies/catalog';
import {medicalWorkerStore} from './server';
import {deviceEnvelope,record,verifyDeviceEnvelope} from './device-protocol';
import {validMedicalClaim,validMedicalReceipt} from './validation';
import {verifiedLookup} from './worker';

function fail(error:{code?:string;message?:string}|null):never {
 const status=error?.code==='42501'?403:error?.code==='22023'?400:error?.code==='PT409'||error?.code==='23505'?409:503;
 throw new AccessError(status,/^MEDICAL_[A-Z_]{3,80}$/.test(error?.message??'')?error!.message!:'MEDICAL_BROWSER_UNAVAILABLE');
}
export function validDeviceState(value:unknown):boolean {
 return record(value)&&value.runtime==='local_chrome'&&Array.isArray(value.devices)&&value.devices.length<=20&&value.devices.every(d=>record(d)&&isUuid(d.id)&&typeof d.connected==='boolean'&&typeof d.revoked==='boolean'&&(d.lastSeenAt===null||typeof d.lastSeenAt==='string'&&Number.isFinite(Date.parse(d.lastSeenAt))));
}
export async function medicalDeviceAccess(request:Request) {
 const actor=await requireMasterOwner(request);
 let posterDevice:string|null=null;
 const writable=()=>{if(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(403,'PREVIEW_READ_ONLY');};
 const call=async(operation:string,data:Record<string,unknown>={})=>{
  const result=await actor.supabase.rpc('app_medical_browser',{p_operation:operation,p_data:data});
  if(result.error)fail(result.error);return result.data as unknown;
 };
 const state=async()=>{const value=await call('state');if(!validDeviceState(value))throw new AccessError(503,'MEDICAL_RESPONSE_NOT_VERIFIED');return value;};
 return {
  state,
  async sendPosters(){
   if(!posterDevice)return;
   try{
    const {sendPendingMedicalPoster,logMedicalPosterFailure}=await import('../medical-posters/server');
    await sendPendingMedicalPoster(actor,posterDevice).catch(logMedicalPosterFailure);
   }catch{console.error('[medical-poster]','MEDICAL_POSTER_RETRY_REQUIRED');}
  },
  async revoke(deviceId:unknown){writable();if(!isUuid(deviceId))throw new AccessError(400,'MEDICAL_INVALID_INPUT');const value=await call('revoke',{deviceId});if(!validDeviceState(value))throw new AccessError(503,'MEDICAL_RESPONSE_NOT_VERIFIED');return value;},
  async exchange(input:unknown){
   writable();if(!deviceEnvelope(input))throw new AccessError(400,'MEDICAL_DEVICE_ENVELOPE_INVALID');
   const envelope=input;
   const key=envelope.operation==='pair'?envelope.payload.publicKey:await call('key',{deviceId:envelope.deviceId}).then(v=>record(v)&&v.deviceId===envelope.deviceId?v.publicKey:null);
   if(!verifyDeviceEnvelope(envelope,key))throw new AccessError(403,'MEDICAL_DEVICE_SIGNATURE_INVALID');
   if(envelope.operation==='pair'||envelope.operation==='presence'){
    const value=await call(envelope.operation,{deviceId:envelope.deviceId,nonce:envelope.nonce,...(envelope.operation==='pair'?{publicKey:key}:{})});
    if(!validDeviceState(value))throw new AccessError(503,'MEDICAL_RESPONSE_NOT_VERIFIED');posterDevice=envelope.deviceId;return value;
   }
   const payload=envelope.payload;
   if(envelope.operation==='complete'){
    if(Object.keys(payload).some(k=>!['jobId','claimId','outcome','reason','observation'].includes(k))||!isUuid(payload.jobId)||!isUuid(payload.claimId))throw new AccessError(400,'MEDICAL_INVALID_INPUT');
    const o=record(payload.observation)?payload.observation:null;
    // The database binds identity, company, device and lease to the immutable
    // claim. This check validates shape/freshness/hash before privileged SQL.
    if(!verifiedLookup({outcome:payload.outcome,reason:payload.reason,...(o?{observation:o}:{})},{passportNumber:String(o?.passportNumber??''),nationality:'Bangladeshi'},Date.now(),false))throw new AccessError(400,'MEDICAL_OBSERVATION_NOT_VERIFIED');
   }
   const result=await medicalWorkerStore().rpc('app_medical_browser_worker',{p_device:envelope.deviceId,p_operation:envelope.operation,p_nonce:envelope.nonce,p_data:payload});
   if(result.error)fail(result.error);const value:unknown=result.data;
   if(envelope.operation==='claim'){
    if(!record(value)||!Object.hasOwn(value,'job')||(value.job!==null&&!validMedicalClaim(value.job)))throw new AccessError(503,'MEDICAL_CLAIM_NOT_VERIFIED');
   }else{
    if(!record(value)||value.jobId!==payload.jobId)throw new AccessError(503,'MEDICAL_COMPLETION_NOT_VERIFIED');
    if(value.status==='saved'||value.status==='already_saved'){
     if(!isCompanyId(value.company)||!validMedicalReceipt(value,value.company,String(payload.jobId))||payload.outcome!=='FIT'||value.passportNumber!==(payload.observation as Record<string,unknown>)?.passportNumber)throw new AccessError(503,'MEDICAL_COMPLETION_NOT_VERIFIED');
    }else if(!['not_fit','not_found','blocked','failed','conflict'].includes(String(value.status)))throw new AccessError(503,'MEDICAL_COMPLETION_NOT_VERIFIED');
   }
   posterDevice=envelope.deviceId;return value;
  },
 };
}
