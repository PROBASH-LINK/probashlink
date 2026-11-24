import { requireAgencyAdmin } from '@/lib/agency-dashboard/server';
import { agencyRpcError, denied } from '@/lib/agency-dashboard/data';
import { agencyBody } from '@/lib/agency-dashboard/data-http';
import { staffInvitation, staffResult } from '@/lib/agency-dashboard/data-staff';
import { effectivePermissions } from '@/lib/access-control/policy';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try {
    const input=staffInvitation(await agencyBody(request));
    const {client,authority}=await requireAgencyAdmin(input.agency,'staff.access.assign');
    if(!effectivePermissions(authority).includes('staff.view'))return denied();
    const {data,error}=await client.rpc('s14_agency_invite',{p_agency:authority.agencyId,p_staff_id:input.id,
      p_role:input.role,p_expected:input.expected,p_confirmed:true});
    if(error)return agencyRpcError(error.code,error.message);
    return Response.json(staffResult(data),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
