import 'server-only';
import {currentAccess,selectAuthority} from '@/lib/access-control/server';
import {effectivePermissions,type Authority} from '@/lib/access-control/policy';
import {AccessError} from '@/lib/security/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import type {WorkflowAction} from './contract';
import type {binding} from './validation';

export function workflowEntry(v:Authority){
  const keys=effectivePermissions(v);
  return keys.includes('staff.task.view')&&(v.role!=='marketing_staff'||keys.includes('marketing.dashboard.view'));
}
export async function workflowAccess(q:ReturnType<typeof binding>){
  const {client,choices}=await currentAccess();
  const viewer=selectAuthority(choices,q.role,q.role==='master_admin'?null:q.agency);
  if(!workflowEntry(viewer))throw new AccessError(403,'WORKFLOW_ACCESS_DENIED');
  const writesEnabled=process.env.PROBASHLINK_LOCAL_READ_ONLY!=='true'&&!previewRuntime(process.env)&&process.env.VERCEL_ENV!=='preview';
  return {client,viewer,writesEnabled};
}
export function requireWrite(v:Authority,action:WorkflowAction){
  const keys=effectivePermissions(v);
  const allowed=action==='verify'?keys.includes('finance.payment.verify')&&keys.includes('workflow.approve'):
    action==='approve'||action==='reject'||action==='correct'?keys.includes('workflow.approve'):
    action==='reassign'?keys.includes('staff.task.assign'):
    keys.includes('staff.task.edit')||keys.includes('staff.task.assign')||keys.includes('workflow.approve');
  if(!allowed)throw new AccessError(403,'WORKFLOW_ACCESS_DENIED');
}
export function workflowRpcError(e:{code?:string}|null){
  if(!e)return;
  const codes:Record<string,[number,string]>={'28000':[401,'SIGN_IN_REQUIRED'],'42501':[403,'WORKFLOW_ACCESS_DENIED'],
    'P0002':[404,'WORKFLOW_NOT_FOUND'],'22023':[400,'INVALID_WORKFLOW_INPUT'],'22P02':[400,'INVALID_WORKFLOW_INPUT'],
    '40001':[409,'WORKFLOW_CHANGED'],'23505':[409,'WORKFLOW_CONFLICT'],'40P01':[409,'WORKFLOW_CHANGED'],
    '55P03':[409,'WORKFLOW_BUSY'],'55000':[409,'WORKFLOW_ACTION_UNAVAILABLE'],'PGRST202':[503,'WORKFLOW_NOT_INSTALLED']};
  const [status,code]=codes[e.code??'']??[503,'WORKFLOW_SOURCE_UNAVAILABLE'];throw new AccessError(status,code);
}
