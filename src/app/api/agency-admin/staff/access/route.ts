import { requireAgencyAdmin } from '@/lib/agency-dashboard/server';
import { agencyRpcError, denied } from '@/lib/agency-dashboard/data';
import { agencyBody } from '@/lib/agency-dashboard/data-http';
import { staffAccess, staffResult } from '@/lib/agency-dashboard/data-staff';
import { effectivePermissions } from '@/lib/access-control/policy';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try {
    const input=staffAccess(await agencyBody(request));
    const {client,authority}=await requireAgencyAdmin(input.agency,input.state==='active'?'staff.access.assign':'staff.access.revoke');
    const keys=effectivePermissions(authority);
    if(!keys.includes('staff.view')||input.permissions.some(key=>!keys.includes(key)))return denied();
    const {data,error}=await client.rpc('s14_agency_staff_access',{p_agency:authority.agencyId,p_staff_id:input.id,p_role:input.role,
      p_state:input.state,p_permissions:input.permissions,p_expected:input.expected,p_confirmed:true});
    if(error)return agencyRpcError(error.code,error.message);
    return Response.json(staffResult(data),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
