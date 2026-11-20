import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceReadOrigin } from '@/lib/security/workspace-origin';
import { createServerSupabase } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!centralCommunicationEnabled()) return new Response(null, {status: 404, headers: privateHeaders});
  try {
    if (!workspaceReadOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
    const config = await authConfiguration();
    if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503, 'CENTRAL_PROJECT_REQUIRED');
    const q = new URL(request.url).searchParams;
    const agency = q.get('agency');
    const id = q.get('inquiry');
    if (!agency || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(agency)) throw new AccessError(400, 'INVALID_AGENCY');
    if (id === null) {
      if (process.env.PROBASHLINK_MASTER_ROUTING_READ !== 'enabled') throw new AccessError(404, 'UNAVAILABLE');
      const {supabase, organizationId} = await requireMasterOwner(request);
      const {data, error} = await supabase.rpc('app_wa_cloud_master_delivery', {p_org: organizationId, p_agency: agency === 'all' ? null : agency});
      if (error) throw new AccessError(error.code === '42501' ? 403 : 503, 'RECEIPT_REPORT_UNAVAILABLE');
      return Response.json(data, {headers: privateHeaders});
    }
    if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== 'true') throw new AccessError(404, 'UNAVAILABLE');
    if (!/^[1-9]\d{0,17}$/.test(id)) throw new AccessError(400, 'INVALID_INQUIRY');
    const db = await createServerSupabase();
    const {data: {user}} = await db.auth.getUser();
    if (!user) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    const {data, error} = await db.rpc('app_wa_cloud_staff_delivery', {p_agency: agency, p_id: id});
    if (error || !Array.isArray(data)) throw new AccessError(error?.code === '42501' ? 403 : 503, 'RECEIPT_REPORT_UNAVAILABLE');
    return Response.json(data, {headers: privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
