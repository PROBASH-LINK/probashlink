import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {medicalEntryMode,medicalEntryFailure} from '@/lib/passport-reader/medical-entry';
import {parsePassportRegistrationFields} from '@/lib/passport-reader/registration-model';
import {medicalPaymentConfiguration,medicalPaymentFailure} from '@/lib/medical-payments/server';
import {loadPassportReaderFile,requirePassportReaderActor} from '@/lib/passport-reader/server';
import {localPassportStore,passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';
export const runtime='nodejs';
export const maxDuration=120;
export async function POST(request:Request){try{
 const body=await readJson(request,16000);
 if(Object.keys(body).some(k=>!['company','requestId','passportRef','photoRef','extractionId','fields','input','medicalMode'].includes(k))||!isUuid(body.requestId)||!isUuid(body.passportRef)||!isUuid(body.photoRef)||body.passportRef===body.photoRef||!body.input||typeof body.input!=='object'||Array.isArray(body.input))throw new AccessError(400,'INVALID_PASSPORT');
 // Local preview: the registration is kept in the disposable local store; no RPC, no hosted passport_list row.
 if(passportReaderLocalPreview(request.headers.get('host')))return Response.json(localPassportStore().register(body),{headers:privateHeaders});
 const actor=await requirePassportReaderActor(body.company,request);
 const mode=medicalEntryMode(body.medicalMode,actor.company);
 const entryFlow=actor.company==='alislah';
 if(mode==='already_completed'&&!['0','0.0','0.00'].includes(String((body.input as Record<string,unknown>).medical_fee??'')))throw new AccessError(400,'INVALID_MEDICAL_ENTRY_MODE');
 if(actor.role==='Staff'){
  const input=body.input as Record<string,unknown>;
  if(actor.company!=='alislah'||!actor.staffId||!actor.staffName||typeof input.staff!=='string'||input.staff.trim().toLowerCase()!==actor.staffName.trim().toLowerCase()||(input.staffId!==undefined&&String(input.staffId)!==actor.staffId))throw new AccessError(403,'STAFF_OWN_ASSIGNMENT_REQUIRED');
  body.input={...input,staff:actor.staffName,staffId:actor.staffId};
 }
 let fields;try{fields=parsePassportRegistrationFields(body.fields);}catch{throw new AccessError(400,'INVALID_PASSPORT_DETAILS');}
 // Check a completed idempotent request before file loading (saved files are no longer drafts).
 const existing=await actor.supabase.rpc(entryFlow?'app_medical_entry_saved':'app_passport_reader_saved',{p_company:actor.company,p_request_id:body.requestId,p_passport_ref:body.passportRef,p_photo_ref:body.photoRef,p_fields:fields,p_input:body.input,...(entryFlow?{p_medical_mode:mode}:{})});
 if(existing.error)medicalEntryFailure(existing.error);if(existing.data)return Response.json(existing.data,{headers:privateHeaders});
 await Promise.all([loadPassportReaderFile(actor,actor.company,body.passportRef,'passport'),loadPassportReaderFile(actor,actor.company,body.photoRef,'photo')]);
 const medicalFlow=medicalPaymentConfiguration(actor.company).enabled;
 if(entryFlow&&mode==='new'&&!medicalFlow)throw new AccessError(409,'MEDICAL_PAYMENT_NOT_CONFIGURED');
 const {data,error}=await actor.supabase.rpc(entryFlow?'app_medical_entry_register':medicalFlow?'app_medical_payment_register':'app_passport_reader_register',{p_company:actor.company,p_request_id:body.requestId,p_passport_ref:body.passportRef,p_photo_ref:body.photoRef,p_fields:fields,p_input:body.input,...(entryFlow?{p_medical_mode:mode}:{})});
 if(error){if(medicalFlow&&['MEDICAL_PAYMENT_REGISTRATION_REQUIRED','INVALID_MEDICAL_FEE','MEDICAL_PAYMENT_NOT_CONFIGURED'].includes(error.message))medicalPaymentFailure(error);medicalEntryFailure(error);}
 return Response.json(data,{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
