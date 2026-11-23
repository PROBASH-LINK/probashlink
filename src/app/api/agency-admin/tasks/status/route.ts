import { requireAgencyAdmin } from '@/lib/agency-dashboard/server';
import { agencyRpcError, unavailable } from '@/lib/agency-dashboard/data';
import { agencyBody } from '@/lib/agency-dashboard/data-http';
import { parseTaskStatus } from '@/lib/central-dashboard/data';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function POST(request:Request) {
  try {
    const input=parseTaskStatus(await agencyBody(request));
    const {client,authority}=await requireAgencyAdmin(input.agency,'staff.task.edit');
    if(!communicationWritesEnabled())throw new AccessError(403,'AGENCY_WRITES_PAUSED');
    const {data,error}=await client.rpc('s14_agency_task_status',{p_agency:authority.agencyId,p_id:input.id,
      p_status:input.status,p_expected:input.expected,p_version:input.version,p_confirmed:true});
    if(error)return agencyRpcError(error.code,error.message);
    if(!data||data.ok!==true||data.agencyId!==authority.agencyId||data.id!==input.id||data.status!==input.status)return unavailable();
    return Response.json({ok:true,agencyId:authority.agencyId,id:input.id,status:input.status},{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
