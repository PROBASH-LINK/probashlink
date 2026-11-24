import { centralRpcError, parseTaskStatus } from '@/lib/central-dashboard/data';
import { requireCentralAgency } from '@/lib/central-dashboard/server';
import { communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { workspaceSameOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
    if (new URL(request.url).searchParams.size || request.headers.has('x-organization-id')) throw new AccessError(400,'INVALID_CENTRAL_QUERY');
    const input = parseTaskStatus(await readJson(request, 2048));
    const { client, authority } = await requireCentralAgency(input.agency, 'staff.task.edit');
    if (!communicationWritesEnabled()) throw new AccessError(403,'CENTRAL_WRITES_PAUSED');
    const { data, error } = await client.rpc('s13_central_task_status', {
      p_agency: authority.agencyId, p_id: input.id, p_status: input.status, p_expected: input.expected,
      p_version: input.version, p_confirmed: true,
    });
    if (error) return centralRpcError(error.code);
    if (!data || data.ok !== true || data.id !== input.id || data.agencyId !== authority.agencyId || data.status !== input.status)
      throw new AccessError(503,'CENTRAL_UPDATE_UNCONFIRMED');
    return Response.json({ ok: true, id: input.id, agencyId: authority.agencyId, status: input.status }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
