import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError} from '@/lib/security/access';
import {legacyDocumentActor} from '@/lib/documents/legacy-server';
import {LegacyDocumentError} from '@/lib/documents/legacy-handler';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {isUuid} from '@/lib/security/policy';
import {PASSPORT_READER_BUCKET,PASSPORT_READER_MAX_BYTES,passportFileExtension} from './registration-model';
import {passportReaderService} from './server';
import {validatePassportReaderBytes} from './file-validation';

type Reference={company:CompanyId;id:string;extension:string};
/** Recognizes only immutable URLs produced by the Reader. Never fetches URLs. */
export function passportReaderDeliveryReference(source:string):Reference|null {
  if(typeof source!=='string'||source.length>240)return null;
  const match=/^https:\/\/probashlink\.com\/api\/passport-reader\/document\/([a-f0-9-]{36})\.(pdf|png|jpg|webp)\?company=(alislah|thawabet|srp|mahmuda|ayman)$/.exec(source);
  if(!match||!isUuid(match[1])||!isCompanyId(match[3]))return null;
  return {company:match[3],id:match[1],extension:match[2]};
}
type Binding={id:string;company:CompanyId;actor_id:string;kind:'passport'|'photo';path:string;mime_type:string;byte_size:number;sha256:string;passport_id:number;verified_at:string};
async function binding(actor:Awaited<ReturnType<typeof legacyDocumentActor>>,ref:Reference):Promise<Binding>{
  const {data,error}=await actor.supabase.rpc('app_passport_reader_file',{p_company:ref.company,p_ref:ref.id,p_registered:true});
  if(error||!data)throw new AccessError(403,'PASSPORT_DOCUMENT_ACCESS_DENIED');
  if(data.id!==ref.id||data.company!==ref.company||!isUuid(data.actor_id)||!['passport','photo'].includes(data.kind)||!Number.isSafeInteger(data.passport_id)||data.passport_id<=0||data.path!==`${ref.company}/${data.actor_id}/${ref.id}`||!Number.isSafeInteger(data.byte_size)||data.byte_size<1||data.byte_size>PASSPORT_READER_MAX_BYTES||!['image/jpeg','image/png','image/webp','application/pdf'].includes(data.mime_type)||passportFileExtension(data.mime_type)!==ref.extension||typeof data.sha256!=='string'||!/^[a-f0-9]{64}$/.test(data.sha256)||!data.verified_at)throw new AccessError(403,'PASSPORT_DOCUMENT_ACCESS_DENIED');
  return data as Binding;
}
/** Called only inside the existing owner-gated delivery path. Record access is
 * checked before storage access and again before an immutable copy is queued. */
export async function passportReaderNotificationMedia(request:Request,source:string):Promise<{type:'image'|'document';source:string;filename:string}|null>{
  const ref=passportReaderDeliveryReference(source);if(!ref)return null;
  // This sender belongs to the AL ISLAH owner notification queue.
  if(ref.company!=='alislah')throw new AccessError(409,'COMPANY_DELIVERY_CHANNEL_REQUIRED');
  try{
  const actor=await legacyDocumentActor(request),file=await binding(actor,ref);
  const {data,error}=await passportReaderService().storage.from(PASSPORT_READER_BUCKET).download(file.path);
  if(error||!data||data.size!==file.byte_size||data.size>PASSPORT_READER_MAX_BYTES)throw new AccessError(422,'PASSPORT_DOCUMENT_UNAVAILABLE');
  let bytes=new Uint8Array(await data.arrayBuffer()),mime=file.mime_type;
  if(createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw new AccessError(409,'PASSPORT_DOCUMENT_CHANGED');
  await validatePassportReaderBytes(bytes,file);
  if(mime==='image/webp'||mime.startsWith('image/')&&bytes.length>5_000_000){
    try{const sharp=(await import('sharp')).default;bytes=new Uint8Array(await sharp(bytes,{limitInputPixels:16000000,failOn:'error'}).rotate().resize({width:4096,height:4096,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:85,mozjpeg:true}).toBuffer());mime='image/jpeg';}catch{throw new AccessError(422,'PASSPORT_DOCUMENT_UNAVAILABLE');}
  }
  if(bytes.length>(mime==='application/pdf'?PASSPORT_READER_MAX_BYTES:5_000_000))throw new AccessError(413,'PASSPORT_DOCUMENT_TOO_LARGE');
  const confirmed=await binding(actor,ref);
  if(confirmed.sha256!==file.sha256||confirmed.path!==file.path||confirmed.passport_id!==file.passport_id)throw new AccessError(409,'PASSPORT_DOCUMENT_CHANGED');
  return {type:mime==='application/pdf'?'document':'image',source:`data:${mime};base64,${Buffer.from(bytes).toString('base64')}`,filename:`${file.kind==='passport'?'Passport':'Passenger-photo'}.${passportFileExtension(mime)}`};
  }catch(error){if(error instanceof LegacyDocumentError)throw new AccessError(error.status,error.code);throw error;}
}
