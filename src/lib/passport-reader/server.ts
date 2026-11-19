import 'server-only';
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {requireCompanyAccess} from '@/lib/companies/access';
import {companyBusinessData} from '@/lib/companies/business-data';
import {companyBusinessService} from '@/lib/companies/business-service';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {isUuid} from '@/lib/security/policy';
import {validatePassportReaderBytes} from './file-validation';
import {PASSPORT_READER_BUCKET,PASSPORT_READER_MAX_BYTES,type PassportReaderKind} from './registration-model';

export function passportReaderFailure(error:{code?:string;message?:string}):never {
 const known=['PASSPORT_ALREADY_EXISTS','REQUEST_CONFLICT','CATEGORY_RATE_UNAVAILABLE','INVALID_PASSPORT_DETAILS','INVALID_PASSPORT','INVALID_DATE','SELECT_COMPANY_STAFF','CENTRAL_SERVICE_REQUIRED','CENTRAL_SERVICE_PAYMENT_REQUIRED','PASSPORT_FILE_REQUIRED','PASSPORT_FILE_EXPIRED','PASSPORT_READER_RATE_LIMITED','HR_OWN_ASSIGNMENT_REQUIRED','STAFF_OWN_ASSIGNMENT_REQUIRED'];
 const message=known.includes(error.message??'')?error.message!:'PASSPORT_READER_UNAVAILABLE';
 throw new AccessError(error.code==='42501'?403:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'?400:error.code==='P0429'?429:503,message);
}
export async function requirePassportReaderActor(company:unknown,request:Request){
 if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 const actor=company==='alislah'?await requirePermission('portal.management',request):await requireCompanyAccess(company,request);
 if(!['GET','HEAD'].includes(request.method)&&(previewRuntime(process.env)||(await authConfiguration()).preview))throw new AccessError(403,'PREVIEW_READ_ONLY');
 const supabase='company' in actor ? (await companyBusinessData(actor,request)).client : actor.supabase;
 const {data,error}=await supabase.rpc('app_passport_reader_actor',{p_company:company});
 if(error)passportReaderFailure(error);
 if(data?.company!==company||!['Admin','HR','Staff','Operations'].includes(data.role))throw new AccessError(403,'PASSPORT_READER_ACCESS_DENIED');
 if(!['GET','HEAD'].includes(request.method)&&(data.role==='Staff'&&company!=='alislah'||company==='thawabet'&&data.role!=='Operations'))throw new AccessError(403,'PASSPORT_READER_ACCESS_DENIED');
 return {...actor,supabase,company,role:data.role as 'Admin'|'HR'|'Staff'|'Operations',canonicalRole:data.role as 'Admin'|'HR'|'Staff'|'Operations',staffName:String(data.name??''),staffId:String(data.id??'')};
}
export type PassportReaderActor = Awaited<ReturnType<typeof requirePassportReaderActor>>;
export function passportReaderService(){
 if(previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(url!==ownerPilotOrigin||!key)throw new AccessError(503,'PASSPORT_READER_SETUP_REQUIRED');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
}
export type PassportReaderFile={id:string;company:CompanyId;actor_id:string;kind:PassportReaderKind;path:string;mime_type:string;byte_size:number;sha256:string|null;verified_at:string|null;passport_id:number|null;file_name:string;expires_at:string};
export async function passportReaderFileMetadata(actor:PassportReaderActor,company:CompanyId,ref:string,kind?:PassportReaderKind,registered=false):Promise<PassportReaderFile>{
 if(actor.company!==company||!isUuid(ref))throw new AccessError(400,'INVALID_PASSPORT_FILE');
 const {data,error}=await actor.supabase.rpc('app_passport_reader_file',{p_company:company,p_ref:ref,p_registered:registered});
 if(error)passportReaderFailure(error);
 if(!data||data.company!==company||data.id!==ref||!isUuid(data.actor_id)||(!registered&&data.actor_id!==actor.user.id)||(registered&&(!Number.isSafeInteger(data.passport_id)||data.passport_id<1))||(kind&&data.kind!==kind)||!['passport','photo'].includes(data.kind)||!['image/jpeg','image/png','image/webp','application/pdf'].includes(data.mime_type)||!Number.isSafeInteger(data.byte_size)||data.byte_size<1||data.byte_size>PASSPORT_READER_MAX_BYTES||data.path!==`${company}/${data.actor_id}/${data.id}`)throw new AccessError(404,'PASSPORT_FILE_UNAVAILABLE');
 return data as PassportReaderFile;
}
export async function loadPassportReaderFile(actor:PassportReaderActor,company:CompanyId,ref:string,kind:PassportReaderKind){
 const file=await passportReaderFileMetadata(actor,company,ref,kind);
 const central=company!=='alislah'&&process.env.PROBASHLINK_DATABASE_MODE==='central';
 const service=companyBusinessService(central?'alislah':actor.company,true);
 const {data,error}=await service.storage.from(PASSPORT_READER_BUCKET).download(file.path);
 if(error||!data||data.size!==file.byte_size)throw new AccessError(422,'PASSPORT_FILE_UPLOAD_INCOMPLETE');
 const bytes=new Uint8Array(await data.arrayBuffer());await validatePassportReaderBytes(bytes,file);
 const sha256=createHash('sha256').update(bytes).digest('hex');
 if(file.sha256&&file.sha256!==sha256)throw new AccessError(409,'PASSPORT_FILE_CHANGED');
 if(company!=='alislah'){
  if(central)await passportReaderFileMetadata(actor,company,ref,kind);
  const verified=await service.rpc(central?'probashlink_passport_reader_verify':'company_reader_verify_bytes',{p_company:company,p_actor:actor.user.id,p_file:file.id,p_path:file.path,p_mime:file.mime_type,p_size:file.byte_size,p_hash:sha256});
  if(verified.error||verified.data!==true)throw new AccessError(409,'PASSPORT_FILE_CHANGED');
  return {bytes,mimeType:file.mime_type,sha256,fileName:file.file_name};
 }
 const saved=await service.from('passport_reader_files').update({sha256,verified_at:new Date().toISOString()}).eq('id',file.id).eq('actor_id',actor.user.id).eq('company',company).is('passport_id',null).eq('path',file.path).eq('byte_size',file.byte_size).or(`sha256.is.null,sha256.eq.${sha256}`).select('id').maybeSingle();
 if(saved.error||saved.data?.id!==ref)throw new AccessError(409,'PASSPORT_FILE_CHANGED');
 return {bytes,mimeType:file.mime_type,sha256,fileName:file.file_name};
}
