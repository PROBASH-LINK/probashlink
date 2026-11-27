import { staffRpcError, staffScope, invalid, unavailable } from '@/lib/staff-dashboard/data';
import { staffBody } from '@/lib/staff-dashboard/data-http';
import { requireStaffAuthority } from '@/lib/staff-dashboard/server';
import { parseTaskStatus } from '@/lib/central-dashboard/data';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { privateHeaders } from '@/lib/security/http';
import { AccessError, accessFailure } from '@/lib/security/access';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try {
    const {role,...body}=await staffBody(request);
    const scope=staffScope(role,body.agency);
    let input;try{input=parseTaskStatus(body);}catch{return invalid();}
    const {client,authority,permissions}=await requireStaffAuthority(scope.role,scope.agency,'staff.task.edit');
    if(!permissions.includes('staff.task.view'))throw new AccessError(403,'STAFF_ACCESS_DENIED');
    if(!communicationWritesEnabled())throw new AccessError(403,'STAFF_WRITES_PAUSED');
    const {data,error}=await client.rpc('s15_staff_task_status',{p_role:authority.role,p_agency:authority.agencyId,p_id:input.id,p_status:input.status,
      p_version:input.version,p_expected:input.expected,p_confirmed:true});
    if(error)return staffRpcError(error.code,error.message);
    if(!data||data.ok!==true||data.role!==scope.role||data.agencyId!==scope.agency||data.id!==input.id||data.status!==input.status)return unavailable();
    return Response.json({ok:true,role:scope.role,agencyId:scope.agency,id:input.id,status:input.status},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
