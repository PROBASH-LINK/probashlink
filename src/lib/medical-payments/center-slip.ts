import 'server-only';
import {combineCenterSlip} from './center-slip-pdf';
import {createHash} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {isCompanyId} from '@/lib/companies/catalog';
import {companyBusinessService} from '@/lib/companies/business-service';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {medicalPaymentRpc,requireMedicalPaymentActor,type MedicalPaymentActor} from './server';
export const CENTER_SLIP_MAX_BYTES=5242880;
const mimes=['image/jpeg','image/png','image/webp','application/pdf'];
function metadata(value:unknown,actor:MedicalPaymentActor,passportId:number){
 const f=value as Record<string,unknown>|null;
 if(!f||actor.company!=='alislah'||f.company!==actor.company||f.passport_id!==passportId||!isUuid(f.id)||!isUuid(f.payment_id)||f.path!==`${actor.company}/${f.payment_id}/${f.id}`||typeof f.mime_type!=='string'||!mimes.includes(f.mime_type)||!Number.isSafeInteger(f.byte_size)||Number(f.byte_size)<1||Number(f.byte_size)>CENTER_SLIP_MAX_BYTES||f.original_path!==f.path+'-original'||typeof f.original_mime!=='string'||!mimes.includes(f.original_mime)||!Number.isSafeInteger(f.original_size)||Number(f.original_size)<1||Number(f.original_size)>4194304||typeof f.original_sha256!=='string'||!/^[a-f0-9]{64}$/.test(f.original_sha256)||typeof f.download_name!=='string'||!/^[A-Za-z0-9_-]+-PP-MC-Slip\.pdf$/.test(f.download_name)||typeof f.sha256!=='string'||!/^[a-f0-9]{64}$/.test(f.sha256))throw new AccessError(503,'INVALID_CENTER_SLIP_RESPONSE');
 return f as Record<string,unknown>&{id:string;payment_id:string;path:string;mime_type:string;byte_size:number;sha256:string;original_path:string;original_mime:string;original_size:number;original_sha256:string;download_name:string};
}
async function registeredPassport(actor:MedicalPaymentActor,passportId:number){
 const passport=await medicalPaymentRpc(actor,'app_medical_center_slip_passport',{p_company:actor.company,p_passport_id:passportId});
 if(!passport||passport.company!==actor.company||passport.passport_id!==passportId||passport.kind!=='passport'||typeof passport.path!=='string'||!/^alislah\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(passport.path)||!mimes.includes(passport.mime_type)||!Number.isSafeInteger(passport.byte_size)||passport.byte_size<1||passport.byte_size>CENTER_SLIP_MAX_BYTES||!/^[a-f0-9]{64}$/.test(passport.sha256))throw new AccessError(503,'INVALID_PASSPORT_ATTACHMENT');
 if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const source=await companyBusinessService(actor.company,false).storage.from('passport-reader-private').download(passport.path);
 if(source.error||!source.data)throw new AccessError(503,'PASSPORT_ATTACHMENT_UNAVAILABLE');
 const passportBytes=new Uint8Array(await source.data.arrayBuffer());
 if(passportBytes.length!==passport.byte_size||createHash('sha256').update(passportBytes).digest('hex')!==passport.sha256)throw new AccessError(409,'PASSPORT_ATTACHMENT_CHANGED');
 await validatePassportReaderBytes(passportBytes,{byte_size:passport.byte_size,mime_type:passport.mime_type});
 return {record:passport,bytes:passportBytes};
}
export async function uploadCenterSlip(actor:MedicalPaymentActor,passportId:number,requestId:string,file:File,request:Request,replace=false){
 if(replace&&!actor.master)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 if(actor.company!=='alislah'||!mimes.includes(file.type)||file.size<1||file.size>4194304)throw new AccessError(422,'INVALID_CENTER_SLIP');
 const original=new Uint8Array(await file.arrayBuffer());await validatePassportReaderBytes(original,{byte_size:file.size,mime_type:file.type});
 const {record:passport,bytes:passportBytes}=await registeredPassport(actor,passportId);
 const bytes=await combineCenterSlip({bytes:passportBytes,mime:passport.mime_type},{bytes:original,mime:file.type});
 const hash=createHash('sha256').update(bytes).digest('hex'),originalHash=createHash('sha256').update(original).digest('hex');
 const f=metadata(await medicalPaymentRpc(actor,replace?'app_medical_center_slip_revision_reserve':'app_medical_center_slip_reserve',{p_company:actor.company,p_passport_id:passportId,p_request_id:requestId,p_mime:'application/pdf',p_size:bytes.length,p_sha256:hash,p_original_mime:file.type,p_original_size:original.length,p_original_sha256:originalHash}),actor,passportId);
 if(f.actor_id!==actor.user.id||f.sha256!==hash||f.mime_type!=='application/pdf'||f.byte_size!==bytes.length||f.original_sha256!==originalHash||f.original_mime!==file.type||f.original_size!==original.length)throw new AccessError(409,'CENTER_SLIP_CHANGED');
 if(f.state!=='uploading')return medicalPaymentRpc(actor,'app_medical_center_slip_get',{p_company:actor.company,p_passport_id:passportId});
 const storage=companyBusinessService(actor.company,true).storage.from('medical-center-slips');
 // Keep both the exact center-issued original and the combined PP + MC PDF.
 for(const savedFile of [{path:f.original_path,data:original,mime:f.original_mime,size:f.original_size,hash:originalHash},{path:f.path,data:bytes,mime:f.mime_type,size:f.byte_size,hash}]){
  const uploaded=await storage.upload(savedFile.path,savedFile.data,{contentType:savedFile.mime,upsert:false});
  if(uploaded.error&&String(uploaded.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(uploaded.error.message))throw new AccessError(503,'CENTER_SLIP_UPLOAD_FAILED');
  const stored=await storage.download(savedFile.path);if(stored.error||!stored.data)throw new AccessError(503,'CENTER_SLIP_UPLOAD_INCOMPLETE');
  const checked=new Uint8Array(await stored.data.arrayBuffer());await validatePassportReaderBytes(checked,{byte_size:savedFile.size,mime_type:savedFile.mime});
  if(createHash('sha256').update(checked).digest('hex')!==savedFile.hash)throw new AccessError(409,'CENTER_SLIP_CHANGED');
 }
 const fresh=await requireMedicalPaymentActor(actor.company,request);if(fresh.user.id!==actor.user.id||(replace&&!fresh.master))throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 // Re-check record access before committing bytes verified with the private service.
 await medicalPaymentRpc(fresh,'app_medical_payment_get',{p_company:actor.company,p_passport_id:passportId});
 const latestPassport=await medicalPaymentRpc(fresh,'app_medical_center_slip_passport',{p_company:actor.company,p_passport_id:passportId});
 if(latestPassport?.id!==passport.id||latestPassport?.sha256!==passport.sha256)throw new AccessError(409,'PASSPORT_ATTACHMENT_CHANGED');
 if(fresh.company!==actor.company)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 const verified=await companyBusinessService(actor.company,true).rpc('app_medical_center_slip_verify',{p_id:f.id,p_actor:actor.user.id,p_sha256:hash,p_size:bytes.length,p_original_sha256:originalHash,p_original_size:original.length});
 if(verified.error||verified.data!==true)throw new AccessError(503,'CENTER_SLIP_UPLOAD_INCOMPLETE');
 return medicalPaymentRpc(fresh,'app_medical_center_slip_commit',{p_company:actor.company,p_id:f.id});
}
export async function readCenterSlip(actor:MedicalPaymentActor,passportId:number,kind:'combined'|'original'='combined'){
 const result=await medicalPaymentRpc(actor,'app_medical_center_slip_get',{p_company:actor.company,p_passport_id:passportId,p_file:true});
 if(!result){
  if(kind==='original')throw new AccessError(404,'CENTER_SLIP_NOT_FOUND');
  const passport=await registeredPassport(actor,passportId),ext=({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[passport.record.mime_type as string]??'bin');
  return {bytes:passport.bytes,mime:passport.record.mime_type as string,filename:`Passport-${passportId}.${ext}`};
 }
 const f=metadata(result,actor,passportId);
 if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const stored=await companyBusinessService(actor.company,false).storage.from('medical-center-slips').download(kind==='original'?f.original_path:f.path);if(stored.error||!stored.data)throw new AccessError(404,'CENTER_SLIP_NOT_FOUND');
 const bytes=new Uint8Array(await stored.data.arrayBuffer()),mime=kind==='original'?f.original_mime:f.mime_type;await validatePassportReaderBytes(bytes,{byte_size:kind==='original'?f.original_size:f.byte_size,mime_type:mime});
 if(createHash('sha256').update(bytes).digest('hex')!==(kind==='original'?f.original_sha256:f.sha256))throw new AccessError(409,'CENTER_SLIP_CHANGED');return {bytes,mime,filename:kind==='combined'?f.download_name:'medical-center-original.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[mime]??'bin')};
}
