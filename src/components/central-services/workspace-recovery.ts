import type {CentralCommand,CentralSnapshot} from '@/lib/central-services/contracts';
import type {CompanyId} from '@/lib/companies/catalog';

export type PendingIdentity={company:CompanyId;requestId:string;expectedRevision:number;command:CentralCommand|'upload';idempotencyKey:string};
const companies=['alislah','thawabet','srp','mahmuda','ayman'];
const commands=['create','submit_fee','approve_fee','reject_fee','set_hold','clear_hold','start_work','complete_work','verify_takamul_result','release_takamul','grant_exception','revoke_exception','save_config','save_rate','authorize_delivery','authorize_delivery_retry','apply_workflow','start_new_cycle','upload'];
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export function pendingStorageKey(actor:string,company:string){return `central-services.pending.v1:${actor}:${company}`;}
/** Only recovery identity is persisted. Candidate, passport, payment and proof are never stored here. */
export function serializePendingIdentity(p:PendingIdentity){
 return JSON.stringify({company:p.company,requestId:p.requestId,expectedRevision:p.expectedRevision,command:p.command,idempotencyKey:p.idempotencyKey});
}
export function parsePendingIdentity(value:string|null,company:CompanyId):PendingIdentity|null{
 if(!value)return null;
 try{
  const v=JSON.parse(value);
  if(!v||Array.isArray(v)||Object.keys(v).sort().join(',')!==['command','company','expectedRevision','idempotencyKey','requestId'].sort().join(',')||v.company!==company||!companies.includes(v.company)||!commands.includes(v.command)||!uuid(v.requestId)||!uuid(v.idempotencyKey)||!Number.isSafeInteger(v.expectedRevision)||v.expectedRevision<0)return null;
  return v;
 }catch{return null;}
}
export function confirmedPendingReceipt(p:PendingIdentity,value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const receipt=value as Record<string,unknown>;
 return receipt.applied===true&&receipt.idempotencyKey===p.idempotencyKey&&receipt.requestId===p.requestId&&receipt.command===p.command&&Number.isSafeInteger(receipt.revision)&&(p.command==='start_new_cycle'?receipt.expectedRevision===p.expectedRevision&&Number(receipt.revision)>=1:Number(receipt.revision)>p.expectedRevision);
}
/** A matching final value is not proof that this request was applied. Require its exact operation key. */
export function confirmedSnapshotMutation(p:PendingIdentity,snapshot:CentralSnapshot){
 if(snapshot.context.company!=='all'&&snapshot.context.company!==p.company)return false;
 if(confirmedPendingReceipt(p,snapshot.context.receipt))return true;
 const order=snapshot.orders.find(o=>o.company===p.company&&o.id===p.requestId);
 if(!order)return false;
 const receipt=(order as typeof order&{commandReceipt?:Record<string,unknown>|null}).commandReceipt;
 if(receipt&&receipt.idempotencyKey===p.idempotencyKey&&receipt.command===p.command&&Number.isSafeInteger(receipt.revision)&&Number(receipt.revision)>p.expectedRevision&&Number(receipt.revision)<=order.revision)return true;
 const workflow=(order as typeof order&{workflowReceipt?:Record<string,unknown>|null}).workflowReceipt;
 return p.command==='apply_workflow'&&!!workflow&&workflow.idempotencyKey===p.idempotencyKey&&Number.isSafeInteger(workflow.revision)&&Number(workflow.revision)>p.expectedRevision&&Number(workflow.revision)<=order.revision&&!!order.passportId&&workflow.passportId===order.passportId;
}
/** Retest creates a different order. Follow it only after confirming the original operation. */
export function confirmedRetestSuccessor(p:PendingIdentity,snapshot:CentralSnapshot):string|null{
 if(p.command!=='start_new_cycle'||(snapshot.context.company!=='all'&&snapshot.context.company!==p.company)||!confirmedPendingReceipt(p,snapshot.context.receipt))return null;
 const old=snapshot.orders.find(o=>o.company===p.company&&o.id===p.requestId);
 return old?.isCurrent===false&&uuid(old.successorId)&&old.successorId!==p.requestId?old.successorId!:null;
}
export type PendingUploadReservation={id:string;kind:'passport_copy'|'payment_slip';mime:string;size:number;sha256:string;expiresAt:string};
export function pendingUploadReservation(p:PendingIdentity,value:unknown):PendingUploadReservation|null{
 if(p.command!=='upload'||!value||typeof value!=='object'||Array.isArray(value))return null;
 const r=value as Record<string,unknown>,s=r.reservation as Record<string,unknown>|undefined;
 if(r.command!=='reserve_document'||r.idempotencyKey!==p.idempotencyKey||r.requestId!==p.requestId||r.expectedRevision!==p.expectedRevision||!s||!uuid(s.id)||!['passport_copy','payment_slip'].includes(String(s.kind))||!['application/pdf','image/png','image/jpeg'].includes(String(s.mime))||!Number.isSafeInteger(s.size)||Number(s.size)<8||Number(s.size)>4194304||typeof s.sha256!=='string'||!/^[0-9a-f]{64}$/.test(s.sha256)||typeof s.expiresAt!=='string'||!Number.isFinite(Date.parse(s.expiresAt)))return null;
 return s as PendingUploadReservation;
}
/** Only a server-classified expired and uncommitted reservation permits a new upload identity. */
export function confirmedExpiredUpload(p:PendingIdentity,value:unknown){
 if(p.command!=='upload'||!value||typeof value!=='object'||Array.isArray(value))return false;
 const r=value as Record<string,unknown>;
 return r.command==='upload_expired'&&r.applied===false&&r.idempotencyKey===p.idempotencyKey&&r.requestId===p.requestId;
}
