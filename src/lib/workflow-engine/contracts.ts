/** Wire contracts of the Hybrid Workflow Engine RPCs (migration 20261128120000). Pure: shared by server pages,
 * the API route, the browser components and the tests. Every parser fails closed on a shape it does not know. */

export const stageStatuses = ['pending','scheduled','in_progress','done','failed','not_applicable'] as const;
export type StageStatus = typeof stageStatuses[number];
export type StageKind = 'paid_service' | 'processing';
export type ActorSource = 'master' | 'grant' | 'legacy';

export type StageCatalogEntry = {key:string; labelBn:string; labelEn:string; country:string; position:number; kind:StageKind; validityDays:number|null; stuckAfterDays:number|null; active:boolean};
export type StageCount = {pending:number; scheduled:number; inProgress:number; done:number; failed:number; notApplicable:number; open:number; overdue:number; stuck:number; expiring:number};
export type AgencyCard = {
  id:string; name:string; license:string|null; logoUrl:string|null; brandColor:string|null; active:boolean; position:number;
  configured:boolean; legacyFeeStages:string[]; accessState:'active'|'suspended'; ratesMissing:string[]; passports:number;
  counts:Record<string,StageCount>;
};
export type BoardContext = {userId:string; company:string; role:string; master:boolean; canEdit:boolean; source:ActorSource};
export type RegistrySnapshot = {master:boolean; userId:string; agencies:AgencyCard[]; catalog:StageCatalogEntry[]};
export type MatrixSnapshot = {context:BoardContext; catalog:StageCatalogEntry[]; agencies:AgencyCard[]};
export type BoardSnapshot = {context:BoardContext; catalog:StageCatalogEntry[]; agency:AgencyCard};
export type QueueItem = {
  stateId:number; passportId:string; passportNo:string; candidateName:string; staffName:string|null; legacyPassportId:number|null;
  status:StageStatus; scheduledFor:string|null; statusSince:string; note:string|null; orderId:string|null; revision:number; updatedAt:string; overdue:boolean;
};
export type QueueStage = {key:string; labelBn:string; labelEn:string; kind:StageKind};
export type QueueFilter = {status?:'open'|'all'|StageStatus; search?:string; limit?:number; cursor?:number};
export type QueueSnapshot = {context:BoardContext; stage:QueueStage; items:QueueItem[]; nextCursor:number|null; canEdit:boolean};
export type PassportStage = {stage:string; labelBn:string; labelEn:string; kind:StageKind; position:number; status:StageStatus; scheduledFor:string|null; statusSince:string; note:string|null; orderId:string|null; revision:number};
export type PassportEvent = {id:number; stage:string; previousStatus:StageStatus|null; status:StageStatus; previousScheduledFor:string|null; scheduledFor:string|null; note:string|null; actor:string|null; source:string; at:string};
export type PassportDetail = {
  context:BoardContext;
  passport:{id:string; passportNo:string; candidateName:string; country:string; staffName:string|null; legacyPassportId:number|null; createdAt:string};
  stages:PassportStage[]; events:PassportEvent[];
};
export type StageState = {stage:string; status:StageStatus; scheduledFor:string|null; note:string|null; revision:number; statusSince:string};
export type StageUpdateResult = {ok:true; legacySynced:boolean; state:StageState};
export type IntakeResult = {ok:true; passport:{id:string; passportNo:string; candidateName:string; country:string; staffName:string|null}};
export type ProvisionResult = {ok:true; created:boolean; agency:Omit<AgencyCard,'counts'>};
export type BackfillAnomaly = {passportId:number; stage:string|null; note:string};
export type BackfillReport = {dryRun:boolean; passports:number; byStageStatus:Record<string,number>; anomalies:BackfillAnomaly[]};

export const agencySlugPattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const stageKeyPattern = /^[a-z][a-z0-9_]{1,31}$/;
export const passportNoPattern = /^[A-Z0-9-]{4,24}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export class WorkflowContractError extends Error {
  readonly field:string;
  constructor(field:string) {super('WORKFLOW_CONTRACT_'+field.toUpperCase().replace(/[^A-Z0-9]+/g,'_'));this.field=field;}
}

