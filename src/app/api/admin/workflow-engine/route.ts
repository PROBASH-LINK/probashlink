import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson,textField} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {stageStatuses,type QueueFilter,type StageStatus} from '@/lib/workflow-engine/contracts';
import {backfillAlislah,intakePassport,provisionAgency,readPassport,readQueue,requireWorkflowMaster,updateStage} from '@/lib/workflow-engine/server';

export const dynamic='force-dynamic';

/** Master-only JSON surface of the Hybrid Workflow Engine. Reads mirror the server pages (queue paging, passport
 * history); writes are the three engine commands. Every call re-runs the Master guard and the database re-checks it. */
export async function GET(request:Request) {
  try {
    if(!workspaceReadOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
    const actor=await requireWorkflowMaster(request);
    const url=new URL(request.url);
    const action=url.searchParams.get('action');
    const company=textField(url.searchParams.get('company'),60);
    if(action==='passport'){
      const id=textField(url.searchParams.get('id'),36);
      if(!isUuid(id))throw new AccessError(400,'INVALID_INPUT');
      const result=await readPassport(actor,company,id);
      return Response.json({mode:result.mode,...result.data},{headers:privateHeaders});
    }
    if(action==='queue'){
      const stage=textField(url.searchParams.get('stage'),32);
      const filter:QueueFilter={};
      const status=url.searchParams.get('status');
      if(status){if(status!=='open'&&status!=='all'&&!(stageStatuses as readonly string[]).includes(status))throw new AccessError(400,'INVALID_INPUT');filter.status=status as QueueFilter['status'];}
      const search=url.searchParams.get('search');
      if(search)filter.search=textField(search,80,false);
      const cursor=url.searchParams.get('cursor');
      if(cursor){if(!/^[1-9]\d{0,17}$/.test(cursor))throw new AccessError(400,'INVALID_INPUT');filter.cursor=Number(cursor);}
      const result=await readQueue(actor,company,stage,filter);
      return Response.json({mode:result.mode,...result.data},{headers:privateHeaders});
    }
    throw new AccessError(400,'INVALID_INPUT');
  } catch(error) {return accessFailure(error);}
}

export async function POST(request:Request) {
  try {
    if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
    const actor=await requireWorkflowMaster(request);
    const body=await readJson(request,4096);
    const requestId=textField(body.requestId,36);
    if(!isUuid(requestId))throw new AccessError(400,'INVALID_INPUT');
    if(body.action==='provision'){
      const kind=body.kind==null||body.kind===''?null:body.kind;
      if(kind!==null&&kind!=='recruiting'&&kind!=='travel')throw new AccessError(400,'INVALID_AGENCY_KIND');
      const result=await provisionAgency(actor,{slug:textField(body.slug,60).toLowerCase(),name:textField(body.name,120),license:optional(body.license,80),logoUrl:optional(body.logoUrl,500),brandColor:optional(body.brandColor,7),kind,requestId});
      return Response.json(result,{headers:privateHeaders});
    }
    if(body.action==='stage_update'){
      const status=textField(body.status,20);
      if(!(stageStatuses as readonly string[]).includes(status))throw new AccessError(400,'INVALID_INPUT');
      const passportId=textField(body.passportId,36);
      if(!isUuid(passportId))throw new AccessError(400,'INVALID_INPUT');
      const expectedRevision=body.expectedRevision;
      if(typeof expectedRevision!=='number'||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw new AccessError(400,'INVALID_INPUT');
      const scheduledFor=optional(body.scheduledFor,10);
      if(scheduledFor!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(scheduledFor))throw new AccessError(400,'INVALID_INPUT');
      const result=await updateStage(actor,{company:textField(body.company,60),passportId,stage:textField(body.stage,32),expectedRevision,status:status as StageStatus,scheduledFor,note:optional(body.note,500),requestId});
      return Response.json(result,{headers:privateHeaders});
    }
    if(body.action==='backfill'){
      if(typeof body.dryRun!=='boolean')throw new AccessError(400,'INVALID_INPUT');
      // Applying the legacy backfill is a one-time data change the owner approves in words; the client sends that confirmation.
      if(!body.dryRun&&body.confirmed!==true)throw new AccessError(400,'CONFIRMATION_REQUIRED');
      const result=await backfillAlislah(actor,body.dryRun);
      return Response.json(result,{headers:privateHeaders});
    }
    if(body.action==='intake'){
      const result=await intakePassport(actor,{company:textField(body.company,60),passportNo:textField(body.passportNo,24),candidateName:textField(body.candidateName,160),country:optional(body.country,60),staffName:optional(body.staffName,120),requestId});
      return Response.json(result,{headers:privateHeaders});
    }
    throw new AccessError(400,'INVALID_INPUT');
  } catch(error) {return accessFailure(error);}
}

function optional(value:unknown,max:number):string|null {
  if(value==null||value==='')return null;
  return textField(value,max,false)||null;
}
