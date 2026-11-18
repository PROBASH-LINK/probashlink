import {centralCompanies,centralServices,type CentralCompany,type CentralService,type ProtectedAction} from './model';

export type CentralScope=CentralCompany|'all';
export type CentralDocumentKind='passport_copy'|'payment_slip';
export type CentralDocument={id:string;kind:CentralDocumentKind;mime:string;size:number;sha256:string;createdAt:string};
export type CentralRate={amountMinor:number;version:string};
export type CentralConfig={
 company:CentralCompany;revision:number;featureEnabled:boolean;enforcementEnabled:boolean;dispatchEnabled:boolean;
 officeName:string;clinic:null|{name:string;address:string;reportingInstructions:string;contact?:string};
 contact:string|null;notificationDestinationConfigured:boolean;notificationDestination?:string|null;
 rates:Record<CentralService,CentralRate|null>;
};
export type CentralOrderRecord={
 id:string;reference:string;company:CentralCompany;service:CentralService;candidateName:string;passportNo:string;
 passportId:string|null;revision:number;createdAt:string;
 cycle?:number;isCurrent?:boolean;successorId?:string|null;
 fee:{state:'not_submitted'|'submitted'|'approved'|'rejected'|'refunded';amountMinor:number|null;currency:'BDT';
 rateVersion:string|null;method:'pending'|'manual'|null;reference:string|null;approvedAt:string|null;approvedBy:string|null;evidenceReference:string|null};
 work:{state:'waiting'|'in_progress'|'completed';held:boolean;holdReason:string|null;completionProof:string|null};
 documents:CentralDocument[];
 delivery:null|{id:string;state:'queued'|'sending'|'sent'|'failed'|'uncertain';attempt:number;providerMessageId:string|null;lastError:string|null;setupRequired:boolean};
 takamul:{releasedAt:string|null;releasedBy:string|null;result:'passed'|'failed'|'not_applicable'|null;resultProof:string|null};
 exceptions:Array<{id:string;action:ProtectedAction;reason:string;expiresAt:string;revokedAt:string|null}>;
 commandReceipt?:null|{idempotencyKey:string;command:string;revision:number};
 workflowReceipt?:null|{idempotencyKey:string;revision:number;passportId:string;patch:Record<string,string|boolean|null>;evidenceReference:string;appliedAt:string};
};
export type CentralCursor={createdAt:string;id:string;positions?:Partial<Record<CentralCompany,{createdAt:string;id:string}>>};
export type CentralReceipt={idempotencyKey:string;requestId:string;command:string;revision:number;applied:boolean;expectedRevision?:number;reservation?:{id:string;kind:CentralDocumentKind;mime:string;size:number;sha256:string;expiresAt:string}};
export type CentralSnapshot={context:{company:CentralScope;role:'master'|'company';userId:string;receipt?:CentralReceipt|null};config:CentralConfig|CentralConfig[];orders:CentralOrderRecord[];nextCursor:CentralCursor|null;unavailable?:CentralCompany[]};
export type CentralReservation={id:string;objectKey:string;bucket:string;mime:string;size:number;sha256:string;expiresAt:string};
export type CentralCommandResult={order:CentralOrderRecord|null;config:CentralConfig|null;reservation:CentralReservation|null;duplicate:boolean};
export const centralCommands=['create','submit_fee','approve_fee','reject_fee','set_hold','clear_hold','start_work','complete_work','verify_takamul_result','release_takamul','start_new_cycle','grant_exception','revoke_exception','save_config','save_rate','authorize_delivery','authorize_delivery_retry','apply_workflow'] as const;
export type CentralCommand=typeof centralCommands[number];
export type CentralEnvelope={requestId:string;expectedRevision:number;command:CentralCommand;payload:Record<string,unknown>;idempotencyKey:string};
export class CentralInputError extends Error {constructor(public code:string){super(code);}}
export const centralUUID=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
export const centralCompany=(v:unknown):v is CentralCompany=>typeof v==='string'&&centralCompanies.includes(v as CentralCompany);
export const centralService=(v:unknown):v is CentralService=>typeof v==='string'&&centralServices.includes(v as CentralService);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const integer=(v:unknown,min=0):v is number=>Number.isSafeInteger(v)&&Number(v)>=min;
const printable=(v:unknown,max=500,min=1):v is string=>typeof v==='string'&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const date=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
const fields=(v:Record<string,unknown>,allowed:string[],required=allowed)=>Object.keys(v).every(k=>allowed.includes(k))&&required.every(k=>Object.hasOwn(v,k));
function assert(v:unknown,code='INVALID_CENTRAL_INPUT'):asserts v {if(!v)throw new CentralInputError(code);}

