import { centralRoutingDecisionsEnabled } from '@/lib/lead-routing/agency-intake-policy';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceSameOrigin } from '@/lib/security/workspace-origin';

const inquiryId = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;

export async function POST(request: Request) {
  if (!centralRoutingDecisionsEnabled()) return new Response(null, {status:404, headers:privateHeaders});
  try {
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403,'INVALID_ORIGIN');
    const config = await authConfiguration();
    if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');

    const actor = await requireMasterOwner(request);
    const {id, approve, ...extra} = await readJson(request, 512);
    if (new URL(request.url).search || Object.keys(extra).length || !inquiryId(id) || typeof approve !== 'boolean')
      throw new AccessError(400,'INVALID_TRANSFER_DECISION');

    const {data,error} = await actor.supabase.rpc('app_master_review_marketplace_transfer', {
      p_org:actor.organizationId, p_id:id, p_approve:approve,
    });
    if (error?.code === '42501') throw new AccessError(403,'TRANSFER_ACCESS_DENIED');
    if (error?.code === 'P0002') throw new AccessError(404,'TRANSFER_NOT_FOUND');
    if (error?.code === '55000' || error?.code === '40001') throw new AccessError(409,'TRANSFER_STATE_CHANGED');
    if (error || (approve ? data?.state !== 'approved' || !inquiryId(data.successor)
      : data?.state !== 'declined' || data.successor !== null)) throw new AccessError(503,'TRANSFER_UNAVAILABLE');
    return Response.json({state:data.state, successor:data.successor}, {headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
