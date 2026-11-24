import { requireDashboardMaster } from '@/lib/access-control/master-dashboard';
import { decideOnboarding, OnboardingError, readOnboarding, validApplication } from '@/lib/master-dashboard/local-onboarding';
import { isLocalIntakeRequest, localIntakeFile } from '@/lib/marketplace/local-partner-intake.mjs';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request) {
  try {
    const write = request.method === 'POST';
    const { client, authority } = await requireDashboardMaster(write ? 'agency.edit' : 'agency.view');
    if (!isLocalIntakeRequest(request, process.env, { allowRead: !write })) throw new AccessError(503, 'LOCAL_INBOX_UNAVAILABLE');
    const owner = await requireMasterOwner();
    if (owner.user.id !== authority.userId || owner.masterStaffId !== '7') throw new AccessError(403, 'ORIGINAL_OWNER_REQUIRED');
    const { data, error } = await client.rpc('s12_master_overview');
    if (error) throw new AccessError(error.code === '42501' ? 403 : 503, 'OWNER_CHECK_UNAVAILABLE');
    if (data?.canManagePlatformMaster !== true) throw new AccessError(403, 'ORIGINAL_OWNER_REQUIRED');
    const q = new URL(request.url).searchParams;
    if (!write) {
      const page = q.get('page') ?? '0';
      if (q.size > (q.has('page') ? 1 : 0) || !/^(0|[1-9]\d{0,3})$/.test(page)) throw new AccessError(400, 'INVALID_PAGE');
      return Response.json(readOnboarding(localIntakeFile(), Number(page)), { headers: privateHeaders });
    }
    const body = await readJson(request, 4096);
    if (q.size || Object.keys(body).length !== 4 || body.confirmed !== true || !validApplication(body.reference) ||
        (body.decision !== 'approved' && body.decision !== 'rejected') || typeof body.evidence !== 'string')
      throw new AccessError(400, 'CONFIRMED_REVIEW_REQUIRED');
    const result = decideOnboarding(localIntakeFile(), body.reference, body.decision, body.evidence.trim(), owner.user.id, owner.organizationId);
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof OnboardingError) return accessFailure(new AccessError(error.message === 'REVIEW_CHANGED' ? 409 :
      error.message === 'APPLICATION_NOT_FOUND' ? 404 : error.message === 'INBOX_UNAVAILABLE' ? 503 : 422, error.message));
    return accessFailure(error instanceof AccessError ? error : new AccessError(503, 'LOCAL_INBOX_UNAVAILABLE'));
  }
}
export const GET = handle, POST = handle;