const isRecord = (value:unknown):value is Record<string,unknown> => typeof value==='object' && value!==null && !Array.isArray(value);
function record(value:unknown,field:string):Record<string,unknown> {if(!isRecord(value))throw new WorkflowContractError(field);return value;}
function text(value:unknown,field:string,max=500):string {if(typeof value!=='string'||value.length>max)throw new WorkflowContractError(field);return value;}
function optionalText(value:unknown,field:string,max=500):string|null {return value==null?null:text(value,field,max);}
function count(value:unknown,field:string):number {if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw new WorkflowContractError(field);return value;}
function optionalCount(value:unknown,field:string):number|null {return value==null?null:count(value,field);}
function flag(value:unknown,field:string):boolean {if(typeof value!=='boolean')throw new WorkflowContractError(field);return value;}
function list<T>(value:unknown,field:string,item:(entry:unknown,index:number)=>T,max=1000):T[] {
  if(!Array.isArray(value)||value.length>max)throw new WorkflowContractError(field);
  return value.map(item);
}
function status(value:unknown,field:string):StageStatus {
  if(typeof value!=='string'||!(stageStatuses as readonly string[]).includes(value))throw new WorkflowContractError(field);
  return value as StageStatus;
}
function kind(value:unknown,field:string):StageKind {if(value!=='paid_service'&&value!=='processing')throw new WorkflowContractError(field);return value;}
function uuid(value:unknown,field:string):string {const v=text(value,field,36);if(!uuidPattern.test(v))throw new WorkflowContractError(field);return v;}
function date(value:unknown,field:string):string|null {if(value==null)return null;const v=text(value,field,10);if(!datePattern.test(v))throw new WorkflowContractError(field);return v;}
function timestamp(value:unknown,field:string):string {const v=text(value,field,64);if(!Number.isFinite(Date.parse(v)))throw new WorkflowContractError(field);return v;}
function slug(value:unknown,field:string):string {const v=text(value,field,60);if(!agencySlugPattern.test(v))throw new WorkflowContractError(field);return v;}
function stageKey(value:unknown,field:string):string {const v=text(value,field,32);if(!stageKeyPattern.test(v))throw new WorkflowContractError(field);return v;}

export function parseCatalogEntry(value:unknown):StageCatalogEntry {
  const c=record(value,'catalog');
  return {key:stageKey(c.key,'catalog.key'),labelBn:text(c.labelBn,'catalog.labelBn',80),labelEn:text(c.labelEn,'catalog.labelEn',80),country:text(c.country,'catalog.country',60),
    position:count(c.position,'catalog.position'),kind:kind(c.kind,'catalog.kind'),validityDays:optionalCount(c.validityDays,'catalog.validityDays'),
    stuckAfterDays:optionalCount(c.stuckAfterDays,'catalog.stuckAfterDays'),active:flag(c.active,'catalog.active')};
}
export function parseCatalog(value:unknown):StageCatalogEntry[] {return list(value,'catalog',parseCatalogEntry,200);}

