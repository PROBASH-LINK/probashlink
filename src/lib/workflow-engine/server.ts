import 'server-only';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {agencySlugPattern,parseBackfill,parseBoard,parseIntake,parseMatrix,parsePassport,parseProvision,parseQueue,parseRegistry,parseStageUpdate,passportNoPattern,stageKeyPattern,
  type BackfillReport,type BoardSnapshot,type IntakeResult,type MatrixSnapshot,type PassportDetail,type ProvisionResult,type QueueFilter,type QueueSnapshot,type RegistrySnapshot,type StageStatus,type StageUpdateResult} from './contracts';
import {sampleBoard,sampleMatrix,samplePassport,sampleQueue,sampleRegistry} from './sample-data';

import type {EngineMode} from './server-types';

/** 'live' reads the Central project (through the read-only relay on macOS); 'sample' is the labelled preview that
 * stands in only while the engine migration is not installed and only outside Vercel. */
export type {EngineMode};
export type EngineResult<T> = {mode:EngineMode; data:T};
export type MasterActor = Awaited<ReturnType<typeof requireMasterOwner>>;

export class WorkflowEngineError extends AccessError {}

/** Every board page is a Master page: the legacy Master owner guard (Sprint 11 master plus the verified mapping). */
export async function requireWorkflowMaster(request?:Request):Promise<MasterActor> {return requireMasterOwner(request);}

export function sampleDataAllowed(env:NodeJS.ProcessEnv=process.env):boolean {
  return env.NODE_ENV!=='production' && env.VERCEL_ENV===undefined && env.PROBASHLINK_WORKFLOW_BOARD_SAMPLE!=='off';
}

/** Today's calendar date in Asia/Dhaka (YYYY-MM-DD): the board's dates have no time of day. */
export function dhakaToday(now:Date=new Date()):string {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}

type RpcFailure = {code?:string|null; message?:string|null};
export function engineFailure(error:RpcFailure):WorkflowEngineError {
  const code=error.code??'';
  const message=typeof error.message==='string'&&/^[A-Z][A-Z0-9_]{2,90}$/.test(error.message)?error.message:undefined;
  if(code==='PGRST202'||code==='42883')return new WorkflowEngineError(503,'WORKFLOW_ENGINE_NOT_INSTALLED');
  // The macOS development relay refuses an RPC name it was not started with: locally that is "not installed yet".
  if(code.startsWith('LOCAL_')&&sampleDataAllowed())return new WorkflowEngineError(503,'WORKFLOW_ENGINE_NOT_INSTALLED');
  if(code==='42501')return new WorkflowEngineError(403,message??'WORKFLOW_ACCESS_DENIED');
  if(code==='22023')return new WorkflowEngineError(400,message??'INVALID_INPUT');
  if(code==='PT409'||code==='23505'||code==='40001')return new WorkflowEngineError(409,message??'WORKFLOW_CONFLICT');
  if(code==='PT404')return new WorkflowEngineError(404,message??'NOT_FOUND');
  if(code==='55000')return new WorkflowEngineError(503,message??'WORKFLOW_PAUSED');
  return new WorkflowEngineError(503,'WORKFLOW_ENGINE_UNAVAILABLE');
}

async function engineRead<T>(actor:MasterActor,name:string,args:Record<string,unknown>,parse:(value:unknown)=>T,sample:()=>T|null):Promise<EngineResult<T>> {
  const {data,error}=await actor.supabase.rpc(name,args);
  if(error){
    const failure=engineFailure(error);
    if(failure.code==='WORKFLOW_ENGINE_NOT_INSTALLED'&&sampleDataAllowed()){
      const fallback=sample();
      if(fallback===null)throw new WorkflowEngineError(404,'NOT_FOUND');
      return {mode:'sample',data:fallback};
    }
    throw failure;
  }
  return {mode:'live',data:parse(data)};
}

