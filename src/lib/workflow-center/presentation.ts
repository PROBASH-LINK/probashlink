import {isTargetRole} from '@/lib/access-control/registry';
import type {Authority} from '@/lib/access-control/policy';
import {isUuid} from '@/lib/security/policy';
import {agencyKey} from '@/lib/central-dashboard/data';
import {validInstant} from '@/lib/audit-center/filters';
import {AccessError} from '@/lib/security/access';
import {object,oneOf,type WorkflowQuery} from './validation';
import {workflowModules,workflowStatuses,workflowActions,workflowPriorities,workflowTaskCodes,workflowReasons,
  type WorkflowMetaDraft,type WorkflowPage,type WorkflowTask,type WorkflowSource,type WorkflowRecipient,type WorkflowReminder,type WorkflowHistory} from './contract';

export function unavailable():never {throw new AccessError(503,'WORKFLOW_SOURCE_UNAVAILABLE');}
const uuid=(v:unknown)=>isUuid(v)?v:unavailable();
const role=(v:unknown)=>isTargetRole(v)?v:unavailable();
const domain=(v:unknown)=>oneOf(workflowModules,v)?v:unavailable();
const status=(v:unknown)=>oneOf(workflowStatuses,v)?v:unavailable();
const priority=(v:unknown)=>oneOf(workflowPriorities,v)?v:unavailable();
const instant=(v:unknown)=>validInstant(v)?v:unavailable();
const number=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:unavailable();
const bool=(v:unknown)=>typeof v==='boolean'?v:unavailable();
const code=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(v)?v:unavailable();
const label=(v:unknown)=>typeof v==='string'&&v.trim()&&v.length<=180&&!/[\u0000-\u001f\u007f]/.test(v)?v:unavailable();
const record=(v:unknown)=>typeof v==='string'&&/^[1-9][0-9]{0,17}$/.test(v)?v:unavailable();
const nullable=<T>(v:unknown,check:(x:unknown)=>T)=>v===null?null:check(v);
function tenant(v:unknown,q:WorkflowQuery){return agencyKey(v)&&(q.agency===null||q.agency===v)?v:unavailable();}
function validOptions<T extends string>(v:unknown,options:readonly T[]){
  if(!Array.isArray(v)||v.length>options.length||new Set(v).size!==v.length||!v.every(x=>oneOf(options,x)))return unavailable();
  return v as T[];
}
function task(x:Record<string,unknown>,q:WorkflowQuery,writes:boolean):WorkflowTask{
  const rowModule=domain(x.module);
  if(q.module!==null&&rowModule!==q.module||q.status!==null&&x.status!==q.status||q.assignee!==null&&x.assigneeId!==q.assignee)return unavailable();
  let receipt=null;
  if(x.receipt!=null){
    const t=x.receipt;
    if(!object(t)||rowModule!=='finance'||typeof t.amount!=='string'||!/^\d{1,11}\.\d\d$/.test(t.amount)||typeof t.accountRef!=='string'||!/^[a-f0-9]{12}$/.test(t.accountRef))return unavailable();
    receipt={amount:t.amount,accountId:nullable(t.accountId,uuid),accountRef:t.accountRef};
  }
  if((rowModule==='internal')!==(x.recordId===null))return unavailable();
  return {id:uuid(x.id),agencyId:tenant(x.agencyId,q),module:rowModule,recordId:nullable(x.recordId,record),status:status(x.status),version:number(x.version),
    taskCode:x.taskCode==null?null:oneOf(workflowTaskCodes,x.taskCode)?x.taskCode:unavailable(),creatorId:uuid(x.creatorId),assigneeId:uuid(x.assigneeId),
    assigneeRole:role(x.assigneeRole),priority:priority(x.priority),dueAt:nullable(x.dueAt,instant),submittedBy:nullable(x.submittedBy,uuid),
    verifiedBy:nullable(x.verifiedBy,uuid),decidedBy:nullable(x.decidedBy,uuid),createdAt:instant(x.createdAt),updatedAt:instant(x.updatedAt),
    actions:writes?validOptions(x.actions,workflowActions):[],sourceState:code(x.sourceState),escalated:bool(x.escalated),receipt};
}
function history(x:Record<string,unknown>,q:WorkflowQuery):WorkflowHistory{
  return {id:code(x.id),taskId:uuid(x.taskId),agencyId:tenant(x.agencyId,q),module:domain(x.module),actorId:uuid(x.actorId),actorRole:role(x.actorRole),
    action:oneOf(workflowActions,x.action)?x.action:unavailable(),at:instant(x.at),previousStatus:nullable(x.previousStatus,status),status:status(x.status),
    version:number(x.version),priorAssigneeId:nullable(x.priorAssigneeId,uuid),assigneeId:uuid(x.assigneeId),
    reason:x.reason===null?null:oneOf(workflowReasons,x.reason)?x.reason:unavailable(),requestId:uuid(x.requestId)};
}
function source(x:Record<string,unknown>,q:WorkflowQuery):WorkflowSource{
  if(q.module!==x.module||typeof x.revision!=='string'||!/^[a-f0-9]{64}$/.test(x.revision))return unavailable();
  return {id:record(x.id),module:domain(x.module),label:label(x.label),state:code(x.state),revision:x.revision};
}
function recipient(x:Record<string,unknown>,q:WorkflowQuery):WorkflowRecipient{
  if(!object(x.workload)||!q.agency||x.agencyId!==q.agency||x.userId!==x.id)return unavailable();
  const id=uuid(x.id);
  return {id,userId:id,agencyId:q.agency,role:role(x.role),label:label(x.label),
    workload:{open:number(x.workload.open),overdue:number(x.workload.overdue),completed:number(x.workload.completed)}};
}
function reminder(x:Record<string,unknown>,q:WorkflowQuery):WorkflowReminder{
  if(typeof x.id!=='string'||!/^[a-f0-9]{64}$/.test(x.id)||x.recipientRole!==q.role||x.delivery!=='internal'||!oneOf(['self','escalation'] as const,x.scope))return unavailable();
  let metaDraft:WorkflowMetaDraft|null=null;
  if(x.metaDraft!=null){
    const d=x.metaDraft;
    if(x.module!=='inquiry'||x.scope!=='self'||!['due_soon','overdue'].includes(String(x.kind))||x.metaBlocker!=='template_confirmation_required'||
      !object(d)||d.state!=='draft'||d.purpose!=='requested_followup'||d.language!=='bn'||d.templateStatus!=='provider_confirmation_required')return unavailable();
    metaDraft={state:d.state,purpose:d.purpose,language:d.language,templateStatus:d.templateStatus};
  }
  return {id:x.id,metaDraft,taskId:uuid(x.taskId),version:number(x.version),scope:x.scope,agencyId:tenant(x.agencyId,q),module:domain(x.module),kind:code(x.kind),dueAt:nullable(x.dueAt,instant),
    recipientRole:role(x.recipientRole),status:status(x.status),priority:priority(x.priority),delivery:x.delivery,metaBlocker:x.metaBlocker==null?null:code(x.metaBlocker)};
}
export function workflowPage(raw:unknown,q:WorkflowQuery,viewer:Authority,writesEnabled:boolean):WorkflowPage{
  if(!object(raw)||raw.role!==q.role||raw.userId!==viewer.userId||raw.agencyId!==q.agency||raw.view!==q.view||
    !oneOf(['available','partial','empty','denied','unavailable'] as const,raw.state)||!Array.isArray(raw.items)||raw.items.length>25||!object(raw.summary))return unavailable();
  const counts=raw.summary;
  const items=raw.items.map(x=>{
    if(!object(x))return unavailable();
    switch(q.view){
      case 'sources':return source(x,q);
      case 'recipients':return recipient(x,q);
      case 'history':return history(x,q);
      case 'reminders':return reminder(x,q);
      default:return task(x,q,writesEnabled);
    }
  });
  if((['empty','denied','unavailable'].includes(raw.state)&&items.length)||raw.state==='empty'&&raw.total!==0)return unavailable();
  return {role:q.role,userId:viewer.userId,agencyId:q.agency,asOf:instant(raw.asOf),view:q.view,state:raw.state,total:nullable(raw.total,number),
    hasMore:bool(raw.hasMore),items,summary:{total:nullable(counts.total,number),mine:nullable(counts.mine,number),pending:nullable(counts.pending,number),
      overdue:nullable(counts.overdue,number),completed:nullable(counts.completed,number)},createModules:writesEnabled?validOptions(raw.createModules,workflowModules):[],
    canAssign:writesEnabled&&bool(raw.canAssign),writesEnabled};
}
