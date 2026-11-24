import {AccessError,accessFailure} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {privateHeaders,readJson} from '@/lib/security/http';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {readQuery,binding,workflowCommand,invalid,object,oneOf} from '@/lib/workflow-center/validation';
import {workflowAccess,workflowRpcError,requireWrite} from '@/lib/workflow-center/server';
import {workflowPage,unavailable} from '@/lib/workflow-center/presentation';
import {workflowStatuses,type WorkflowAction} from '@/lib/workflow-center/contract';

export const dynamic='force-dynamic';
export async function GET(request:Request){
  try{
    if(!workspaceReadOrigin(request,process.env.APP_ORIGIN)||request.headers.has('x-organization-id'))throw new AccessError(403,'ORIGIN_DENIED');
    const q=readQuery(new URL(request.url).searchParams);
    const {client,viewer,writesEnabled}=await workflowAccess(q);
    const {data,error}=await client.rpc('s18_workflow_read',{p_role:q.role,p_agency:q.agency,p_view:q.view,p_status:q.status,p_module:q.module,
      p_offset:q.page*25,p_limit:25,p_assignee:q.assignee});
    workflowRpcError(error);
    return Response.json(workflowPage(data,q,viewer,writesEnabled),{headers:privateHeaders});
  }catch(e){return accessFailure(e);}
}
export async function POST(request:Request){
  try{
    if(!workspaceSameOrigin(request,process.env.APP_ORIGIN)||request.headers.has('x-organization-id'))throw new AccessError(403,'ORIGIN_DENIED');
    if(new URL(request.url).search)return invalid();
    const raw=await readJson(request,8192);
    if(Object.keys(raw).length!==4||!isUuid(raw.expectedUserId))return invalid();
    const q=binding(raw.role,raw.agency,true),command=workflowCommand(raw.command);
    const {client,viewer,writesEnabled}=await workflowAccess(q);
    if(viewer.userId!==raw.expectedUserId)throw new AccessError(409,'WORKFLOW_ACCOUNT_CHANGED');
    if(!writesEnabled)throw new AccessError(403,'WORKFLOW_READ_ONLY');
    requireWrite(viewer,command.action as WorkflowAction);
    const {data,error}=await client.rpc('s18_workflow_action',{p_role:q.role,p_agency:q.agency,p_command:command});
    workflowRpcError(error);
    if(!object(data)||data.ok!==true||!isUuid(data.id)||!oneOf(workflowStatuses,data.status)||typeof data.replayed!=='boolean'||
      typeof data.version!=='number'||!Number.isSafeInteger(data.version)||data.version<1||(command.action!=='create'&&data.id!==command.id))return unavailable();
    return Response.json({ok:true,id:data.id,status:data.status,version:data.version,replayed:data.replayed},{headers:privateHeaders});
  }catch(e){return accessFailure(e);}
}
