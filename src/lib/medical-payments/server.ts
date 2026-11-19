import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError,requirePermission} from '@/lib/security/access';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {isUuid} from '@/lib/security/policy';
import {companyBusinessService} from '@/lib/companies/business-service';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {PASSPORT_READER_MAX_BYTES} from '@/lib/passport-reader/registration-model';
import type {MedicalPaymentDocumentData} from './pdf';
import {MEDICAL_PROOF_BUCKET,MEDICAL_PROOF_MAX_BYTES,MEDICAL_PROOF_MIMES,paymentReference,type MedicalPayment,type MedicalPaymentConfiguration} from './model';
import {medicalDocumentBrand} from './document-brand';
import {assignedMedicalCenter} from './assigned-center';
import {PRIME_MEDICAL_CLINIC} from './centers';

// Configuration availability/default only; document generation reads the immutable assignment below.
const clinic=PRIME_MEDICAL_CLINIC;
export function medicalPaymentConfiguration(company:CompanyId):MedicalPaymentConfiguration {
 return company==='alislah'?{enabled:true,qrImageUrl:'/payment-assets/alislah-bangla-qr.png',qrDocumentUrl:'/payment-assets/alislah-bangla-qr.pdf',merchantName:'AL ISLAH INTERNATIONAL',clinic}:{enabled:false,qrImageUrl:null,qrDocumentUrl:null,merchantName:null,clinic:null};
}
export function medicalPaymentFailure(error:{code?:string;message?:string}):never{
 const known=['COMPLETED_PAYMENT_REQUIRED','CENTER_SLIP_ALREADY_EXISTS','CENTER_SLIP_RATE_LIMITED','CENTER_SLIP_NOT_FOUND','INVALID_CENTER_SLIP','PASSPORT_ATTACHMENT_MISSING','CENTER_SLIP_NOT_VERIFIED','INVALID_COMPANY','INVALID_PAYMENT_STATE','INVALID_PAYMENT_INPUT','INVALID_MEDICAL_FEE','INVALID_PAYMENT_PROOF','INVALID_DOCUMENT_KIND','PASSPORT_NOT_FOUND','PASSPORT_READER_REGISTRATION_REQUIRED','MEDICAL_PAYMENT_REGISTRATION_REQUIRED','MEDICAL_ALREADY_COMPLETED','MEDICAL_PAYMENT_ACCESS_DENIED','MASTER_ACCESS_DENIED','MEDICAL_PAYMENT_NOT_CONFIGURED','MEDICAL_PAYMENT_NOT_FOUND','REQUEST_CONFLICT','PAYMENT_ALREADY_SUBMITTED','PAYMENT_UPLOAD_RATE_LIMITED','PAYMENT_PROOF_CHANGED','VERIFIED_SCREENSHOT_REQUIRED','PAYMENT_EVIDENCE_ALREADY_USED','PAYMENT_STATE_CHANGED','DOCUMENT_NOT_READY','PAYMENT_FILE_NOT_FOUND','MEDICAL_PAYMENT_BINDING_IMMUTABLE'];
 const message=known.includes(error.message??'')?error.message!:'MEDICAL_PAYMENT_UNAVAILABLE';
 throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'?400:error.code==='P0429'?429:503,message);
}
export async function requireMedicalPaymentActor(company:unknown,request:Request){
 if(company!=='all'&&!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 if(!['GET','HEAD'].includes(request.method)&&(previewRuntime(process.env)||(await authConfiguration()).preview))throw new AccessError(403,'PREVIEW_READ_ONLY');
 let actor:{supabase:Awaited<ReturnType<typeof requirePermission>>['supabase'];user:Awaited<ReturnType<typeof requirePermission>>['user']};
 if(company==='all')actor=await requireMasterOwner(request);
 else if(company==='alislah')actor=await requirePermission('portal.management',request);
 else {
  const membership=await requireCompanyAccess(company,request);
  const {client}=await companyBusinessData(membership,request);
  actor={user:membership.user,supabase:client};
 }
 const {data,error}=await actor.supabase.rpc('app_medical_payment_context',{p_company:company});
 if(error)medicalPaymentFailure(error);
 if(!data||data.company!==company||typeof data.master!=='boolean'||(company==='all'&&!data.master))throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 if(data.master&&company!=='all'&&company!=='alislah'){
  const master=await requireMasterOwner(request);
  if(master.user.id!==actor.user.id)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 }
 return {...actor,company,master:data.master as boolean,appearanceRole:['Admin','HR','Staff','Operations'].includes(data.role)?String(data.role):undefined};
}
export type MedicalPaymentActor=Awaited<ReturnType<typeof requireMedicalPaymentActor>>;
export async function medicalPaymentRpc(actor:MedicalPaymentActor,name:string,args:Record<string,unknown>={}){
 const {data,error}=await actor.supabase.rpc(name,args);if(error)medicalPaymentFailure(error);return data;
}
export function medicalPaymentId(value:unknown):string{if(!isUuid(value))throw new AccessError(400,'INVALID_PAYMENT_INPUT');return value;}
export function medicalPassportId(value:unknown):number{const n=typeof value==='string'&&/^[1-9][0-9]*$/.test(value)?Number(value):value;if(typeof n!=='number'||!Number.isSafeInteger(n)||n<1)throw new AccessError(400,'INVALID_PAYMENT_INPUT');return n;}
export function validatePayment(value:unknown,company:CompanyId):MedicalPayment{
 const p=value as MedicalPayment|null;
 if(!p||p.company!==company||!isUuid(p.id)||!Number.isSafeInteger(p.passportId)||p.passportId<1||!Number.isSafeInteger(p.amountMinor)||p.amountMinor<1||p.amountMinor>100000000||p.currency!=='BDT'||!['awaiting_proof','pending','completed'].includes(p.state)||!Number.isSafeInteger(p.revision)||p.revision<1)throw new AccessError(503,'INVALID_PAYMENT_RESPONSE');
 return p;
}
export async function getMedicalPayment(actor:MedicalPaymentActor,options:{paymentId?:string;passportId?:number}):Promise<MedicalPayment|null>{
 if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const data=await medicalPaymentRpc(actor,'app_medical_payment_get',{p_company:actor.company,p_payment_id:options.paymentId??null,p_passport_id:options.passportId??null});
 return data===null?null:validatePayment(data,actor.company);
}
export async function validateMedicalProof(bytes:Uint8Array,mime:string,size:number){
 if(!MEDICAL_PROOF_MIMES.includes(mime as typeof MEDICAL_PROOF_MIMES[number])||bytes.length!==size||size<1||size>MEDICAL_PROOF_MAX_BYTES)throw new AccessError(422,'INVALID_PAYMENT_PROOF');
 try{
  const sharp=(await import('sharp')).default,image=sharp(bytes,{limitInputPixels:16000000,failOn:'error'}),meta=await image.metadata();
  const expected=mime==='image/jpeg'?'jpeg':mime==='image/png'?'png':'webp';
  if(meta.format!==expected||!meta.width||!meta.height||meta.width>8192||meta.height>8192||(meta.pages&&meta.pages!==1))throw Error();
  await image.raw().toBuffer();
 }catch{throw new AccessError(422,'INVALID_PAYMENT_PROOF');}
}
export async function submitMedicalProof(actor:MedicalPaymentActor,input:{paymentId:string;requestId:string;reference:unknown;file:File;language?:'bn'|'en'},request:Request){
 if(!isCompanyId(actor.company)||!medicalPaymentConfiguration(actor.company).enabled)throw new AccessError(409,'MEDICAL_PAYMENT_NOT_CONFIGURED');
 let reference:string;try{reference=paymentReference(input.reference);}catch{throw new AccessError(400,'INVALID_PAYMENT_REFERENCE');}
 const bytes=new Uint8Array(await input.file.arrayBuffer());await validateMedicalProof(bytes,input.file.type,input.file.size);
 const sha256=createHash('sha256').update(bytes).digest('hex');
 const proof=await medicalPaymentRpc(actor,'app_medical_payment_proof_reserve',{p_company:actor.company,p_payment_id:input.paymentId,p_request_id:input.requestId,p_reference:reference,p_mime:input.file.type,p_size:bytes.length,p_sha256:sha256});
 if(!proof||!isUuid(proof.id)||proof.company!==actor.company||proof.actor_id!==actor.user.id||proof.payment_id!==input.paymentId||proof.request_id!==input.requestId||proof.path!==`${actor.company}/${input.paymentId}/${proof.id}`||proof.sha256!==sha256||proof.byte_size!==bytes.length||proof.mime_type!==input.file.type||proof.reference!==reference)throw new AccessError(503,'INVALID_PROOF_RESPONSE');
 const service=companyBusinessService(actor.company,true),storage=service.storage.from(MEDICAL_PROOF_BUCKET);
 const upload=await storage.upload(proof.path,bytes,{contentType:input.file.type,upsert:false});
 // Every retry verifies the already stored immutable bytes, never overwrites evidence.
 if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw new AccessError(503,'PAYMENT_PROOF_UPLOAD_FAILED');
 const stored=await storage.download(proof.path);if(stored.error||!stored.data)throw new AccessError(503,'PAYMENT_PROOF_UPLOAD_INCOMPLETE');
 const checked=new Uint8Array(await stored.data.arrayBuffer());await validateMedicalProof(checked,input.file.type,bytes.length);
 if(createHash('sha256').update(checked).digest('hex')!==sha256)throw new AccessError(409,'PAYMENT_PROOF_CHANGED');
 // Re-authorize after the upload round trip, before either verification or submission.
 const fresh=await requireMedicalPaymentActor(actor.company,request);if(fresh.user.id!==actor.user.id)throw new AccessError(403,'MEDICAL_PAYMENT_ACCESS_DENIED');
 const current=await getMedicalPayment(fresh,{paymentId:input.paymentId});if(!current)throw new AccessError(404,'MEDICAL_PAYMENT_NOT_FOUND');
 const verified=await service.rpc('app_medical_payment_proof_verify',{p_proof_id:proof.id,p_actor:actor.user.id,p_sha256:sha256,p_size:bytes.length});
 if(verified.error)medicalPaymentFailure(verified.error);if(verified.data!==true)throw new AccessError(503,'PAYMENT_PROOF_UPLOAD_INCOMPLETE');
 return validatePayment(await medicalPaymentRpc(fresh,'app_medical_payment_submit_localized',{p_company:actor.company,p_payment_id:input.paymentId,p_proof_id:proof.id,p_language:input.language??'bn'}),actor.company);
}
export async function medicalPaymentFile(actor:MedicalPaymentActor,id:string,kind:'photo'|'proof'){
 if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const file=await medicalPaymentRpc(actor,'app_medical_payment_file',{p_company:actor.company,p_payment_id:medicalPaymentId(id),p_kind:kind});
 if(!file||file.bucket!==(kind==='proof'?MEDICAL_PROOF_BUCKET:'passport-reader-private')||typeof file.path!=='string'||!file.path.startsWith(`${actor.company}/`)||file.path.split('/').length!==3||!file.path.split('/').slice(1).every(isUuid)||!MEDICAL_PROOF_MIMES.includes(file.mimeType)||!Number.isSafeInteger(file.byteSize)||file.byteSize<1||file.byteSize>(kind==='proof'?MEDICAL_PROOF_MAX_BYTES:PASSPORT_READER_MAX_BYTES)||typeof file.sha256!=='string'||!/^[a-f0-9]{64}$/.test(file.sha256))throw new AccessError(404,'PAYMENT_FILE_NOT_FOUND');
 if(kind==='proof'&&!file.path.startsWith(`${actor.company}/${id}/`))throw new AccessError(404,'PAYMENT_FILE_NOT_FOUND');
 const stored=await companyBusinessService(actor.company,false).storage.from(file.bucket).download(file.path);if(stored.error||!stored.data)throw new AccessError(404,'PAYMENT_FILE_NOT_FOUND');
 const bytes=new Uint8Array(await stored.data.arrayBuffer());if(kind==='proof')await validateMedicalProof(bytes,file.mimeType,file.byteSize);else await validatePassportReaderBytes(bytes,{mime_type:file.mimeType,byte_size:file.byteSize});
 if(createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw new AccessError(409,'PAYMENT_PROOF_CHANGED');
 return {bytes,mimeType:file.mimeType as string};
}
export async function medicalPaymentDocumentData(actor:MedicalPaymentActor,id:string,kind:'slip'|'receipt',language:'bn'|'en'):Promise<MedicalPaymentDocumentData>{
 if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const configuration=medicalPaymentConfiguration(actor.company);if(!configuration.enabled||!configuration.clinic)throw new AccessError(409,'MEDICAL_PAYMENT_NOT_CONFIGURED');
 const data=await medicalPaymentRpc(actor,'app_medical_payment_document',{p_company:actor.company,p_payment_id:medicalPaymentId(id),p_kind:kind});
 if(!data||data.company!==actor.company||!data.passenger||!data.document||(kind==='slip'&&data.receipt)||(kind==='receipt'&&data.receipt?.status!=='completed'))throw new AccessError(503,'INVALID_DOCUMENT_RESPONSE');
 // Registration requires a separate verified passenger photo; never crop a passport here.
 const [photo,center]=await Promise.all([medicalPaymentFile(actor,id,'photo'),assignedMedicalCenter(actor.supabase,actor.company,id)]);
 return {language,company:medicalDocumentBrand(actor.company),clinic:center.clinic,passenger:{...data.passenger,photoBytes:photo.bytes},document:data.document,...(kind==='receipt'?{receipt:data.receipt}:{})};
}
