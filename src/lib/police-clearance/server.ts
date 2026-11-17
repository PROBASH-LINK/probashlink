import 'server-only';
import {createHash} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {authConfiguration} from '@/lib/security/auth-config';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';
import {boundedUpload} from '@/lib/takamol/payment-link-server';
import {POLICE_FEE_MINOR,POLICE_PROOF_BUCKET,POLICE_PROOF_MAX_BYTES,checkedPoliceRow,checkedPoliceSnapshot,checkedPolicePaymentContext,type PolicePassport} from './model';
export const policeConfiguration={qrImageUrl:'/payment-assets/alislah-bangla-qr.png',qrDocumentUrl:'/payment-assets/alislah-bangla-qr.pdf',merchantName:'AL ISLAH INTERNATIONAL'};
export function policeEnabled(){if(process.env.POLICE_CLEARANCE_API_ENABLED!=='true')throw new AccessError(503,'POLICE_CLEARANCE_NOT_ENABLED');}
export async function policeWritesAllowed(){
 if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
}
export function policeId(value:unknown):string{if(!isUuid(value))throw new AccessError(400,'INVALID_POLICE_INPUT');return value;}
export function policeToken(value:unknown):string{if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw new AccessError(404,'POLICE_LINK_UNAVAILABLE');return value;}
export function policeFailure(error:{code?:string;message?:string}):never{
 const allowed=['MASTER_ACCESS_DENIED','POLICE_NOT_FOUND','PASSPORT_NOT_FOUND','INVALID_PASSPORT','INVALID_POLICE_INPUT','INVALID_POLICE_PROOF','POLICE_PROOF_CHANGED','POLICE_CHANGED','POLICE_IDENTITY_CHANGED','POLICE_PROOF_REQUIRED','POLICE_PROOF_MISSING','POLICE_PAYMENT_REQUIRED','POLICE_PAYMENT_SUBMITTED','POLICE_LINK_UNAVAILABLE','POLICE_LINK_EXPIRED','POLICE_UPLOAD_LIMIT','REQUEST_CONFLICT'];
 throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'?400:error.code==='P0429'?429:503,allowed.includes(error.message??'')?error.message!:'POLICE_CLEARANCE_UNAVAILABLE');
}
export async function policeRpc(client:SupabaseClient,name:string,args:Record<string,unknown>={}){const r=await client.rpc(name,args);if(r.error)policeFailure(r.error);return r.data;}
export async function policeActor(request:Request){
 policeEnabled();
 if(!['GET','HEAD'].includes(request.method)){
  if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
  if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 }
 return requireMasterOwner(request);
}
export function policeService(request:Request){policeEnabled();if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');return passportReaderService();}
export function checkedPolicePassport(value:unknown):PolicePassport|null {
 if(value===null)return null;const p=value as PolicePassport;
 if(!p||!Number.isSafeInteger(p.passportId)||p.passportId<1||typeof p.name!=='string'||!p.name||typeof p.passportNo!=='string'||!/^[A-Z0-9-]{4,24}$/.test(p.passportNo)||!(p.staff===null||typeof p.staff==='string')||typeof p.country!=='string'||!p.country||typeof p.alreadyAdded!=='boolean'||!(p.jobId===null||isUuid(p.jobId))||p.alreadyAdded!==(p.jobId!==null))throw new AccessError(503,'INVALID_POLICE_RESPONSE');return p;
}
export async function policeSnapshot(request:Request,country:string){const a=await policeActor(request);return checkedPoliceSnapshot(await policeRpc(a.supabase,'app_police_clearance_read',{p_country:country}));}
export async function policeContext(client:SupabaseClient,token:string){
 const data=await policeRpc(client,'app_police_clearance_context',{p_token:policeToken(token)});
 return checkedPolicePaymentContext({...data,configuration:policeConfiguration});
}
type PoliceFile={bucket:string;path:string;mime:string;size:number;sha256:string};
export async function policeFile(client:SupabaseClient,value:unknown,expected:{kind:'photo'|'proof';jobId?:string}){
 const f=value as PoliceFile|null,parts=typeof f?.path==='string'?f.path.split('/'):[];
 if(!f||f.bucket!==(expected.kind==='photo'?'passport-reader-private':POLICE_PROOF_BUCKET)||parts.length!==3||parts[0]!=='alislah'||!isUuid(parts[1])||!isUuid(parts[2])||(expected.jobId&&parts[1]!==expected.jobId)||!['image/jpeg','image/png','image/webp',...(expected.kind==='proof'?['application/pdf']:[])].includes(f.mime)||!Number.isSafeInteger(f.size)||f.size<1||f.size>(expected.kind==='proof'?POLICE_PROOF_MAX_BYTES:5*1024*1024)||!/^[a-f0-9]{64}$/.test(f.sha256))throw new AccessError(404,'POLICE_FILE_UNAVAILABLE');
 const r=await client.storage.from(f.bucket).download(f.path);if(r.error||!r.data||r.data.size!==f.size)throw new AccessError(404,'POLICE_FILE_UNAVAILABLE');
 const bytes=new Uint8Array(await r.data.arrayBuffer());await validatePassportReaderBytes(bytes,{mime_type:f.mime,byte_size:f.size});
 if(createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw new AccessError(409,'POLICE_PROOF_CHANGED');return {bytes,mime:f.mime};
}
/** Immutable proof bytes are verified, then submitted for Master review. This never approves payment. */
export async function submitPoliceProof(request:Request){
 const service=policeService(request);await policeWritesAllowed();const form=await boundedUpload(request);
 const names=['token','requestId','file','reference','amount'];
 if([...form.keys()].some(k=>!names.includes(k))||names.some(k=>form.getAll(k).length!==1))throw new AccessError(400,'INVALID_POLICE_PROOF');
 const token=policeToken(form.get('token')),requestId=policeId(form.get('requestId')),file=form.get('file'),reference=form.get('reference');
 if(!(file instanceof File)||!['application/pdf','image/png','image/jpeg','image/webp'].includes(file.type)||file.size<1||file.size>POLICE_PROOF_MAX_BYTES||form.get('amount')!=='10000.00'||typeof reference!=='string'||!reference.trim()||reference.trim().length>120||/[\u0000-\u001f\u007f]/.test(reference))throw new AccessError(400,'INVALID_POLICE_PROOF');
 const current=await policeContext(service,token),bytes=new Uint8Array(await file.arrayBuffer());
 await validatePassportReaderBytes(bytes,{mime_type:file.type,byte_size:bytes.length});
 const sha=createHash('sha256').update(bytes).digest('hex');
 const u=await policeRpc(service,'app_police_clearance_proof_reserve',{p_token:token,p_request:requestId,p_reference:reference.trim(),p_mime:file.type,p_size:bytes.length,p_sha256:sha});
 if(u?.id!==requestId||u.jobId!==current.payment.id||u.path!==`alislah/${current.payment.id}/${requestId}`||u.mime!==file.type||u.size!==bytes.length||u.sha256!==sha||u.reference!==reference.trim())throw new AccessError(503,'INVALID_POLICE_RESPONSE');
 const bucket=service.storage.from(POLICE_PROOF_BUCKET),saved=await bucket.upload(u.path,bytes,{contentType:file.type,upsert:false});
 if(saved.error&&String(saved.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(saved.error.message))throw new AccessError(503,'POLICE_UPLOAD_FAILED');
 await policeFile(service,{bucket:POLICE_PROOF_BUCKET,path:u.path,mime:file.type,size:bytes.length,sha256:sha},{kind:'proof',jobId:current.payment.id});
 const fresh=await policeContext(service,token);if(fresh.payment.id!==current.payment.id||fresh.payment.passportId!==current.payment.passportId||fresh.payment.amountMinor!==POLICE_FEE_MINOR)throw new AccessError(409,'POLICE_CHANGED');
 return checkedPoliceRow(await policeRpc(service,'app_police_clearance_proof_finish',{p_token:token,p_request:requestId,p_sha256:sha,p_size:bytes.length}));
}
