import { requireSection, staffRpcError, workspaceQuery, staffWorkspace } from '@/lib/staff-dashboard/data';
import { staffRequest } from '@/lib/staff-dashboard/data-http';
import { requireStaffAuthority } from '@/lib/staff-dashboard/server';
import { pageSize } from '@/lib/central-dashboard/data';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { privateHeaders } from '@/lib/security/http';
import { accessFailure } from '@/lib/security/access';
export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    const input=workspaceQuery(staffRequest(request));
    const {client,authority}=await requireStaffAuthority(input.role,input.agency);
    requireSection(input,authority);
    const {data,error}=await client.rpc('s15_staff_workspace',{p_role:authority.role,p_agency:authority.agencyId,p_section:input.section,
      p_query:input.query,p_status:input.status,p_offset:input.page*pageSize,p_limit:pageSize});
    if(error)return staffRpcError(error.code,error.message);
    return Response.json(staffWorkspace(data,input,authority,communicationWritesEnabled()),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
