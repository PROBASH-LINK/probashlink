import { requireAgencyAdmin } from '@/lib/agency-dashboard/server';
import { agencyQuery, agencyRpcError, agencySection, agencyWorkspace } from '@/lib/agency-dashboard/data';
import { agencyRequest } from '@/lib/agency-dashboard/data-http';
import { addNativeReceipts } from '@/lib/agency-dashboard/data-receipts';
import { pageSize } from '@/lib/central-dashboard/data';
import { addScopedCompanyMetrics } from '@/lib/central-dashboard/data-company-report';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    const input=agencyQuery(agencyRequest(request));
    const {client,authority}=await requireAgencyAdmin(input.agency,input.view==='reports'?'report.view':undefined);
    const resource=agencySection(input,authority);
    const {data,error}=await client.rpc('s14_agency_workspace',{p_agency:authority.agencyId,p_section:resource,
      p_query:input.query,p_status:input.status,p_offset:input.page*pageSize,p_limit:pageSize});
    if(error)return agencyRpcError(error.code,error.message);
    const page=agencyWorkspace(data,input,resource,authority,communicationWritesEnabled());
    const receipts=await addNativeReceipts(request,input,authority,page);
    const result=await addScopedCompanyMetrics(request,input,authority,receipts,'agency_admin',requireAgencyAdmin);
    return Response.json(result,{headers:privateHeaders});
  } catch(error){return accessFailure(error);}
}
