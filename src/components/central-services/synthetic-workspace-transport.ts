import type {CentralConfig,CentralOrderRecord,CentralCommandResult,CentralEnvelope,CentralSnapshot} from '@/lib/central-services/contracts';
import type {CompanyId} from '@/lib/companies/catalog';
import type {CentralTransport} from './CentralServicesWorkspace';

const companies:CompanyId[]=['alislah','thawabet','srp','mahmuda','ayman'];
const services:CentralOrderRecord['service'][]=['medical','takamul','manpower'];
const uuid=(n:number)=>`20000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const actor=uuid(999),createdAt='2026-10-20T08:00:00.000Z';
const clone=<T,>(value:T):T=>structuredClone(value);
const response=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
type SampleOrder=CentralOrderRecord&{cycle:number;isCurrent:boolean;successorId:string|null};

/**
 * In-memory transport for the development-only real-form preview.
 * No fetch, database, provider, browser storage, real contacts, or customer documents.
 * It is UI exercise data, never evidence of database authorization or a live result.
 */
export function createSyntheticWorkspaceTransport(mode:'office'|'master',onMutation?:()=>boolean):CentralTransport{
 const configs:CentralConfig[]=companies.map((company,i)=>({
  company,revision:1,featureEnabled:true,enforcementEnabled:true,dispatchEnabled:false,
  officeName:`SAMPLE ${company.toUpperCase()}`,clinic:null,contact:null,
  notificationDestinationConfigured:false,notificationDestination:null,
  rates:{medical:{amountMinor:250000,version:uuid(100+i*3)},takamul:{amountMinor:1500000,version:uuid(101+i*3)},manpower:{amountMinor:1200000,version:uuid(102+i*3)}},
 }));
 const orders:SampleOrder[]=companies.flatMap((company,i)=>services.map((service,j)=>{
  const approved=service==='manpower',rate=configs[i].rates[service]!,id=uuid(i*10+j+1);
  return {
   id,reference:`SAMPLE-${company.toUpperCase()}-${j+1}`,company,service,cycle:1,isCurrent:true,successorId:null,
   candidateName:`SAMPLE ${service==='medical'?'রহিম':service==='takamul'?'করিম':'রহমান'} · ${company.toUpperCase()}`,
   passportNo:`SAMPLE${i+1}${j+1}`,passportId:String(i*10+j+1),revision:1,createdAt,
   fee:{state:approved?'approved':'submitted',amountMinor:service==='medical'?null:rate.amountMinor,currency:'BDT',rateVersion:service==='medical'?null:rate.version,method:service==='medical'?'pending':'manual',reference:'SAMPLE submission only',approvedAt:approved?createdAt:null,approvedBy:approved?actor:null,evidenceReference:approved?'SAMPLE verified office receipt':null},
   work:{state:'waiting',held:false,holdReason:null,completionProof:null},
   documents:service==='medical'?[{id:uuid(500+i),kind:'passport_copy',mime:'application/pdf',size:2048,sha256:'a'.repeat(64),createdAt}]:[],
   delivery:service==='medical'?{id:uuid(600+i),state:'queued',attempt:0,providerMessageId:null,lastError:null,setupRequired:true}:null,
   takamul:{releasedAt:null,releasedBy:null,result:null,resultProof:null},exceptions:[],
  };
 }));
 const receipts=new Map<string,{input:string;result:CentralCommandResult}>();
 return async(url,init)=>{
  if(!url.startsWith('/api/central-services?'))throw Error('SYNTHETIC_TRANSPORT_PATH_DENIED');
  const q=new URL(url,'https://synthetic.invalid').searchParams,scope=q.get('company');
  if(!scope||scope!=='all'&&!companies.includes(scope as CompanyId)||scope==='all'&&mode!=='master')return response({error:'CENTRAL_SERVICE_ACCESS_DENIED'},403);
  if(!init?.method||init.method==='GET'){
   if(q.get('view')==='passports')return response({rows:orders.filter(o=>o.company===scope&&o.service==='medical').map(o=>({id:o.passportId,name:o.candidateName,passport_no:o.passportNo,staff:'SAMPLE STAFF'}))});
   if(q.get('view'))return response({error:'SYNTHETIC_DOWNLOAD_DISABLED'},400);
   const query=(q.get('search')||'').toLowerCase();
   const selected=orders.filter(o=>(scope==='all'||o.company===scope)&&(!q.get('request_id')||q.get('request_id')===o.id)&&(!q.get('service')||q.get('service')===o.service)&&(!q.get('paymentState')||q.get('paymentState')===o.fee.state)&&(!query||`${o.candidateName} ${o.passportNo} ${o.reference}`.toLowerCase().includes(query)));
   const previous=q.get('receipt_key')?receipts.get(q.get('receipt_key')!):null;
   const previousInput=previous?JSON.parse(previous.input) as CentralEnvelope:null;
   const previousCompany=previous?.result.order?.company??previous?.result.config?.company;
   const receipt=previous&&previousInput&&previousInput.requestId===q.get('request_id')&&previousCompany===scope?{idempotencyKey:previousInput.idempotencyKey,requestId:previousInput.requestId,command:previousInput.command,expectedRevision:previousInput.expectedRevision,revision:previous.result.order?.revision??previous.result.config!.revision,applied:true as const}:null;
   const snapshot:CentralSnapshot={context:{company:scope as CentralSnapshot['context']['company'],role:mode==='master'?'master':'company',userId:actor,receipt},config:scope==='all'?configs:configs.find(c=>c.company===scope)!,orders:selected,nextCursor:null};
   return response(clone(snapshot));
  }
  if(init.body instanceof FormData){
   const file=init.body.get('file'),requestId=String(init.body.get('requestId')),kind=String(init.body.get('kind')),revision=Number(init.body.get('expectedRevision')),requestKey=String(init.body.get('idempotencyKey'));
   const order=orders.find(o=>o.id===requestId&&o.company===scope);
   if(!order)return response({error:'CENTRAL_SERVICE_ACCESS_DENIED'},403);
   if(!(file instanceof File)||!/^sample[-_. ]/i.test(file.name))return response({error:'SAMPLE_FILE_REQUIRED'},400);
   if(order.fee.state!=='submitted'&&order.fee.state!=='approved')return response({error:'FEE_SUBMISSION_REQUIRED'},409);
   const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('');
   const input=JSON.stringify({requestId,expectedRevision:revision,command:'upload',payload:{kind,sha256},idempotencyKey:requestKey}),prior=receipts.get(requestKey);
   if(prior)return prior.input===input?response({...clone(prior.result),duplicate:true}):response({error:'IDEMPOTENCY_CONFLICT'},409);
   if(order.revision!==revision)return response({error:'REVISION_CONFLICT'},409);
   if(!['passport_copy','payment_slip'].includes(kind))return response({error:'INVALID_DOCUMENT'},400);
   order.documents.push({id:crypto.randomUUID(),kind:kind as 'passport_copy'|'payment_slip',mime:file.type,size:file.size,sha256,createdAt:new Date().toISOString()});order.revision++;
   if(kind==='passport_copy')order.delivery={id:crypto.randomUUID(),state:'queued',attempt:0,providerMessageId:null,lastError:null,setupRequired:true};
   order.commandReceipt={idempotencyKey:requestKey,command:'upload',revision:order.revision};
   const result:CentralCommandResult={order:clone(order),config:null,reservation:null,duplicate:false};receipts.set(requestKey,{input,result:clone(result)});
   if(onMutation?.())throw Error('SAMPLE response lost after in-memory save');
   return response(result);
  }
  if(typeof init.body!=='string')return response({error:'INVALID_CENTRAL_INPUT'},400);
  const envelope=JSON.parse(init.body) as CentralEnvelope,p=envelope.payload,config=configs.find(c=>c.company===scope)!;
  const stored=receipts.get(envelope.idempotencyKey);
  if(stored)return stored.input===init.body?response({...clone(stored.result),duplicate:true}):response({error:'IDEMPOTENCY_CONFLICT'},409);
  let order=orders.find(o=>o.id===envelope.requestId&&o.company===scope)??null;
  let changedConfig:CentralConfig|null=null;
  if(mode!=='master'&&!['create','submit_fee'].includes(envelope.command))return response({error:'MASTER_ONLY'},403);
  if(['save_config','save_rate'].includes(envelope.command)){
   if(config.revision!==envelope.expectedRevision)return response({error:'REVISION_CONFLICT'},409);
   if(envelope.command==='save_rate')config.rates[p.service as CentralOrderRecord['service']]={amountMinor:Number(p.amountMinor),version:crypto.randomUUID()};
   else Object.assign(config,{officeName:p.officeName,contact:p.contact,clinic:p.clinic,notificationDestination:p.notificationDestination,notificationDestinationConfigured:!!p.notificationDestination});
   config.revision++;changedConfig=config;
  }else if(envelope.command==='create'){
   if(order)return response({error:'REQUEST_CHANGED'},409);
   const service=p.service as CentralOrderRecord['service'],passport=orders.find(o=>o.company===scope&&o.passportId===p.passportId);
   if(!services.includes(service)||service!=='medical'&&!passport)return response({error:'INVALID_PASSPORT'},400);
   order={cycle:1,isCurrent:true,successorId:null,id:envelope.requestId,reference:`SAMPLE-NEW-${orders.length+1}`,company:scope as CompanyId,service,candidateName:service==='medical'?String(p.candidateName):passport!.candidateName,passportNo:service==='medical'?String(p.passportNo):passport!.passportNo,passportId:service==='medical'?null:String(p.passportId),revision:1,createdAt:new Date().toISOString(),fee:{state:'not_submitted',amountMinor:null,currency:'BDT',rateVersion:null,method:null,reference:null,approvedAt:null,approvedBy:null,evidenceReference:null},work:{state:'waiting',held:false,holdReason:null,completionProof:null},documents:[],delivery:null,takamul:{releasedAt:null,releasedBy:null,result:null,resultProof:null},exceptions:[]};
   orders.unshift(order);
  }else if(envelope.command==='start_new_cycle'){
   if(!order||order.company!==scope||order.service!=='takamul'||order.takamul.result!=='failed'||!order.isCurrent||order.work.held||order.fee.state==='refunded')return response({error:'RETEST_REVIEW_REQUIRED'},409);
   if(order.revision!==envelope.expectedRevision)return response({error:'REVISION_CONFLICT'},409);
   if(typeof p.newRequestId!=='string'||orders.some(o=>o.id===p.newRequestId)||typeof p.reason!=='string'||p.reason.trim().length<10)return response({error:'INVALID_RETEST_REQUEST'},400);
   const rate=config.rates.takamul;
   const successor:SampleOrder={...clone(order),id:p.newRequestId,reference:`SAMPLE-RETEST-${order.cycle+1}`,revision:1,cycle:order.cycle+1,isCurrent:true,successorId:null,createdAt:new Date().toISOString(),fee:{state:'not_submitted',amountMinor:rate?.amountMinor??null,currency:'BDT',rateVersion:rate?.version??null,method:null,reference:null,approvedAt:null,approvedBy:null,evidenceReference:null},work:{state:'waiting',held:false,holdReason:null,completionProof:null},takamul:{releasedAt:null,releasedBy:null,result:null,resultProof:null},documents:[],exceptions:[],delivery:null,commandReceipt:null,workflowReceipt:null};
   order.isCurrent=false;order.successorId=successor.id;order.revision++;orders.unshift(successor);order=successor;
  }else{
   if(!order)return response({error:'CENTRAL_SERVICE_ACCESS_DENIED'},403);
   if(!order.isCurrent)return response({error:'SERVICE_CYCLE_SUPERSEDED'},409);
   if(order.revision!==envelope.expectedRevision)return response({error:'REVISION_CONFLICT'},409);
   if(envelope.command==='submit_fee'){
    const rate=config.rates[order.service];if(p.method!=='pending'&&!rate)return response({error:'RATE_NOT_CONFIGURED'},409);
    Object.assign(order.fee,{state:'submitted',method:p.method,reference:p.reference,amountMinor:rate?.amountMinor??null,rateVersion:rate?.version??null});
   }else if(envelope.command==='approve_fee'){
    const rate=order.fee.rateVersion?{amountMinor:order.fee.amountMinor,version:order.fee.rateVersion}:config.rates[order.service];
    if(!rate)return response({error:'RATE_NOT_CONFIGURED'},409);
    if(rate.version!==p.expectedRateVersion||rate.amountMinor!==p.expectedAmountMinor)return response({error:'RATE_CHANGED'},409);
    Object.assign(order.fee,{state:'approved',amountMinor:rate.amountMinor,rateVersion:rate.version,approvedAt:new Date().toISOString(),approvedBy:actor,evidenceReference:p.evidenceReference});
   }else if(envelope.command==='reject_fee'){order.fee.state='rejected';order.work.held=true;order.work.holdReason=String(p.reason);
   }else if(envelope.command==='set_hold'){order.work.held=true;order.work.holdReason=String(p.reason);
   }else if(envelope.command==='clear_hold'){order.work.held=false;order.work.holdReason=null;
   }else if(envelope.command==='verify_takamul_result'){order.takamul.result=p.status as 'passed'|'failed'|'not_applicable';order.takamul.resultProof=String(p.proof);
   }else if(envelope.command==='release_takamul'){
    if(order.fee.state!=='approved'||!['passed','not_applicable'].includes(order.takamul.result||''))return response({error:'MASTER_PAYMENT_APPROVAL_REQUIRED'},409);
    order.takamul.releasedAt=new Date().toISOString();order.takamul.releasedBy=actor;
   }else if(['start_work','complete_work','apply_workflow'].includes(envelope.command)){
    if(order.work.held)return response({error:'MASTER_HOLD'},409);
    if(order.service==='medical'?(order.fee.state!=='submitted'&&order.fee.state!=='approved')||!order.documents.some(d=>d.kind==='passport_copy'):order.fee.state!=='approved')return response({error:'MASTER_PAYMENT_APPROVAL_REQUIRED'},409);
    if(envelope.command==='start_work')order.work.state='in_progress';
    if(envelope.command==='complete_work'){order.work.state='completed';order.work.completionProof=String(p.proof);}
    if(envelope.command==='apply_workflow')order.workflowReceipt={idempotencyKey:envelope.idempotencyKey,revision:order.revision+1,passportId:String(p.passportId),patch:clone(p.patch as Record<string,string|boolean|null>),evidenceReference:String(p.evidenceReference),appliedAt:new Date().toISOString()};
   }else if(envelope.command==='grant_exception')order.exceptions.push({id:crypto.randomUUID(),action:p.action as CentralOrderRecord['exceptions'][number]['action'],reason:String(p.reason),expiresAt:String(p.expiresAt),revokedAt:null});
   else if(envelope.command==='revoke_exception'){const exception=order.exceptions.find(e=>e.id===p.exceptionId);if(exception)exception.revokedAt=new Date().toISOString();}
   else if(envelope.command==='authorize_delivery'||envelope.command==='authorize_delivery_retry'){
    if(!config.notificationDestinationConfigured)return response({error:'MEDICAL_DESTINATION_SETUP_REQUIRED'},409);
    if(order.delivery){order.delivery.setupRequired=false;order.delivery.state='queued';}
   }else return response({error:'UNKNOWN_COMMAND'},400);
   order.revision++;
  }
  if(order&&!changedConfig)order.commandReceipt={idempotencyKey:envelope.idempotencyKey,command:envelope.command,revision:order.revision};
  const result:CentralCommandResult={order:changedConfig?null:clone(order),config:changedConfig?clone(changedConfig):null,reservation:null,duplicate:false};
  receipts.set(envelope.idempotencyKey,{input:init.body,result:clone(result)});
  if(onMutation?.())throw Error('SAMPLE response lost after in-memory save');
  return response(result);
 };
}