/** Browser amounts, actors, approval flags, destinations and workflow fields are never accepted implicitly. */
export function parseCentralEnvelope(input:unknown):CentralEnvelope{
 assert(record(input)&&fields(input,['requestId','expectedRevision','command','payload','idempotencyKey']));
 assert(centralUUID(input.requestId)&&centralUUID(input.idempotencyKey)&&integer(input.expectedRevision)&&centralCommands.includes(input.command as CentralCommand)&&record(input.payload));
 const p=input.payload,c=input.command;
 switch(c){
  case 'create':
   assert(fields(p,['service','candidateName','passportNo','passportId'],['service'])&&centralService(p.service));
   if(p.service==='medical')assert(printable(p.candidateName,160,2)&&typeof p.passportNo==='string'&&/^[A-Z0-9-]{4,24}$/.test(p.passportNo)&&(p.passportId===undefined||/^[1-9]\d{0,17}$/.test(String(p.passportId))));
   else assert(typeof p.passportId==='string'&&/^[1-9]\d{0,17}$/.test(p.passportId)&&p.candidateName===undefined&&p.passportNo===undefined);
   assert(input.expectedRevision===0);break;
  case 'submit_fee':assert(fields(p,['method','reference'])&&['pending','manual'].includes(String(p.method))&&printable(p.reference,160));break;
  case 'approve_fee':assert(fields(p,['evidenceReference','expectedRateVersion','expectedAmountMinor'])&&printable(p.evidenceReference,500,5)&&centralUUID(p.expectedRateVersion)&&integer(p.expectedAmountMinor,1));break;
  case 'reject_fee':case 'set_hold':case 'authorize_delivery':assert(fields(p,['reason'])&&printable(p.reason,500,10));break;
  case 'clear_hold':case 'start_work':case 'release_takamul':assert(fields(p,[]));break;
  case 'complete_work':assert(fields(p,['proof'])&&printable(p.proof,500,5));break;
  case 'verify_takamul_result':assert(fields(p,['status','proof'])&&['passed','failed','not_applicable'].includes(String(p.status))&&printable(p.proof,500,5));break;
  case 'start_new_cycle':assert(fields(p,['newRequestId','reason'])&&centralUUID(p.newRequestId)&&p.newRequestId!==input.requestId&&printable(p.reason,500,10));break;
  case 'grant_exception':assert(fields(p,['action','expiresAt','reason'])&&['passport_entry','medical_referral','takamul_start','mofa_submit','manpower_apply'].includes(String(p.action))&&date(p.expiresAt)&&printable(p.reason,500,10));break;
  case 'revoke_exception':assert(fields(p,['exceptionId'])&&centralUUID(p.exceptionId));break;
  case 'save_rate':assert(fields(p,['service','amountMinor','reason'])&&centralService(p.service)&&integer(p.amountMinor,1)&&Number(p.amountMinor)<=100000000&&printable(p.reason,500,10));break;
  case 'save_config':{
   assert(fields(p,['officeName','clinic','contact','notificationDestination'])&&printable(p.officeName,160)&&(p.contact===null||printable(p.contact,160))&&(p.notificationDestination===null||typeof p.notificationDestination==='string'&&/^[1-9]\d{7,14}$/.test(p.notificationDestination)));
   if(p.clinic!==null){assert(record(p.clinic)&&fields(p.clinic,['name','address','reportingInstructions','contact'],['name','address','reportingInstructions'])&&printable(p.clinic.name,200)&&printable(p.clinic.address,500)&&printable(p.clinic.reportingInstructions,500)&&(p.clinic.contact===undefined||printable(p.clinic.contact,160)));}
   break;
  }
  case 'authorize_delivery_retry':assert(fields(p,['confirmedNotSent','reason'])&&p.confirmedNotSent===true&&printable(p.reason,500,10));break;
  case 'apply_workflow':assert(fields(p,['passportId','patch','evidenceReference'])&&typeof p.passportId==='string'&&/^[1-9]\d{0,17}$/.test(p.passportId)&&record(p.patch)&&Object.keys(p.patch).length>0&&Object.keys(p.patch).length<=20&&printable(p.evidenceReference,500,3));break; // DB enforces exact field and service gate.
 }
 return input as CentralEnvelope;
}

