import 'server-only';
import {companyBusinessData} from '@/lib/companies/business-data';
import {companyBusinessService} from '@/lib/companies/business-service';
import {centralCompanies} from './model';
import {mergeCentralCompanyPages} from './company-queue';
import {createHash} from 'node:crypto';
import {AccessError,requirePermission} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireCompanyAccess} from '@/lib/companies/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {detectFile} from '@/lib/documents/format';
import {
 centralCompany,centralDocumentBucket,centralDocumentMaxBytes,centralUUID,verifyCentralSnapshot,verifyCentralOrder,verifyCentralConfig,
 type CentralScope,type CentralEnvelope,type CentralSnapshot,type CentralCommandResult,type CentralDocumentKind,
} from './contracts';

export function requireCentralEnabled(){
 if(process.env.CENTRAL_SERVICES_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(503,'CENTRAL_SERVICES_SETUP_PENDING');
}
/** Resolve from the current verified session; neither the URL nor request body grants a role. */
export async function centralServiceSession(company:CentralScope,request?:Request){
 if(company!=='all'&&!centralCompany(company))throw new AccessError(400,'INVALID_COMPANY');
 return company==='all'?requireMasterOwner(request):company==='alislah'?requirePermission('portal.management',request):requireCompanyAccess(company,request);
}
export async function centralServiceAccess(company:CentralScope,request:Request,readOnlyPost=false){
 const actor=await centralServiceSession(company,request);
 const client='companyRole' in actor?(await companyBusinessData(actor,readOnlyPost?new Request(request.url,{method:'GET',headers:request.headers,signal:request.signal}):request)).client:actor.supabase;
 const organizationId='organizationId' in actor?actor.organizationId:actor.profile.identityScope==='management'?actor.profile.organizationId:null;
 return {user:actor.user,supabase:client,company,isMaster:company==='all',organizationId,request};
}
export type CentralAccess=Awaited<ReturnType<typeof centralServiceAccess>>;
const masterCommands=new Set(['approve_fee','reject_fee','set_hold','clear_hold','start_work','complete_work','verify_takamul_result','release_takamul','grant_exception','revoke_exception','save_config','save_rate','authorize_delivery','authorize_delivery_retry','apply_workflow','start_new_cycle']);
const knownFailure=/^[A-Z][A-Z0-9_]{2,90}$/;
export function centralRpcFailure(error:{code?:string;message?:string}|null):never{
 const status=error?.code==='42501'?403:error?.code==='22023'?400:error?.code==='PT409'||error?.code==='23505'?409:503;
 const safe=(status!==503||error?.message?.startsWith('CENTRAL_'))&&knownFailure.test(error?.message||'')?error!.message!:'CENTRAL_SERVICE_UNAVAILABLE';
 throw new AccessError(status,safe);
}
export async function centralRead(actor:CentralAccess,requestId:string|null=null,payload:Record<string,unknown>={}):Promise<CentralSnapshot>{
 requireCentralEnabled();
 if(actor.company==='all'){
  if(requestId!==null)throw new AccessError(400,'EXACT_COMPANY_REQUIRED');
  const cursor=payload.cursor as CentralSnapshot['nextCursor']|undefined;
  const pages=await Promise.all(centralCompanies.map(async company=>{
   try{
    const exact=await centralServiceAccess(company,actor.request);
    if(exact.user.id!==actor.user.id||(exact.organizationId&&exact.organizationId!==actor.organizationId))throw new AccessError(403,'MASTER_ACCESS_DENIED');
    const position=cursor?.positions?cursor.positions[company]:cursor;
    const query={...payload};delete query.cursor;if(position)query.cursor={createdAt:position.createdAt,id:position.id};
    const page=await centralRead(exact,null,query);
    if(page.context.role!=='master'||Array.isArray(page.config))throw new AccessError(403,'MASTER_ACCESS_DENIED');
    return {company,page};
   }catch{return {company,page:null};}
  }));
  const merged=mergeCentralCompanyPages(actor.user.id,pages,Number(payload.limit??30),cursor??null);
  if(!merged||!verifyCentralSnapshot(merged,'all'))throw new AccessError(503,'CENTRAL_SERVICE_UNAVAILABLE');
  return merged;
 }
 const {data,error}=await actor.supabase.rpc('app_central_service_read',{p_company:actor.company,p_request_id:requestId,p_payload:payload});
 if(error)centralRpcFailure(error);
 if(!verifyCentralSnapshot(data,actor.company)||data.context.userId!==actor.user.id)throw new AccessError(503,'CENTRAL_RESPONSE_NOT_VERIFIED');
 if(data.context.role==='master'&&actor.company!=='alislah'){
  const master=await requireMasterOwner(actor.request);
  if(master.user.id!==actor.user.id||actor.organizationId&&actor.organizationId!==master.organizationId)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 }
 const receipt=data.context.receipt;
 if(receipt&&(receipt.idempotencyKey!==payload.receiptKey||receipt.requestId!==requestId?.toLowerCase()))throw new AccessError(503,'CENTRAL_RESPONSE_NOT_VERIFIED');
 const configReceipt=receipt&&data.context.role==='master'&&['save_config','save_rate'].includes(receipt.command)&&data.orders.length===0;
 if(requestId!==null&&!configReceipt&&(data.orders.length!==1||data.orders[0].id!==requestId.toLowerCase()))throw new AccessError(503,'CENTRAL_RESPONSE_NOT_VERIFIED');
 return data;
}
export async function centralCommand(actor:CentralAccess,envelope:CentralEnvelope,request:Request):Promise<CentralCommandResult>{
 requireCentralEnabled();
 if(actor.company==='all')throw new AccessError(400,'EXACT_COMPANY_REQUIRED');
 if(masterCommands.has(envelope.command)){
  const master=await requireMasterOwner(request);if(master.user.id!==actor.user.id)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 }
 const {data,error}=await actor.supabase.rpc('app_central_service_command',{
  p_company:actor.company,p_request_id:envelope.requestId,p_expected_revision:envelope.expectedRevision,
  p_command:envelope.command,p_payload:envelope.payload,p_idempotency_key:envelope.idempotencyKey,
 });
 if(error)centralRpcFailure(error);
 const configCommand=envelope.command==='save_config'||envelope.command==='save_rate';
 const newCycle=envelope.command==='start_new_cycle';
 const resultId=newCycle?envelope.payload.newRequestId:envelope.requestId;
 const resultRevision=newCycle?1:envelope.expectedRevision+1;
 if(!data||typeof data.duplicate!=='boolean'||data.reservation!==null||
  (configCommand?data.order!==null||!verifyCentralConfig(data.config)||data.config.company!==actor.company||data.config.revision!==envelope.expectedRevision+1:
   data.config!==null||!verifyCentralOrder(data.order)||data.order.company!==actor.company||typeof resultId!=='string'||data.order.id!==resultId.toLowerCase()||data.order.revision!==resultRevision||
   (newCycle&&(data.order.service!=='takamul'||!Number.isSafeInteger(data.order.cycle)||data.order.cycle<2||data.order.isCurrent!==true||data.order.fee.state!=='not_submitted'||data.order.fee.approvedAt!==null||data.order.fee.approvedBy!==null||data.order.takamul.result!==null||data.order.takamul.releasedAt!==null||data.order.documents.length!==0))))throw new AccessError(503,'CENTRAL_RESPONSE_NOT_VERIFIED');
 return data;
}
export function validateCentralFile(bytes:Uint8Array){
 if(bytes.length<8||bytes.length>centralDocumentMaxBytes)throw new AccessError(400,'INVALID_DOCUMENT_SIZE');
 const kind=detectFile(bytes);if(!kind)throw new AccessError(400,'DOCUMENT_PDF_JPG_PNG_ONLY');
 // Headers alone cannot validate a truncated or renamed file. The format-specific
 // parser below runs before any private upload or commit.
 return {...kind,sha256:createHash('sha256').update(bytes).digest('hex')};
}
export async function inspectCentralFile(bytes:Uint8Array){
 const kind=validateCentralFile(bytes);
 try{
  if(kind.extension==='pdf'){
   const {PDFDocument}=await import('pdf-lib');
   const pdf=await PDFDocument.load(bytes,{ignoreEncryption:false,updateMetadata:false,throwOnInvalidObject:true});
   if(pdf.getPageCount()<1||pdf.getPageCount()>12)throw Error();
  }else{
   const sharp=(await import('sharp')).default;
   const metadata=await sharp(bytes,{limitInputPixels:24_000_000,failOn:'error'}).metadata();
   if(!metadata.width||!metadata.height||metadata.width<16||metadata.height<16||(metadata.pages??1)>1)throw Error();
   // Force decoding; metadata parsing alone accepts some truncated payloads.
   await sharp(bytes,{limitInputPixels:24_000_000,failOn:'error'}).resize(1,1).raw().toBuffer();
  }
 }catch{throw new AccessError(400,'DOCUMENT_UNREADABLE');}
 return kind;
}
/** Reservation, object and final binding are durable separately. Unknown commit is reconciled by the same key. */
export async function centralUpload(actor:CentralAccess,request:Request,input:{requestId:string;expectedRevision:number;kind:CentralDocumentKind;idempotencyKey:string;bytes:Uint8Array}){
 requireCentralEnabled();
 if(actor.company==='all')throw new AccessError(400,'EXACT_COMPANY_REQUIRED');
 const file=await inspectCentralFile(input.bytes);
 const {data:reserved,error:reservationError}=await actor.supabase.rpc('app_central_service_command',{
  p_company:actor.company,p_request_id:input.requestId,p_expected_revision:input.expectedRevision,p_command:'reserve_document',
  p_payload:{kind:input.kind,mime:file.mime,size:input.bytes.length,sha256:file.sha256},p_idempotency_key:input.idempotencyKey,
 });
 if(reservationError)centralRpcFailure(reservationError);
 const r=reserved?.reservation;
 const commitRevision=reserved?.order?.revision;
 const expectedKey=`${actor.company}/${input.requestId.toLowerCase()}/${input.idempotencyKey.toLowerCase()}.${file.extension}`;
 if(!reserved||typeof reserved.duplicate!=='boolean'||reserved.config!==null||!verifyCentralOrder(reserved.order)||reserved.order.company!==actor.company||reserved.order.id!==input.requestId.toLowerCase()||
  !r||!centralUUID(r.id)||commitRevision!==input.expectedRevision+1||r.bucket!==centralDocumentBucket||r.objectKey!==expectedKey||
  typeof r.expiresAt!=='string'||!Number.isFinite(Date.parse(r.expiresAt))||r.sha256!==file.sha256||r.mime!==file.mime||r.size!==input.bytes.length)throw new AccessError(503,'DOCUMENT_RESERVATION_NOT_VERIFIED');
 const admin=companyBusinessService(actor.company,true);
 const {error:uploadError}=await admin.storage.from(centralDocumentBucket).upload(r.objectKey,input.bytes,{contentType:file.mime,upsert:false,metadata:{sha256:file.sha256,reservationId:r.id}});
 if(uploadError){
  // An interrupted prior upload may already exist. Compare bytes, never overwrite.
  const {data:existing,error}=await admin.storage.from(centralDocumentBucket).download(r.objectKey);
  if(error||!existing||existing.size!==input.bytes.length||createHash('sha256').update(new Uint8Array(await existing.arrayBuffer())).digest('hex')!==file.sha256)throw new AccessError(503,'DOCUMENT_UPLOAD_NOT_CONFIRMED');
 }
 const refreshed=await centralServiceAccess(actor.company,request);
 if(refreshed.user.id!==actor.user.id)throw new AccessError(403,'SESSION_CHANGED');
 await centralRead(refreshed,input.requestId);
 const {data,error}=await admin.rpc('app_central_service_document_commit',{
  p_company:actor.company,p_request_id:input.requestId,p_expected_revision:commitRevision,p_reservation_id:r.id,
  p_object_key:r.objectKey,p_sha256:file.sha256,p_mime:file.mime,p_size:input.bytes.length,
 });
 if(error)centralRpcFailure(error);
 if(!data||typeof data.duplicate!=='boolean'||!verifyCentralOrder(data.order)||data.order.company!==actor.company||data.order.id!==input.requestId.toLowerCase()||data.order.revision<commitRevision+1||
  !data.order.documents.some((d:{id:string;kind:string;mime:string;size:number;sha256:string})=>d.id===r.id&&d.kind===input.kind&&d.mime===file.mime&&d.size===input.bytes.length&&d.sha256===file.sha256))throw new AccessError(503,'DOCUMENT_COMMIT_NOT_VERIFIED');
 return data;
}
/** Storage keys are canonical company/request/idempotency UUID paths, never arbitrary service URLs. */
function verifiedDocumentKey(value:unknown,company:string,id:string,mime:unknown){
 if(typeof value!=='string')return false;
 const ext=mime==='application/pdf'?'pdf':mime==='image/png'?'png':mime==='image/jpeg'?'jpg':null;
 const pieces=value.split('/');
 return !!ext&&pieces.length===3&&pieces[0]===company&&pieces[1]===id.toLowerCase()&&
  pieces[2].endsWith(`.${ext}`)&&centralUUID(pieces[2].slice(0,-ext.length-1))&&pieces[2]===pieces[2].toLowerCase();
}
export async function centralDocument(actor:CentralAccess,id:string,documentId:string){
 requireCentralEnabled();
 if(actor.company==='all')throw new AccessError(400,'EXACT_COMPANY_REQUIRED');
 const {data:record,error}=await actor.supabase.rpc('app_central_service_document_path',{p_company:actor.company,p_request_id:id,p_document_id:documentId});
 if(error)centralRpcFailure(error);
 if(!record||record.bucket!==centralDocumentBucket||!verifiedDocumentKey(record.objectKey,actor.company,id,record.mime)||!Number.isSafeInteger(record.size)||record.size<8||record.size>centralDocumentMaxBytes||typeof record.sha256!=='string'||!/^[0-9a-f]{64}$/.test(record.sha256))throw new AccessError(503,'DOCUMENT_BINDING_INVALID');
 const {data,error:readError}=await companyBusinessService(actor.company,false).storage.from(centralDocumentBucket).download(record.objectKey);
 if(readError||!data||data.size!==record.size||data.size>centralDocumentMaxBytes)throw new AccessError(503,'DOCUMENT_UNAVAILABLE');
 const bytes=new Uint8Array(await data.arrayBuffer());
 if(createHash('sha256').update(bytes).digest('hex')!==record.sha256)throw new AccessError(503,'DOCUMENT_INTEGRITY_FAILED');
 return {bytes,mime:record.mime as string};
}
