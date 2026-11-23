import {agencyKey} from '@/lib/central-dashboard/data';
import {isTargetRole} from '@/lib/access-control/registry';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {validInstant} from '@/lib/audit-center/filters';
import {workflowViews,workflowActions,workflowModules,workflowStatuses,workflowReasons,workflowPriorities,workflowTaskCodes} from './contract';

export const invalid=():never=>{throw new AccessError(400,'INVALID_WORKFLOW_INPUT');};
export function object(v:unknown):v is Record<string,unknown>{return v!==null&&typeof v==='object'&&!Array.isArray(v);}
export function oneOf<T extends string>(list:readonly T[],v:unknown):v is T{return list.some(k=>k===v);}
export function binding(role:unknown,agency:unknown,write=false){
  if(!isTargetRole(role)||(agency!==null&&!agencyKey(agency))||(!agency&&(write||role!=='master_admin')))return invalid();
  return {role,agency};
}
export function readQuery(p:URLSearchParams){
  const fields=['role','agency','view','status','module','page','assignee'];
  if([...p.keys()].some(k=>!fields.includes(k)||p.getAll(k).length!==1))return invalid();
  const scope=binding(p.get('role'),p.get('agency')),view=p.get('view')??'tasks',status=p.get('status'),domain=p.get('module');
  const page=p.get('page')??'0',assignee=p.get('assignee');
  if(!oneOf(workflowViews,view)||(status!==null&&!oneOf(workflowStatuses,status))||(domain!==null&&!oneOf(workflowModules,domain))||
    (assignee!==null&&!isUuid(assignee))||!/^(0|[1-9][0-9]{0,3})$/.test(page)||Number(page)>4000)return invalid();
  return {...scope,view,status,module:domain,page:Number(page),assignee};
}
export type WorkflowQuery=ReturnType<typeof readQuery>;
export function workflowCommand(raw:unknown){
  if(!object(raw)||!oneOf(workflowActions,raw.action)||raw.confirmed!==true||!isUuid(raw.requestId))return invalid();
  const common=['action','requestId','confirmed'],create=raw.action==='create',assignment=create||raw.action==='reassign';
  const fields=[...common,...(create?['module','recordId','sourceRevision','priority','dueAt','receipt','taskCode']:['id','version']),...(assignment?['assigneeId','assigneeRole']:[]),...(['reassign','correct','reject','cancel','withdraw','escalate'].includes(raw.action)?['reason']:[])];
  if(Object.keys(raw).some(k=>!fields.includes(k)))return invalid();
  if(!create&&(!isUuid(raw.id)||!Number.isSafeInteger(raw.version)||Number(raw.version)<1||Number(raw.version)>2147483647))return invalid();
  if(assignment&&(!isUuid(raw.assigneeId)||!isTargetRole(raw.assigneeRole)))return invalid();
  if(fields.includes('reason')&&!oneOf(workflowReasons,raw.reason))return invalid();
  if(create){
    if(!oneOf(workflowModules,raw.module)||!oneOf(workflowPriorities,raw.priority)||
      (raw.dueAt!==undefined&&raw.dueAt!==null&&!validInstant(raw.dueAt)))return invalid();
    if(raw.module==='internal'?raw.recordId!=null:typeof raw.recordId!=='string'||!/^[1-9][0-9]{0,17}$/.test(raw.recordId))return invalid();
    if(raw.module==='internal'?raw.sourceRevision!==undefined:typeof raw.sourceRevision!=='string'||!/^[a-f0-9]{64}$/.test(raw.sourceRevision))return invalid();
    if(raw.taskCode!==undefined && (raw.module!=='internal'||!oneOf(workflowTaskCodes,raw.taskCode)))return invalid();
    if(raw.module==='finance'){
      const t=raw.receipt;
      if(!object(t)||Object.keys(t).length!==3||!isUuid(t.accountId)||typeof t.amount!=='string'||
        !/^(0|[1-9][0-9]{0,10})(\.[0-9]{1,2})?$/.test(t.amount)||Number(t.amount)<=0||Number(t.amount)>10000000000||
        typeof t.revision!=='string'||!/^[a-f0-9]{64}$/.test(t.revision))return invalid();
    }else if(raw.receipt!==undefined)return invalid();
  }
  return raw;
}
