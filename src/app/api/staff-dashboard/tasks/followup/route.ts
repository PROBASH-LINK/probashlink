import { staffRpcError, staffScope, invalid, unavailable, denied, keysOnly, positiveId, revision } from '@/lib/staff-dashboard/data';
import { staffBody } from '@/lib/staff-dashboard/data-http';
import { requireStaffAuthority } from '@/lib/staff-dashboard/server';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { privateHeaders } from '@/lib/security/http';
import { AccessError, accessFailure } from '@/lib/security/access';
export const dynamic='force-dynamic';

export async function POST(request:Request) {
  try {
    const b=await staffBody(request),scope=staffScope(b.role,b.agency);
    if(!keysOnly(b,['role','agency','id','due','expected','version','confirmed'])||!positiveId(b.id)||!positiveId(b.version)||
       !revision(b.expected)||b.confirmed!==true)return invalid();
    const due=b.due;
    if(due!==null && (typeof due!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(due)
      ||!Number.isFinite(Date.parse(due))||Date.parse(due)<=Date.now()))return invalid();
    const {client,authority,permissions}=await requireStaffAuthority(scope.role,scope.agency,'staff.task.edit');
    if(!permissions.includes('staff.task.view'))return denied();
    if(!communicationWritesEnabled())throw new AccessError(403,'STAFF_WRITES_PAUSED');
    const {data,error}=await client.rpc('s15_staff_task_followup',{p_role:authority.role,p_agency:authority.agencyId,p_id:b.id,p_due:due,
      p_version:b.version,p_expected:b.expected,p_confirmed:true});
    if(error)return staffRpcError(error.code,error.message);
    if(!data||data.ok!==true||data.role!==scope.role||data.agencyId!==scope.agency||data.id!==b.id||
      (due===null?data.due!==null:typeof data.due!=='string'||Date.parse(data.due)!==Date.parse(due)))return unavailable();
    return Response.json({ok:true,role:scope.role,agencyId:scope.agency,id:b.id,due:data.due},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
