import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validatePassportReaderBytes} from '@/lib/passport-reader/file-validation';

export const RECEIPT_PROOF_BUCKET='receipt-transfer-proofs';
export const RECEIPT_PROOF_MAX_BYTES=4*1024*1024;
export const RECEIPT_PROOF_MIMES=['image/jpeg','image/png','image/webp','application/pdf'];
export function receiptAccountsFailure(error:{code?:string;message?:string}):never {
 const message=/^(?:RECEIPT_ACCOUNTS_|ACCOUNT_|TRANSFER_|PROOF_|INVALID_|MASTER_|REQUEST_|INSUFFICIENT_|PAYMENT_|RECEIPT_|PASSPORT_|IDEMPOTENCY_|LEGACY_|REFERENCE_|EXISTING_|REFERRAL_|COMMISSION_|VOUCHER_|OPENING_|FUNDED_|MOTHER_)[A-Z0-9_]+$/.test(error.message??'')||error.message==='OVERPAYMENT'?error.message!:'RECEIPT_ACCOUNTS_UNAVAILABLE';
 throw new AccessError(error.code==='42501'?403:error.code==='PT404'?404:error.code==='PT409'||error.code==='23505'?409:error.code==='22023'||error.code==='23514'?400:error.code==='P0429'?429:503,message);
}
export function uuid(value:unknown):string {if(!isUuid(value))throw new AccessError(400,'INVALID_REQUEST');return value;}
export async function requireReceiptAccountsActor(company:unknown,request:Request){
 if(company!=='alislah')throw new AccessError(400,'INVALID_COMPANY');
 if(!['GET','HEAD'].includes(request.method)&&(previewRuntime(process.env)||(await authConfiguration()).preview))throw new AccessError(403,'PREVIEW_READ_ONLY');
 const actor=await requirePermission('portal.management',request);
 const {data,error}=await actor.supabase.rpc('app_receipt_accounts_snapshot',{p_company:'alislah'});
 if(error)receiptAccountsFailure(error);
 if(!data||data.company!=='alislah'||typeof data.enabled!=='boolean'||typeof data.canManage!=='boolean'||typeof data.canCollect!=='boolean'||!Array.isArray(data.accounts)||!Array.isArray(data.transfers))throw new AccessError(503,'INVALID_ACCOUNTS_RESPONSE');
 if(!data.canManage&&!data.canCollect)throw new AccessError(403,'RECEIPT_ACCOUNTS_ACCESS_DENIED');
 return {...actor,company:'alislah' as const,snapshot:{...data,actorId:actor.user.id}};
}
export type ReceiptAccountsActor=Awaited<ReturnType<typeof requireReceiptAccountsActor>>;
export async function receiptAccountsRpc(actor:ReceiptAccountsActor,name:string,args:Record<string,unknown>){
 const {data,error}=await actor.supabase.rpc(name,args);if(error)receiptAccountsFailure(error);return data;
}
export function snapshotWithProofLinks(snapshot:Record<string,unknown>){
 if(!Array.isArray(snapshot.transfers))throw new AccessError(503,'INVALID_ACCOUNTS_RESPONSE');
 return {...snapshot,transfers:snapshot.transfers.map((transfer:Record<string,unknown>)=>({...transfer,slips:Array.isArray(transfer.slips)?transfer.slips.map((slip:Record<string,unknown>)=>({...slip,url:`/api/receipt-accounts/proofs/${uuid(slip.id)}`})):[]}))};
}
type Proof={id:string;path:string;actorId:string;requestId:string;index:number;name:string;mimeType:string;byteSize:number;sha256:string;purpose:'receipt'|'transfer';passportId:number|null};
function checkProof(value:unknown):Proof {
 const v=value as Proof;
 if(!v||!isUuid(v.id)||!isUuid(v.actorId)||!isUuid(v.requestId)||v.path!==`alislah/${v.actorId}/${v.id}`||!Number.isSafeInteger(v.index)||v.index<1||v.index>9||!RECEIPT_PROOF_MIMES.includes(v.mimeType)||!Number.isSafeInteger(v.byteSize)||v.byteSize<8||v.byteSize>RECEIPT_PROOF_MAX_BYTES||typeof v.name!=='string'||v.name.length>150||typeof v.sha256!=='string'||!/^[a-f0-9]{64}$/.test(v.sha256)||!['receipt','transfer'].includes(v.purpose))throw new AccessError(503,'INVALID_PROOF_RESPONSE');
 return v;
}
export async function storeReceiptProof(actor:ReceiptAccountsActor,input:{requestId:string;index:number;purpose:'receipt'|'transfer';passportId:number|null;file:File},request:Request){
 if(!actor.snapshot.enabled)throw new AccessError(409,'RECEIPT_ACCOUNTS_NOT_ENABLED');
 if(!RECEIPT_PROOF_MIMES.includes(input.file.type)||input.file.size<8||input.file.size>RECEIPT_PROOF_MAX_BYTES||input.file.name.trim().length<1||input.file.name.length>150||/[\x00-\x1f\x7f]/.test(input.file.name))throw new AccessError(422,'INVALID_PAYMENT_PROOF');
 const bytes=new Uint8Array(await input.file.arrayBuffer());await validatePassportReaderBytes(bytes,{mime_type:input.file.type,byte_size:input.file.size});
 const hash=createHash('sha256').update(bytes).digest('hex');
 const proof=checkProof(await receiptAccountsRpc(actor,'app_receipt_accounts_proof_reserve',{p_request_id:input.requestId,p_index:input.index,p_name:input.file.name,p_mime:input.file.type,p_size:bytes.length,p_sha256:hash,p_purpose:input.purpose,p_passport_id:input.passportId}));
 if(proof.actorId!==actor.user.id||proof.requestId!==input.requestId||proof.index!==input.index||proof.sha256!==hash||proof.byteSize!==bytes.length||proof.mimeType!==input.file.type||proof.purpose!==input.purpose||proof.passportId!==input.passportId)throw new AccessError(503,'INVALID_PROOF_RESPONSE');
 const service=passportReaderService(),storage=service.storage.from(RECEIPT_PROOF_BUCKET);
 const upload=await storage.upload(proof.path,bytes,{contentType:proof.mimeType,upsert:false});
 if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw new AccessError(503,'PROOF_UPLOAD_FAILED');
 const stored=await storage.download(proof.path);if(stored.error||!stored.data)throw new AccessError(503,'PROOF_UPLOAD_INCOMPLETE');
 const actual=new Uint8Array(await stored.data.arrayBuffer());
 if(actual.length!==proof.byteSize||createHash('sha256').update(actual).digest('hex')!==hash)throw new AccessError(409,'PROOF_CHANGED');
 const fresh=await requireReceiptAccountsActor('alislah',request);if(fresh.user.id!==actor.user.id)throw new AccessError(403,'RECEIPT_ACCOUNTS_ACCESS_DENIED');
 const checked=await service.rpc('app_receipt_accounts_proof_verify',{p_id:proof.id,p_actor:fresh.user.id,p_sha256:hash,p_size:actual.length});
 if(checked.error)receiptAccountsFailure(checked.error);if(checked.data!==true)throw new AccessError(503,'PROOF_UPLOAD_INCOMPLETE');
 return {id:proof.id,name:proof.name,mimeType:proof.mimeType,byteSize:proof.byteSize,url:`/api/receipt-accounts/proofs/${proof.id}`};
}
export async function receiptProofFile(actor:ReceiptAccountsActor,id:string){
 const proof=checkProof(await receiptAccountsRpc(actor,'app_receipt_accounts_proof_file',{p_id:uuid(id)}));
 const stored=await passportReaderService().storage.from(RECEIPT_PROOF_BUCKET).download(proof.path);
 if(stored.error||!stored.data)throw new AccessError(404,'PROOF_NOT_FOUND');
 const bytes=new Uint8Array(await stored.data.arrayBuffer());
 if(bytes.length!==proof.byteSize||createHash('sha256').update(bytes).digest('hex')!==proof.sha256)throw new AccessError(409,'PROOF_CHANGED');
 return {proof,bytes};
}