export function readRegistry(actor:MasterActor):Promise<EngineResult<RegistrySnapshot>> {
  return engineRead(actor,'app_workflow_registry',{},parseRegistry,sampleRegistry);
}
export function readMatrix(actor:MasterActor):Promise<EngineResult<MatrixSnapshot>> {
  return engineRead(actor,'app_workflow_board_read',{p_company:'all',p_payload:'{}'},parseMatrix,sampleMatrix);
}
export function readBoard(actor:MasterActor,company:string):Promise<EngineResult<BoardSnapshot>> {
  assertSlug(company);
  return engineRead(actor,'app_workflow_board_read',{p_company:company,p_payload:'{}'},(value)=>parseBoard(value,company),()=>sampleBoard(company));
}
export function readQueue(actor:MasterActor,company:string,stage:string,filter:QueueFilter={}):Promise<EngineResult<QueueSnapshot>> {
  assertSlug(company);assertStage(stage);
  const payload:QueueFilter={};
  if(filter.status)payload.status=filter.status;
  if(filter.search)payload.search=filter.search.slice(0,80);
  if(filter.limit)payload.limit=filter.limit;
  if(filter.cursor)payload.cursor=filter.cursor;
  return engineRead(actor,'app_workflow_queue_read',{p_company:company,p_stage:stage,p_payload:JSON.stringify(payload)},(value)=>parseQueue(value,company,stage),()=>sampleQueue(company,stage,payload));
}
export function readPassport(actor:MasterActor,company:string,passportId:string):Promise<EngineResult<PassportDetail>> {
  assertSlug(company);
  return engineRead(actor,'app_workflow_passport_read',{p_company:company,p_passport:passportId},(value)=>parsePassport(value,company),()=>samplePassport(company,passportId));
}

async function engineWrite<T>(actor:MasterActor,name:string,args:Record<string,unknown>,parse:(value:unknown)=>T):Promise<T> {
  const {data,error}=await actor.supabase.rpc(name,args);
  if(error)throw engineFailure(error);
  return parse(data);
}

export type ProvisionInput = {slug:string; name:string; license?:string|null; logoUrl?:string|null; brandColor?:string|null; kind?:'recruiting'|'travel'|null; requestId:string};
export function provisionAgency(actor:MasterActor,input:ProvisionInput):Promise<ProvisionResult> {
  assertSlug(input.slug);
  return engineWrite(actor,'app_provision_agency',{p_slug:input.slug,p_name:input.name,p_license:input.license??null,p_logo_url:input.logoUrl??null,p_brand_color:input.brandColor??null,p_request:input.requestId,p_kind:input.kind??null},parseProvision);
}
export type StageUpdateInput = {company:string; passportId:string; stage:string; expectedRevision:number; status:StageStatus; scheduledFor?:string|null; note?:string|null; requestId:string};
export function updateStage(actor:MasterActor,input:StageUpdateInput):Promise<StageUpdateResult> {
  assertSlug(input.company);assertStage(input.stage);
  return engineWrite(actor,'app_workflow_stage_update',{p_company:input.company,p_passport:input.passportId,p_stage:input.stage,p_expected_revision:input.expectedRevision,p_status:input.status,
    p_scheduled_for:input.scheduledFor??null,p_note:input.note??null,p_request:input.requestId},parseStageUpdate);
}
export type IntakeInput = {company:string; passportNo:string; candidateName:string; country?:string|null; staffName?:string|null; requestId:string};
export function intakePassport(actor:MasterActor,input:IntakeInput):Promise<IntakeResult> {
  assertSlug(input.company);
  if(!passportNoPattern.test(input.passportNo.toUpperCase()))throw new WorkflowEngineError(400,'INVALID_PASSPORT_NO');
  const payload:Record<string,string>={passportNo:input.passportNo.toUpperCase(),candidateName:input.candidateName};
  if(input.country)payload.country=input.country;
  if(input.staffName)payload.staffName=input.staffName;
  return engineWrite(actor,'app_workflow_passport_intake',{p_company:input.company,p_payload:payload,p_request:input.requestId},parseIntake);
}

/** Phase 4: the AL ISLAH legacy rows into the engine. A dry run only reports; apply needs the owner's word first. */
export function backfillAlislah(actor:MasterActor,dryRun:boolean):Promise<BackfillReport> {
  return engineWrite(actor,'app_workflow_backfill_alislah',{p_dry_run:dryRun},parseBackfill);
}

function assertSlug(value:string){if(!agencySlugPattern.test(value)||value.length>60)throw new WorkflowEngineError(404,'COMPANY_NOT_FOUND');}
function assertStage(value:string){if(!stageKeyPattern.test(value))throw new WorkflowEngineError(404,'STAGE_NOT_FOUND');}