function validCentralCursor(value:unknown,combined:boolean){
 if(!record(value)||!date(value.createdAt)||!centralUUID(value.id))return false;
 if(!Object.hasOwn(value,'positions'))return fields(value,['createdAt','id']);
 if(!combined||!fields(value,['createdAt','id','positions'])||!record(value.positions))return false;
 return Object.entries(value.positions).every(([company,v])=>centralCompany(company)&&record(v)&&fields(v,['createdAt','id'])&&date(v.createdAt)&&centralUUID(v.id));
}
export function parseCentralQuery(q:URLSearchParams){
 const company=q.get('company');assert(company==='all'||centralCompany(company),'INVALID_COMPANY');
 const requestId=q.get('request_id');assert(requestId===null||centralUUID(requestId),'INVALID_REQUEST');
 const search=q.get('search')||'';assert(search.length<=80&&!/[\u0000-\u001f]/.test(search),'INVALID_SEARCH');
 const payload:Record<string,unknown>={search,limit:30};
 const receiptKey=q.get('receipt_key');
 if(receiptKey!==null){assert(centralUUID(receiptKey)&&requestId!==null&&company!=='all','INVALID_RECEIPT');payload.receiptKey=receiptKey;}
 for(const key of ['service','paymentState','workState'] as const){const value=q.get(key);if(value)payload[key]=value;}
 assert(!payload.service||centralService(payload.service));
 assert(!payload.paymentState||['not_submitted','submitted','approved','rejected','refunded'].includes(String(payload.paymentState)));
 assert(!payload.workState||['waiting','in_progress','completed'].includes(String(payload.workState)));
 if(q.get('cursor')){let cursor:unknown;try{cursor=JSON.parse(q.get('cursor')!);}catch{throw new CentralInputError('INVALID_CURSOR');}assert(validCentralCursor(cursor,company==='all'),'INVALID_CURSOR');payload.cursor=cursor;}
 return {company:company as CentralScope,requestId,payload};
}

