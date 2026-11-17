/** Pure, fail-closed domain rules. Actors MUST come from verified server access, never request JSON. */
export const centralCompanies = ['alislah','thawabet','srp','mahmuda','ayman'] as const;
export const centralServices = ['medical','takamul','manpower'] as const;
export type CentralCompany = typeof centralCompanies[number];
export type CentralService = typeof centralServices[number];
export type ProtectedAction = 'passport_entry'|'medical_referral'|'takamul_start'|'mofa_submit'|'manpower_apply';
export type PaymentState = 'not_submitted'|'submitted'|'approved'|'rejected'|'refunded';
export type DeliveryState = 'not_queued'|'queued'|'sending'|'sent'|'uncertain'|'failed';
export type CentralActor = {kind:'master'|'company'|'worker';userId:string;company:CentralCompany|null};
export type ServiceIdentity = {requestId:string;company:CentralCompany;passportNo:string;service:CentralService;cycle:number};
export type CentralOrder = {
 schemaVersion:1; identity:ServiceIdentity;candidateName:string;
 fee:{amountMinor:number;currency:'BDT';rateVersion:string;state:PaymentState;submission:null|{at:string;method:'gateway'|'manual';reference:string};approval:null|{at:string;by:string;evidence:'gateway_verified'|'manual_master_approved'};reviewReason:string|null};
 passportCopy:null|{company:CentralCompany;requestId:string;objectKey:string;sha256:string;attachedAt:string};
 work:{state:'waiting'|'in_progress'|'completed';held:boolean;holdReason:string|null;completionProof:string|null};
 takamul:{release:null|{at:string;by:string};result:null|{status:'passed'|'failed';at:string;by:string;proof:string}};
 documentDelivery:{state:DeliveryState;idempotencyKey:string|null;attempt:number;providerMessageId:string|null;lastError:string|null};
 exceptions:Array<{id:string;action:ProtectedAction;expiresAt:string;reason:string;by:string}>;
};
export type GateDecision = {allowed:boolean;code:string;message:string;paymentPending:boolean;viaException:boolean};
export class CentralServiceError extends Error {constructor(public readonly code:string){super(code);this.name='CentralServiceError';}}
const fail=(code:string):never=>{throw new CentralServiceError(code);};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown,max=240):v is string=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const iso=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const oneOf=<T extends string>(v:unknown,values:readonly T[]):v is T=>typeof v==='string'&&values.includes(v as T);
const protectedActions=['passport_entry','medical_referral','takamul_start','mofa_submit','manpower_apply'] as const;
function object(value:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)fail('INVALID_OBJECT');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).some(k=>!keys.includes(k))||keys.some(k=>!Object.hasOwn(v,k)))fail('UNKNOWN_OR_MISSING_FIELD');
 return v;
}
function requireThat(condition:unknown,code='INVALID_STATE'):asserts condition {if(!condition)fail(code);}
function parseIdentity(value:unknown):ServiceIdentity {
 const v=object(value,['requestId','company','passportNo','service','cycle']);
 requireThat(uuid(v.requestId)&&oneOf(v.company,centralCompanies)&&oneOf(v.service,centralServices)&&typeof v.passportNo==='string'&&/^[A-Z0-9-]{4,24}$/.test(v.passportNo)&&Number.isSafeInteger(v.cycle)&&Number(v.cycle)>0,'INVALID_IDENTITY');
 return v as ServiceIdentity;
}
/** Rates mirror the existing Paid Services contract. No new fee or company override is introduced. */
export function existingFee(service:CentralService){
 requireThat(oneOf(service,centralServices),'INVALID_SERVICE');
 return {amountMinor:({medical:1500000,takamul:2500000,manpower:735600} as const)[service],currency:'BDT' as const,rateVersion:'existing-20261010'};
}
export function createCentralOrder(identityInput:unknown,candidateName:unknown):CentralOrder {
 const identity=parseIdentity(identityInput);requireThat(text(candidateName,160),'INVALID_CANDIDATE_NAME');
 return {schemaVersion:1,identity:{...identity},candidateName,fee:{...existingFee(identity.service),state:'not_submitted',submission:null,approval:null,reviewReason:null},passportCopy:null,work:{state:'waiting',held:false,holdReason:null,completionProof:null},takamul:{release:null,result:null},documentDelivery:{state:'not_queued',idempotencyKey:null,attempt:0,providerMessageId:null,lastError:null},exceptions:[]};
}
export function parseCentralOrder(input:unknown):CentralOrder {
 const v=object(input,['schemaVersion','identity','candidateName','fee','passportCopy','work','takamul','documentDelivery','exceptions']);
 requireThat(v.schemaVersion===1&&text(v.candidateName,160),'INVALID_ORDER');
 const identity=parseIdentity(v.identity),f=object(v.fee,['amountMinor','currency','rateVersion','state','submission','approval','reviewReason']);
 requireThat(Number.isSafeInteger(f.amountMinor)&&Number(f.amountMinor)>0&&f.currency==='BDT'&&text(f.rateVersion,80)&&oneOf(f.state,['not_submitted','submitted','approved','rejected','refunded']),'INVALID_FEE');
 requireThat(f.reviewReason===null||text(f.reviewReason,500),'INVALID_REVIEW_REASON');
 if(f.submission!==null){const s=object(f.submission,['at','method','reference']);requireThat(iso(s.at)&&oneOf(s.method,['gateway','manual'])&&text(s.reference,160),'INVALID_FEE_SUBMISSION');}
 if(f.approval!==null){const a=object(f.approval,['at','by','evidence']);requireThat(iso(a.at)&&uuid(a.by)&&oneOf(a.evidence,['gateway_verified','manual_master_approved']),'INVALID_FEE_APPROVAL');}
 requireThat((f.state==='not_submitted')===(f.submission===null),'INVALID_FEE_SEQUENCE');
 requireThat((f.state==='approved'||f.state==='refunded')===(f.approval!==null),'INVALID_APPROVAL_SEQUENCE');
 if(f.approval!==null&&(f.approval as Record<string,unknown>).evidence==='gateway_verified')requireThat((f.submission as Record<string,unknown>|null)?.method==='gateway','PAYMENT_EVIDENCE_MISMATCH');
 if(v.passportCopy!==null){
  const d=object(v.passportCopy,['company','requestId','objectKey','sha256','attachedAt']);
  requireThat(identity.service==='medical'&&d.company===identity.company&&d.requestId===identity.requestId&&typeof d.objectKey==='string'&&d.objectKey.startsWith(`${identity.company}/`)&&d.objectKey.split('/').includes(identity.requestId)&&!d.objectKey.includes('..')&&text(d.objectKey,500)&&typeof d.sha256==='string'&&/^[0-9a-f]{64}$/.test(d.sha256)&&iso(d.attachedAt),'DOCUMENT_BINDING_MISMATCH');
  requireThat(f.submission!==null,'FEE_SUBMISSION_REQUIRED');
 }
 const w=object(v.work,['state','held','holdReason','completionProof']);
 requireThat(oneOf(w.state,['waiting','in_progress','completed'])&&typeof w.held==='boolean'&&(w.holdReason===null||text(w.holdReason,500))&&(w.completionProof===null||text(w.completionProof,500)),'INVALID_WORK_STATE');
 requireThat(w.held===(w.holdReason!==null)&&(w.state==='completed')===(w.completionProof!==null),'INVALID_WORK_SEQUENCE');
 const t=object(v.takamul,['release','result']);
 if(t.release!==null){const r=object(t.release,['at','by']);requireThat(identity.service==='takamul'&&iso(r.at)&&uuid(r.by),'INVALID_TAKAMUL_RELEASE');}
 if(t.result!==null){const r=object(t.result,['status','at','by','proof']);requireThat(identity.service==='takamul'&&oneOf(r.status,['passed','failed'])&&iso(r.at)&&uuid(r.by)&&text(r.proof,500),'INVALID_TAKAMUL_RESULT');}
 const d=object(v.documentDelivery,['state','idempotencyKey','attempt','providerMessageId','lastError']);
 requireThat(oneOf(d.state,['not_queued','queued','sending','sent','uncertain','failed'])&&Number.isSafeInteger(d.attempt)&&Number(d.attempt)>=0&&(d.providerMessageId===null||text(d.providerMessageId,200))&&(d.lastError===null||text(d.lastError,300)),'INVALID_DELIVERY_STATE');
 if(d.state==='not_queued')requireThat(v.passportCopy===null&&d.idempotencyKey===null&&d.attempt===0&&d.providerMessageId===null&&d.lastError===null,'INVALID_DELIVERY_SEQUENCE');
 else{
  requireThat(identity.service==='medical'&&v.passportCopy!==null,'DOCUMENT_REQUIRED');
  const copy=v.passportCopy as CentralOrder['passportCopy'];
  requireThat(d.idempotencyKey===documentDeliveryKey(identity,copy!.sha256),'DELIVERY_BINDING_MISMATCH');
  requireThat((d.state==='sent')===(d.providerMessageId!==null),'INVALID_DELIVERY_RECEIPT');
  if(['sending','sent','uncertain','failed'].includes(d.state as string))requireThat(Number(d.attempt)>0,'INVALID_DELIVERY_ATTEMPT');
 }
 requireThat(Array.isArray(v.exceptions)&&v.exceptions.length<=50,'INVALID_EXCEPTIONS');
 const ids=new Set<string>();for(const x of v.exceptions){const e=object(x,['id','action','expiresAt','reason','by']);requireThat(uuid(e.id)&&oneOf(e.action,protectedActions)&&iso(e.expiresAt)&&text(e.reason,500)&&e.reason.length>=10&&uuid(e.by)&&!ids.has(e.id),'INVALID_EXCEPTION');ids.add(e.id);}
 return structuredClone(v) as CentralOrder;
}
export function documentDeliveryKey(identity:ServiceIdentity,sha256:string){return `medical-document:${identity.company}:${identity.requestId}:${sha256}`;}
export function orderIdentityKey(identityInput:unknown){const i=parseIdentity(identityInput);return `${i.company}:${i.passportNo}:${i.service}:${i.cycle}`;}
export function assertSameServiceIdentity(a:unknown,b:unknown){const left=parseIdentity(a),right=parseIdentity(b);requireThat(left.requestId===right.requestId&&orderIdentityKey(left)===orderIdentityKey(right),'IMMUTABLE_IDENTITY_CHANGED');}
const gateMessages:Record<string,string>={
 OK:'এই ধাপের শর্ত পূরণ হয়েছে।',WRONG_SERVICE:'এই সার্ভিসের আবেদন দিয়ে ধাপটি খোলা যাবে না।',MASTER_HOLD:'মাস্টার এই আবেদন স্থগিত রেখেছেন।',FEE_SUBMISSION_REQUIRED:'প্রথমে সার্ভিস ফি জমার তথ্য সাবমিট করুন।',PASSPORT_COPY_REQUIRED:'পাসপোর্টের কপি আপলোড করুন।',MASTER_PAYMENT_APPROVAL_REQUIRED:'ফি যাচাই ও মাস্টারের অনুমোদন প্রয়োজন।',MASTER_TAKAMUL_RELEASE_REQUIRED:'মফায় পাঠানোর জন্য মাস্টারের তাকামুল ছাড়পত্র প্রয়োজন।',VERIFIED_TAKAMUL_PASS_REQUIRED:'তাকামুলের প্রকৃত উত্তীর্ণ ফল যাচাই না হওয়া পর্যন্ত মফায় পাঠানো যাবে না।',PAYMENT_REFUNDED:'ফি ফেরত দেওয়া হয়েছে; মাস্টারের পর্যালোচনা প্রয়োজন।',FEE_REJECTED:'ফি জমার তথ্য গ্রহণ হয়নি; সংশোধন করে আবার সাবমিট করুন।',MEDICAL_CLINIC_SETUP_REQUIRED:'ক্লিনিকের তথ্য পাওয়া গেলে referral slip চূড়ান্ত করা যাবে।',MEDICAL_DESTINATION_SETUP_REQUIRED:'নির্ধারিত WhatsApp গন্তব্যের সংযোগ প্রস্তুত হয়নি।',DELIVERY_RECONCILIATION_REQUIRED:'আগের WhatsApp পাঠানোর ফল অনিশ্চিত; যাচাই ছাড়া আবার পাঠানো যাবে না।',DELIVERY_ALREADY_SENT:'এই পাসপোর্ট কপির WhatsApp notification আগেই পাঠানো হয়েছে।'};
