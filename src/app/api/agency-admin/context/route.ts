import { requireAgencyAdminPage } from '@/lib/agency-dashboard/server';
import { agencyRpcError, invalid } from '@/lib/agency-dashboard/data';
import { agencyRequest } from '@/lib/agency-dashboard/data-http';
import { assignmentResponse } from '@/lib/central-dashboard/data';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    if(agencyRequest(request).size)return invalid();
    const {client,userId,assignments}=await requireAgencyAdminPage();
    const {data,error}=await client.rpc('s14_agency_context');
    if(error)return agencyRpcError(error.code);
    return Response.json(assignmentResponse(data,userId,assignments,'agency_admin'),{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
