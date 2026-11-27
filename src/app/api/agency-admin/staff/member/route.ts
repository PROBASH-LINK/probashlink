import { requireAgencyAdmin } from '@/lib/agency-dashboard/server';
import { agencyRpcError } from '@/lib/agency-dashboard/data';
import { agencyRequest } from '@/lib/agency-dashboard/data-http';
import { staffDetail, staffQuery } from '@/lib/agency-dashboard/data-staff';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    const {agency,id}=staffQuery(agencyRequest(request));
    const {client,authority}=await requireAgencyAdmin(agency,'staff.view');
    const {data,error}=await client.rpc('s14_agency_staff_member',{p_agency:authority.agencyId,p_staff_id:id});
    if(error)return agencyRpcError(error.code,error.message);
    return Response.json(staffDetail(data,agency,id,authority),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
