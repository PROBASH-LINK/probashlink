import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {staffRequest} from '@/lib/staff-dashboard/data-http';
import {queryKeys,staffRpcError} from '@/lib/staff-dashboard/data';
import {workflowActor,workflowInput,workflowOptions} from '@/lib/staff-dashboard/data-workflow';
export const dynamic='force-dynamic';
export async function GET(request:Request){
  try{
    const p=staffRequest(request);queryKeys(p,['role','agency','section','id']);
    const scope=workflowInput(p.get('role'),p.get('agency'),p.get('section'),p.get('id'));
    const {client,authority}=await workflowActor(request,scope);
    const {data,error}=await client.rpc('s15_staff_workflow_options',{p_role:scope.role,p_agency:scope.agency,p_section:scope.section,p_id:scope.id});
    if(error)return staffRpcError(error.code,error.message);
    return Response.json(workflowOptions(data,scope,authority.userId),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