/** Conservative wire validation: malformed snapshots never become an editable permission source. */
const nullableText=(v:unknown,max=500)=>v===null||printable(v,max);
const nullableDate=(v:unknown)=>v===null||date(v);
export function verifyCentralConfig(c:unknown):c is CentralConfig{
 if(!record(c)||!centralCompany(c.company)||!integer(c.revision,1)||!['featureEnabled','enforcementEnabled','dispatchEnabled','notificationDestinationConfigured'].every(k=>typeof c[k]==='boolean')||!printable(c.officeName,160)||!nullableText(c.contact,160)||!record(c.rates))return false;
 if(c.notificationDestination!==undefined&&c.notificationDestination!==null&&!(typeof c.notificationDestination==='string'&&/^[1-9]\d{7,14}$/.test(c.notificationDestination)))return false;
 if(c.clinic!==null&&(!record(c.clinic)||!printable(c.clinic.name,200)||!printable(c.clinic.address,500)||!printable(c.clinic.reportingInstructions,500)||(c.clinic.contact!==undefined&&!printable(c.clinic.contact,160))))return false;
 return centralServices.every(s=>record(c.rates)&&(c.rates[s]===null||record(c.rates[s])&&integer(c.rates[s].amountMinor,1)&&centralUUID(c.rates[s].version)));
}
export function verifyCentralOrder(o:unknown):o is CentralOrderRecord{
 if(!record(o)||!centralUUID(o.id)||!centralCompany(o.company)||!centralService(o.service)||!integer(o.revision,1)||!date(o.createdAt)||!printable(o.reference,100)||!printable(o.candidateName,160)||typeof o.passportNo!=='string'||!/^[A-Z0-9-]{4,24}$/.test(o.passportNo)||(o.passportId!==null&&!(typeof o.passportId==='string'&&/^[1-9]\d{0,17}$/.test(o.passportId))))return false;
 if((o.cycle!==undefined&&!integer(o.cycle,1))||(o.isCurrent!==undefined&&typeof o.isCurrent!=='boolean')||(o.successorId!==undefined&&o.successorId!==null&&(!centralUUID(o.successorId)||o.successorId===o.id))||(o.isCurrent===true&&o.successorId!=null))return false;
 const f=o.fee,w=o.work,t=o.takamul,d=o.delivery;
 if(!record(f)||!['not_submitted','submitted','approved','rejected','refunded'].includes(String(f.state))||f.currency!=='BDT'||!(f.amountMinor===null||integer(f.amountMinor,1))||!(f.rateVersion===null||centralUUID(f.rateVersion))||!(f.method===null||['pending','manual'].includes(String(f.method)))||!nullableText(f.reference,160)||!nullableDate(f.approvedAt)||!(f.approvedBy===null||centralUUID(f.approvedBy))||!nullableText(f.evidenceReference,500))return false;
 if((f.amountMinor===null)!==(f.rateVersion===null)||['approved','refunded'].includes(String(f.state))&&(!f.approvedAt||!f.approvedBy||!f.evidenceReference||!f.amountMinor))return false;
 if(!record(w)||typeof w.held!=='boolean'||!['waiting','in_progress','completed'].includes(String(w.state))||!nullableText(w.holdReason)||!nullableText(w.completionProof)||w.held!==(w.holdReason!==null)||(w.state==='completed'&&!w.completionProof))return false;
 if(!Array.isArray(o.documents)||o.documents.length>10||o.documents.some(x=>!record(x)||!centralUUID(x.id)||!['passport_copy','payment_slip'].includes(String(x.kind))||!['application/pdf','image/png','image/jpeg'].includes(String(x.mime))||!integer(x.size,8)||x.size>centralDocumentMaxBytes||typeof x.sha256!=='string'||!/^[0-9a-f]{64}$/.test(x.sha256)||!date(x.createdAt)))return false;
 if(!record(t)||!nullableDate(t.releasedAt)||!(t.releasedBy===null||centralUUID(t.releasedBy))||!(t.result===null||['passed','failed','not_applicable'].includes(String(t.result)))||!nullableText(t.resultProof))return false;
 if(d!==null&&(!record(d)||!centralUUID(d.id)||!['queued','sending','sent','failed','uncertain'].includes(String(d.state))||!integer(d.attempt)||!nullableText(d.providerMessageId,200)||!nullableText(d.lastError,500)||typeof d.setupRequired!=='boolean'||d.state==='sent'&&!d.providerMessageId))return false;
 const cr=o.commandReceipt,wr=o.workflowReceipt;
 if(cr!==undefined&&cr!==null&&(!record(cr)||!centralUUID(cr.idempotencyKey)||!['upload','reserve_document',...centralCommands].includes(String(cr.command))||!integer(cr.revision,1)||Number(cr.revision)>o.revision))return false;
 if(wr!==undefined&&wr!==null&&(!record(wr)||!centralUUID(wr.idempotencyKey)||!integer(wr.revision,1)||Number(wr.revision)>o.revision||wr.passportId!==o.passportId||!date(wr.appliedAt)||!printable(wr.evidenceReference,500,3)||!record(wr.patch)||Object.keys(wr.patch).length<1||Object.keys(wr.patch).length>20||Object.entries(wr.patch).some(([k,v])=>!/^[a-z_]{2,50}$/.test(k)||!(v===null||typeof v==='boolean'||printable(v,500)))))return false;
 return Array.isArray(o.exceptions)&&o.exceptions.length<=50&&o.exceptions.every(e=>record(e)&&centralUUID(e.id)&&['passport_entry','medical_referral','takamul_start','mofa_submit','manpower_apply'].includes(String(e.action))&&printable(e.reason,500,10)&&date(e.expiresAt)&&nullableDate(e.revokedAt));
}
export function verifyCentralSnapshot(input:unknown,scope:CentralScope):input is CentralSnapshot{
 if(!record(input)||!record(input.context)||input.context.company!==scope||!['master','company'].includes(String(input.context.role))||!centralUUID(input.context.userId)||!Array.isArray(input.orders)||input.orders.length>50)return false;
 if(scope==='all'&&input.context.role!=='master')return false;
 const receipt=input.context.receipt;
 if(receipt!==undefined&&receipt!==null){
  if(!record(receipt)||!centralUUID(receipt.idempotencyKey)||!centralUUID(receipt.requestId)||!['upload_expired','upload','reserve_document',...centralCommands].includes(String(receipt.command))||!integer(receipt.revision,1)||receipt.applied!==(receipt.command!=='upload_expired')||(receipt.expectedRevision!==undefined&&!integer(receipt.expectedRevision)))return false;
  const r=receipt.reservation;
  if(r!==undefined&&(!record(r)||!centralUUID(r.id)||!['passport_copy','payment_slip'].includes(String(r.kind))||!['application/pdf','image/png','image/jpeg'].includes(String(r.mime))||!integer(r.size,8)||r.size>centralDocumentMaxBytes||typeof r.sha256!=='string'||!/^[0-9a-f]{64}$/.test(r.sha256)||!date(r.expiresAt)))return false;
  if(['upload_expired','reserve_document'].includes(String(receipt.command))&&(!r||!integer(receipt.expectedRevision,1)))return false;
 }
 const configs=Array.isArray(input.config)?input.config:[input.config];
 const unavailable=input.unavailable??[];
 if(!Array.isArray(unavailable)||unavailable.some(c=>!centralCompany(c))||new Set(unavailable).size!==unavailable.length||unavailable.length&&(scope!=='all'||input.nextCursor!==null)||configs.some(c=>record(c)&&unavailable.includes(c.company)))return false;
 if(!configs.length||configs.length!==(scope==='all'?centralCompanies.length-unavailable.length:1)||configs.some(c=>!verifyCentralConfig(c)||(scope!=='all'&&c.company!==scope)))return false;
 if(new Set(configs.map(c=>(c as Record<string,unknown>).company)).size!==configs.length)return false;
 if(input.orders.some(o=>!verifyCentralOrder(o)||unavailable.includes(o.company)||(scope!=='all'&&o.company!==scope)))return false;
 return input.nextCursor===null||validCentralCursor(input.nextCursor,scope==='all');
}

export const centralCompanyNames:Record<CentralCompany,string>={alislah:'AL ISLAH',thawabet:'THAWABET',srp:'SRP',mahmuda:'Mahmuda Global',ayman:'AYMAN TOURS & TRAVELS'};
export const centralServiceNames:Record<CentralService,string>={medical:'মেডিক্যাল',takamul:'তাকামুল',manpower:'মানপাওয়ার'};
export const centralDocumentBucket='central-service-documents';
export const centralDocumentMaxBytes=4*1024*1024;
