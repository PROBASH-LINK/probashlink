import { assignmentResponse, centralRpcError } from '@/lib/central-dashboard/data';
import { requireCentralContext } from '@/lib/central-dashboard/server';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { workspaceReadOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
    const { client, userId, assignments } = await requireCentralContext();
    if (new URL(request.url).searchParams.size || request.headers.has('x-organization-id')) throw new AccessError(400,'INVALID_CENTRAL_QUERY');
    const { data, error } = await client.rpc('s13_central_agencies');
    if (error) return centralRpcError(error.code);
    return Response.json(assignmentResponse(data, userId, assignments), { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
