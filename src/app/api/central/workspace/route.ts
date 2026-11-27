import { centralRpcError, pageSize, selectSection, workspaceQuery, workspaceResponse } from '@/lib/central-dashboard/data';
import { addAgencyReportMetrics } from '@/lib/central-dashboard/data-company-report';
import { requireCentralAgency } from '@/lib/central-dashboard/server';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { workspaceReadOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
    if (request.headers.has('x-organization-id')) throw new AccessError(400,'INVALID_CENTRAL_QUERY');
    const input = workspaceQuery(new URL(request.url).searchParams);
    const { client, authority } = await requireCentralAgency(input.agency, input.compare ? 'report.view' : undefined);
    const resource = selectSection(input, authority);
    const { data, error } = await client.rpc('s13_central_section', {
      p_agency: authority.agencyId, p_section: resource, p_query: input.query,
      p_status: input.status, p_offset: input.page * pageSize, p_limit: pageSize,
    });
    if (error) return centralRpcError(error.code);
    const payload = workspaceResponse(data, input, resource, authority, communicationWritesEnabled());
    return Response.json(await addAgencyReportMetrics(request,input,authority,payload), { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