export function parseStageCount(value:unknown):StageCount {
  const c=record(value,'counts');
  const n=(key:keyof StageCount)=>count(c[key],'counts.'+key);
  return {pending:n('pending'),scheduled:n('scheduled'),inProgress:n('inProgress'),done:n('done'),failed:n('failed'),notApplicable:n('notApplicable'),open:n('open'),overdue:n('overdue'),stuck:n('stuck'),expiring:n('expiring')};
}
function parseCounts(value:unknown):Record<string,StageCount> {
  const c=record(value,'counts');
  const result:Record<string,StageCount>={};
  for(const [key,entry] of Object.entries(c))result[stageKey(key,'counts.key')]=parseStageCount(entry);
  return result;
}
export function parseAgency(value:unknown,withCounts:true):AgencyCard;
export function parseAgency(value:unknown,withCounts:false):Omit<AgencyCard,'counts'>;
export function parseAgency(value:unknown,withCounts:boolean):AgencyCard|Omit<AgencyCard,'counts'> {
  const a=record(value,'agency');
  const accessState:'active'|'suspended'|null=a.accessState==='suspended'?'suspended':a.accessState==='active'?'active':null;
  if(!accessState)throw new WorkflowContractError('agency.accessState');
  const card={id:slug(a.id,'agency.id'),name:text(a.name,'agency.name',120),license:optionalText(a.license,'agency.license',80),logoUrl:optionalText(a.logoUrl,'agency.logoUrl',500),
    brandColor:optionalText(a.brandColor,'agency.brandColor',7),active:flag(a.active,'agency.active'),position:count(a.position,'agency.position'),configured:flag(a.configured,'agency.configured'),
    legacyFeeStages:list(a.legacyFeeStages,'agency.legacyFeeStages',(entry)=>stageKey(entry,'agency.legacyFeeStages'),50),accessState,
    ratesMissing:list(a.ratesMissing,'agency.ratesMissing',(entry)=>stageKey(entry,'agency.ratesMissing'),50),passports:count(a.passports,'agency.passports')};
  if(card.brandColor!==null&&!/^#[0-9A-Fa-f]{6}$/.test(card.brandColor))throw new WorkflowContractError('agency.brandColor');
  return withCounts?{...card,counts:parseCounts(a.counts)}:card;
}
export function parseContext(value:unknown):BoardContext {
  const c=record(value,'context');
  const source=c.source==='master'||c.source==='grant'||c.source==='legacy'?c.source:null;
  if(!source)throw new WorkflowContractError('context.source');
  const company=text(c.company,'context.company',60);
  if(company!=='all'&&!agencySlugPattern.test(company))throw new WorkflowContractError('context.company');
  return {userId:uuid(c.userId,'context.userId'),company,role:text(c.role,'context.role',40),master:flag(c.master,'context.master'),canEdit:flag(c.canEdit,'context.canEdit'),source};
}
export function parseRegistry(value:unknown):RegistrySnapshot {
  const r=record(value,'registry');
  return {master:flag(r.master,'registry.master'),userId:uuid(r.userId,'registry.userId'),agencies:list(r.agencies,'registry.agencies',(entry)=>parseAgency(entry,true),500),catalog:parseCatalog(r.catalog)};
}
export function parseMatrix(value:unknown):MatrixSnapshot {
  const r=record(value,'matrix');
  const context=parseContext(r.context);
  if(context.company!=='all'||!context.master)throw new WorkflowContractError('matrix.context');
  return {context,catalog:parseCatalog(r.catalog),agencies:list(r.agencies,'matrix.agencies',(entry)=>parseAgency(entry,true),500)};
}
export function parseBoard(value:unknown,company:string):BoardSnapshot {
  const r=record(value,'board');
  const context=parseContext(r.context);
  const agency=parseAgency(r.agency,true);
  if(context.company!==company||agency.id!==company)throw new WorkflowContractError('board.company');
  return {context,catalog:parseCatalog(r.catalog),agency};
}
export function parseQueueItem(value:unknown):QueueItem {
  const i=record(value,'item');
  return {stateId:count(i.stateId,'item.stateId'),passportId:uuid(i.passportId,'item.passportId'),passportNo:text(i.passportNo,'item.passportNo',24),candidateName:text(i.candidateName,'item.candidateName',160),
    staffName:optionalText(i.staffName,'item.staffName',120),legacyPassportId:optionalCount(i.legacyPassportId,'item.legacyPassportId'),status:status(i.status,'item.status'),
    scheduledFor:date(i.scheduledFor,'item.scheduledFor'),statusSince:timestamp(i.statusSince,'item.statusSince'),note:optionalText(i.note,'item.note',500),
    orderId:i.orderId==null?null:uuid(i.orderId,'item.orderId'),revision:count(i.revision,'item.revision'),updatedAt:timestamp(i.updatedAt,'item.updatedAt'),overdue:flag(i.overdue,'item.overdue')};
}
export function parseQueue(value:unknown,company:string,stage:string):QueueSnapshot {
  const r=record(value,'queue');
  const context=parseContext(r.context);
  const s=record(r.stage,'queue.stage');
  const entry:QueueStage={key:stageKey(s.key,'queue.stage.key'),labelBn:text(s.labelBn,'queue.stage.labelBn',80),labelEn:text(s.labelEn,'queue.stage.labelEn',80),kind:kind(s.kind,'queue.stage.kind')};
  if(context.company!==company||entry.key!==stage)throw new WorkflowContractError('queue.scope');
  return {context,stage:entry,items:list(r.items,'queue.items',parseQueueItem,101),nextCursor:optionalCount(r.nextCursor,'queue.nextCursor'),canEdit:flag(r.canEdit,'queue.canEdit')};
}
export function parsePassport(value:unknown,company:string):PassportDetail {
  const r=record(value,'passport');
  const context=parseContext(r.context);
  if(context.company!==company)throw new WorkflowContractError('passport.company');
  const p=record(r.passport,'passport.passport');
  return {context,
    passport:{id:uuid(p.id,'passport.id'),passportNo:text(p.passportNo,'passport.passportNo',24),candidateName:text(p.candidateName,'passport.candidateName',160),country:text(p.country,'passport.country',60),
      staffName:optionalText(p.staffName,'passport.staffName',120),legacyPassportId:optionalCount(p.legacyPassportId,'passport.legacyPassportId'),createdAt:timestamp(p.createdAt,'passport.createdAt')},
    stages:list(r.stages,'passport.stages',(entry)=>{const s=record(entry,'passport.stage');return {stage:stageKey(s.stage,'stage.key'),labelBn:text(s.labelBn,'stage.labelBn',80),labelEn:text(s.labelEn,'stage.labelEn',80),kind:kind(s.kind,'stage.kind'),position:count(s.position,'stage.position'),
      status:status(s.status,'stage.status'),scheduledFor:date(s.scheduledFor,'stage.scheduledFor'),statusSince:timestamp(s.statusSince,'stage.statusSince'),note:optionalText(s.note,'stage.note',500),orderId:s.orderId==null?null:uuid(s.orderId,'stage.orderId'),revision:count(s.revision,'stage.revision')};},200),
    events:list(r.events,'passport.events',(entry)=>{const e=record(entry,'passport.event');return {id:count(e.id,'event.id'),stage:stageKey(e.stage,'event.stage'),previousStatus:e.previousStatus==null?null:status(e.previousStatus,'event.previousStatus'),status:status(e.status,'event.status'),
      previousScheduledFor:date(e.previousScheduledFor,'event.previousScheduledFor'),scheduledFor:date(e.scheduledFor,'event.scheduledFor'),note:optionalText(e.note,'event.note',500),actor:e.actor==null?null:uuid(e.actor,'event.actor'),source:text(e.source,'event.source',20),at:timestamp(e.at,'event.at')};},500)};
}
export function parseStageUpdate(value:unknown):StageUpdateResult {
  const r=record(value,'update');
  if(r.ok!==true)throw new WorkflowContractError('update.ok');
  const s=record(r.state,'update.state');
  return {ok:true,legacySynced:flag(r.legacySynced,'update.legacySynced'),state:{stage:stageKey(s.stage,'update.stage'),status:status(s.status,'update.status'),scheduledFor:date(s.scheduledFor,'update.scheduledFor'),note:optionalText(s.note,'update.note',500),revision:count(s.revision,'update.revision'),statusSince:timestamp(s.statusSince,'update.statusSince')}};
}
export function parseIntake(value:unknown):IntakeResult {
  const r=record(value,'intake');
  if(r.ok!==true)throw new WorkflowContractError('intake.ok');
  const p=record(r.passport,'intake.passport');
  return {ok:true,passport:{id:uuid(p.id,'intake.id'),passportNo:text(p.passportNo,'intake.passportNo',24),candidateName:text(p.candidateName,'intake.candidateName',160),country:text(p.country,'intake.country',60),staffName:optionalText(p.staffName,'intake.staffName',120)}};
}
export function parseProvision(value:unknown):ProvisionResult {
  const r=record(value,'provision');
  if(r.ok!==true)throw new WorkflowContractError('provision.ok');
  return {ok:true,created:flag(r.created,'provision.created'),agency:parseAgency(r.agency,false)};
}

export function parseBackfill(value:unknown):BackfillReport {
  const r=record(value,'backfill');
  const by=record(r.byStageStatus,'backfill.byStageStatus');
  const byStageStatus:Record<string,number>={};
  for(const [key,entry] of Object.entries(by)){if(!/^[a-z][a-z0-9_]{1,31}\.[a-z_]{4,16}$/.test(key))throw new WorkflowContractError('backfill.key');byStageStatus[key]=count(entry,'backfill.count');}
  return {dryRun:flag(r.dryRun,'backfill.dryRun'),passports:count(r.passports,'backfill.passports'),byStageStatus,
    anomalies:list(r.anomalies,'backfill.anomalies',(entry)=>{const a=record(entry,'backfill.anomaly');return {passportId:count(a.passportId,'anomaly.passportId'),stage:a.stage==null?null:stageKey(a.stage,'anomaly.stage'),note:text(a.note,'anomaly.note',200)};},5000)};
}

/** The one accent action a queue row shows for its status (docs/design/MASTER-DASHBOARD.md: one primary action). */
export type StageAction = {next:StageStatus; bn:string; en:string; needsDate?:boolean; needsNote?:boolean};
export function primaryStageAction(current:StageStatus,kind:StageKind):StageAction|null {
  if(kind==='paid_service')return null;
  switch(current){
    case 'pending':return {next:'in_progress',bn:'শুরু করুন',en:'Start'};
    case 'scheduled':return {next:'done',bn:'সম্পন্ন',en:'Mark done'};
    case 'in_progress':return {next:'done',bn:'সম্পন্ন',en:'Mark done'};
    case 'failed':return {next:'in_progress',bn:'আবার চেষ্টা',en:'Retry'};
    case 'not_applicable':return {next:'pending',bn:'ফিরিয়ে আনুন',en:'Reopen'};
    case 'done':return null;
  }
}
/** Every other transition the database allows from this status (central_services_private.stage_transition_allowed). */
export function secondaryStageActions(current:StageStatus,kind:StageKind):StageAction[] {
  if(kind==='paid_service')return [];
  const schedule:StageAction={next:'scheduled',bn:'তারিখ দিন',en:'Schedule',needsDate:true};
  const fail:StageAction={next:'failed',bn:'ব্যর্থ',en:'Mark failed',needsNote:true};
  const skip:StageAction={next:'not_applicable',bn:'প্রযোজ্য নয়',en:'Not applicable',needsNote:true};
  const reopen:StageAction={next:'in_progress',bn:'আবার খুলুন',en:'Reopen',needsNote:true};
  const done:StageAction={next:'done',bn:'সম্পন্ন',en:'Mark done'};
  switch(current){
    case 'pending':return [schedule,done,fail,skip];
    case 'scheduled':return [{next:'in_progress',bn:'শুরু করুন',en:'Start'},{next:'scheduled',bn:'তারিখ বদলান',en:'Reschedule',needsDate:true},{next:'pending',bn:'তারিখ বাতিল',en:'Cancel date',needsNote:true},fail,skip];
    case 'in_progress':return [schedule,fail,skip];
    case 'done':return [reopen,fail];
    case 'failed':return [{next:'pending',bn:'অপেক্ষমাণ',en:'Back to pending'},schedule,skip];
    case 'not_applicable':return [];
  }
}
export const statusLabels:Record<StageStatus,readonly [string,string]> = {
  pending:['অপেক্ষমাণ','Pending'],scheduled:['নির্ধারিত','Scheduled'],in_progress:['চলছে','In progress'],done:['সম্পন্ন','Done'],failed:['ব্যর্থ','Failed'],not_applicable:['প্রযোজ্য নয়','Not applicable'],
};
export const statusTones:Record<StageStatus,'muted'|'amber'|'accent'|'green'|'red'> = {pending:'muted',scheduled:'amber',in_progress:'accent',done:'green',failed:'red',not_applicable:'muted'};