function decision(order:CentralOrder,code:string,viaException=false):GateDecision{return {allowed:code==='OK',code,message:gateMessages[code]||'এই ধাপের শর্ত যাচাই প্রয়োজন।',paymentPending:order.fee.state!=='approved',viaException};}
export function serviceGate(input:unknown,action:ProtectedAction,now:string):GateDecision {
 const o=parseCentralOrder(input);requireThat(oneOf(action,protectedActions)&&iso(now),'INVALID_GATE_INPUT');
 const expected=action==='passport_entry'||action==='medical_referral'?'medical':action==='manpower_apply'?'manpower':'takamul';
 if(o.identity.service!==expected)return decision(o,'WRONG_SERVICE');
 if(o.work.held)return decision(o,'MASTER_HOLD');
 if(o.fee.state==='refunded')return decision(o,'PAYMENT_REFUNDED');
 const exception=o.exceptions.some(e=>e.action===action&&Date.parse(e.expiresAt)>Date.parse(now));
 if(action==='passport_entry'||action==='medical_referral'){
  if(!['submitted','approved'].includes(o.fee.state)&&!exception)return decision(o,o.fee.state==='rejected'?'FEE_REJECTED':'FEE_SUBMISSION_REQUIRED');
  if(!o.passportCopy)return decision(o,'PASSPORT_COPY_REQUIRED');
 }else if(o.fee.state!=='approved'&&!exception)return decision(o,'MASTER_PAYMENT_APPROVAL_REQUIRED');
 if(action==='mofa_submit'){
  if(!o.takamul.release)return decision(o,'MASTER_TAKAMUL_RELEASE_REQUIRED');
  if(o.takamul.result?.status!=='passed')return decision(o,'VERIFIED_TAKAMUL_PASS_REQUIRED');
 }
 return decision(o,'OK',exception&&o.fee.state!=='approved');
}
/** Referral document is office-issued, not a medical result, payment receipt or clinic booking. */
export function medicalReferralGate(input:unknown,clinicReady:boolean,now:string){requireThat(typeof clinicReady==='boolean','INVALID_CLINIC_CONFIGURATION');const o=parseCentralOrder(input),gate=serviceGate(o,'medical_referral',now);return !gate.allowed?gate:!clinicReady?decision(o,'MEDICAL_CLINIC_SETUP_REQUIRED'):gate;}
function parseActor(input:unknown,company:CentralCompany):CentralActor {const a=object(input,['kind','userId','company']);requireThat(oneOf(a.kind,['master','company','worker'])&&uuid(a.userId)&&(a.company===null||oneOf(a.company,centralCompanies)),'INVALID_ACTOR');requireThat(a.kind==='master'||a.company===company,'COMPANY_ACCESS_DENIED');return a as CentralActor;}
const master=(a:CentralActor)=>requireThat(a.kind==='master','MASTER_ONLY');
const deliveryWorker=(a:CentralActor)=>requireThat(a.kind==='master'||a.kind==='worker','DELIVERY_WORKER_ONLY');
/** No operation performs I/O. Persist transitions atomically with identity/version guards in the database. */
export function transitionCentralOrder(input:unknown,actionInput:unknown,actorInput:unknown,now:string):CentralOrder {
 const o=parseCentralOrder(input),a=parseActor(actorInput,o.identity.company);requireThat(iso(now),'INVALID_TIMESTAMP');
 requireThat(actionInput&&typeof actionInput==='object'&&!Array.isArray(actionInput),'INVALID_ACTION');
 const type=(actionInput as Record<string,unknown>).type;requireThat(typeof type==='string','INVALID_ACTION');
 if(a.kind==='worker'&&!type.startsWith('delivery_'))fail('WORKER_ACTION_DENIED');
 switch(type){
  case 'submit_fee': {const v=object(actionInput,['type','method','reference']);requireThat(oneOf(v.method,['manual','gateway'])&&text(v.reference,160),'INVALID_FEE_SUBMISSION');requireThat(['not_submitted','rejected'].includes(o.fee.state),'FEE_ALREADY_SUBMITTED');o.fee={...o.fee,state:'submitted',submission:{at:now,method:v.method,reference:v.reference},approval:null,reviewReason:null};break;}
  case 'approve_fee': {master(a);const v=object(actionInput,['type','evidence']);requireThat(oneOf(v.evidence,['gateway_verified','manual_master_approved']),'INVALID_APPROVAL_EVIDENCE');requireThat(o.fee.state==='submitted','FEE_NOT_PENDING');requireThat(v.evidence!=='gateway_verified'||o.fee.submission?.method==='gateway','PAYMENT_EVIDENCE_MISMATCH');o.fee={...o.fee,state:'approved',approval:{at:now,by:a.userId,evidence:v.evidence},reviewReason:null};break;}
  case 'reject_fee': {master(a);const v=object(actionInput,['type','reason']);requireThat(text(v.reason,500)&&o.fee.state==='submitted','FEE_NOT_PENDING');o.fee={...o.fee,state:'rejected',reviewReason:v.reason};o.work={...o.work,held:true,holdReason:v.reason};break;}
  case 'refund_fee': {master(a);const v=object(actionInput,['type','reason']);requireThat(text(v.reason,500)&&o.fee.state==='approved','FEE_NOT_APPROVED');o.fee={...o.fee,state:'refunded',reviewReason:v.reason};o.work={...o.work,held:true,holdReason:v.reason};break;}
  case 'attach_passport_copy': {const v=object(actionInput,['type','company','requestId','objectKey','sha256']);requireThat(o.identity.service==='medical','WRONG_SERVICE');requireThat(['submitted','approved'].includes(o.fee.state),'FEE_SUBMISSION_REQUIRED');requireThat(!o.work.held,'MASTER_HOLD');const copy={company:v.company,requestId:v.requestId,objectKey:v.objectKey,sha256:v.sha256,attachedAt:now};if(o.passportCopy){requireThat(o.passportCopy.sha256===copy.sha256&&o.passportCopy.objectKey===copy.objectKey&&copy.company===o.identity.company&&copy.requestId===o.identity.requestId,'DOCUMENT_ALREADY_BOUND');return o;}o.passportCopy=copy as CentralOrder['passportCopy'];o.documentDelivery={state:'queued',idempotencyKey:documentDeliveryKey(o.identity,String(v.sha256)),attempt:0,providerMessageId:null,lastError:null};break;}
  case 'set_hold': {master(a);const v=object(actionInput,['type','reason']);requireThat(text(v.reason,500),'HOLD_REASON_REQUIRED');o.work={...o.work,held:true,holdReason:v.reason};break;}
  case 'clear_hold': {master(a);object(actionInput,['type']);requireThat(o.fee.state!=='refunded','REFUND_REVIEW_REQUIRED');o.work={...o.work,held:false,holdReason:null};break;}
  case 'grant_exception': {master(a);const v=object(actionInput,['type','id','action','expiresAt','reason']);requireThat(uuid(v.id)&&oneOf(v.action,protectedActions)&&iso(v.expiresAt)&&Date.parse(v.expiresAt)>Date.parse(now)&&text(v.reason,500)&&v.reason.length>=10&&!o.exceptions.some(e=>e.id===v.id),'INVALID_EXCEPTION');o.exceptions.push({id:v.id,action:v.action,expiresAt:v.expiresAt,reason:v.reason,by:a.userId});break;}
  case 'revoke_exception': {master(a);const v=object(actionInput,['type','id']);requireThat(uuid(v.id)&&o.exceptions.some(e=>e.id===v.id),'EXCEPTION_NOT_FOUND');o.exceptions=o.exceptions.filter(e=>e.id!==v.id);break;}
  case 'release_takamul': {master(a);object(actionInput,['type']);const gate=serviceGate(o,'takamul_start',now);requireThat(gate.allowed,gate.code);o.takamul.release={at:now,by:a.userId};break;}
  case 'verify_takamul_result': {master(a);const v=object(actionInput,['type','status','proof']);requireThat(o.identity.service==='takamul'&&oneOf(v.status,['passed','failed'])&&text(v.proof,500),'INVALID_TAKAMUL_RESULT');requireThat(o.takamul.result===null,'RESULT_ALREADY_VERIFIED');o.takamul.result={status:v.status,proof:v.proof,at:now,by:a.userId};break;}
  case 'start_work': {master(a);object(actionInput,['type']);const gate=serviceGate(o,o.identity.service==='medical'?'medical_referral':o.identity.service==='takamul'?'takamul_start':'manpower_apply',now);requireThat(gate.allowed,gate.code);requireThat(o.work.state==='waiting','INVALID_WORK_TRANSITION');o.work={...o.work,state:'in_progress'};break;}
  case 'complete_work': {master(a);const v=object(actionInput,['type','proof']);requireThat(!o.work.held&&o.work.state==='in_progress'&&text(v.proof,500),'INVALID_WORK_TRANSITION');const gate=serviceGate(o,o.identity.service==='medical'?'medical_referral':o.identity.service==='takamul'?'takamul_start':'manpower_apply',now);requireThat(gate.allowed,gate.code);o.work={...o.work,state:'completed',completionProof:v.proof};break;}
  case 'delivery_start': {deliveryWorker(a);const v=object(actionInput,['type','destinationCompany','destinationConfigured']);requireThat(v.destinationCompany===o.identity.company,'DELIVERY_COMPANY_MISMATCH');requireThat(v.destinationConfigured===true,'MEDICAL_DESTINATION_SETUP_REQUIRED');requireThat(o.documentDelivery.state==='queued','DELIVERY_NOT_QUEUED');const gate=serviceGate(o,'medical_referral',now);requireThat(gate.allowed,gate.code);o.documentDelivery={...o.documentDelivery,state:'sending',attempt:o.documentDelivery.attempt+1,lastError:null};break;}
  case 'delivery_sent': {deliveryWorker(a);const v=object(actionInput,['type','providerMessageId']);requireThat(o.documentDelivery.state==='sending'&&text(v.providerMessageId,200),'INVALID_DELIVERY_TRANSITION');o.documentDelivery={...o.documentDelivery,state:'sent',providerMessageId:v.providerMessageId,lastError:null};break;}
  case 'delivery_uncertain': {deliveryWorker(a);const v=object(actionInput,['type','reason']);requireThat(o.documentDelivery.state==='sending'&&text(v.reason,300),'INVALID_DELIVERY_TRANSITION');o.documentDelivery={...o.documentDelivery,state:'uncertain',lastError:v.reason};break;}
  case 'delivery_failed': {deliveryWorker(a);const v=object(actionInput,['type','reason']);requireThat(o.documentDelivery.state==='sending'&&text(v.reason,300),'INVALID_DELIVERY_TRANSITION');o.documentDelivery={...o.documentDelivery,state:'failed',lastError:v.reason};break;}
  case 'delivery_reconcile_sent': {master(a);const v=object(actionInput,['type','providerMessageId']);requireThat(o.documentDelivery.state==='uncertain'&&text(v.providerMessageId,200),'INVALID_DELIVERY_TRANSITION');o.documentDelivery={...o.documentDelivery,state:'sent',providerMessageId:v.providerMessageId,lastError:null};break;}
  case 'delivery_authorize_retry': {master(a);const v=object(actionInput,['type','confirmedNotSent','reason']);requireThat(['failed','uncertain'].includes(o.documentDelivery.state)&&v.confirmedNotSent===true&&text(v.reason,300),'DELIVERY_RECONCILIATION_REQUIRED');o.documentDelivery={...o.documentDelivery,state:'queued',lastError:v.reason};break;}
  default:fail('UNKNOWN_ACTION');
 }
 return parseCentralOrder(o);
}
