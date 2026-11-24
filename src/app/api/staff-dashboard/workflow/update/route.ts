import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {staffBody} from '@/lib/staff-dashboard/data-http';
import {invalid,keysOnly,revision,staffRpcError,unavailable} from '@/lib/staff-dashboard/data';
import {workflowActor,workflowInput,workflowValue} from '@/lib/staff-dashboard/data-workflow';
export const dynamic='force-dynamic';
export async function POST(request:Request){
  try{
    const b=await staffBody(request),scope=workflowInput(b.role,b.agency,b.section,b.id);
    if(!keysOnly(b,['role','agency','section','id','value','expected','confirmed'])||b.confirmed!==true||
      !revision(b.expected)||!workflowValue(scope.section,b.value))return invalid();
    const {client}=await workflowActor(request,scope);
    const {data,error}=await client.rpc('s15_staff_workflow_update',{p_role:scope.role,p_agency:scope.agency,p_section:scope.section,
      p_id:scope.id,p_value:b.value,p_expected:b.expected,p_confirmed:true});
    if(error)return staffRpcError(error.code,error.message);
    if(!data||data.ok!==true||data.role!==scope.role||data.agencyId!==scope.agency||data.section!==scope.section||
      data.id!==scope.id||data.value!==b.value)return unavailable();
    return Response.json({ok:true,role:scope.role,agencyId:scope.agency,section:scope.section,id:scope.id,value:b.value},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
