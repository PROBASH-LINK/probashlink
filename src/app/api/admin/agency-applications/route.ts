import { applicationStatuses, isApplicationReference, parseApplicationReviewCursor } from '@/lib/marketplace/agency-application';
import { requireAgencyApplicationReviewer } from '@/lib/marketplace/agency-application-reviewer';
import { ApplicationReviewError, isLocalIntakeRequest, listLocalApplications, reviewLocalApplication } from '@/lib/marketplace/local-partner-intake.mjs';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson, textField } from '@/lib/security/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  if (!isLocalIntakeRequest(request, process.env, { allowRead: true }))
    return accessFailure(new AccessError(403, 'LOCAL_INTAKE_UNAVAILABLE'));
  try {
    await requireAgencyApplicationReviewer();
    const query = new URL(request.url).searchParams;
    const filter = query.get('status') ?? 'review-pending';
    const page = query.get('page') ?? '0';
    const cursorValue = query.get('cursor');
    const cursor = cursorValue === null ? null : parseApplicationReviewCursor(cursorValue);
    if ([...query.keys()].some(key => !['status', 'page', 'cursor'].includes(key) || query.getAll(key).length !== 1) ||
        (cursorValue !== null && (!cursor || query.has('page'))) ||
        !['all', ...applicationStatuses].includes(filter) || !/^(0|[1-9]\d{0,3})$/.test(page))
      throw new AccessError(400, 'INVALID_REVIEW_FILTER');
    return Response.json(listLocalApplications(filter, Number(page), undefined, cursor), { headers: privateHeaders });
  } catch (error) {
    return accessFailure(error);
  }
}

export async function PATCH(request: Request) {
  if (!isLocalIntakeRequest(request, process.env))
    return accessFailure(new AccessError(403, 'LOCAL_INTAKE_UNAVAILABLE'));
  try {
    const reviewer = await requireAgencyApplicationReviewer();
    const body = await readJson(request, 2048);
    if (Object.keys(body).length !== 3 || !isApplicationReference(body.reference) ||
        (body.decision !== 'approved' && body.decision !== 'rejected'))
      throw new AccessError(400, 'INVALID_APPLICATION_REVIEW');
    const evidence = textField(body.evidence, 500);
    const receipt = reviewLocalApplication({
      reference: body.reference, decision: body.decision, evidence,
      reviewerId: reviewer.user.id, organizationId: reviewer.organizationId,
    });
    return Response.json({ receipt }, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof ApplicationReviewError) {
      const status = error.message === 'APPLICATION_NOT_FOUND' ? 404 :
        error.message === 'APPLICATION_ALREADY_REVIEWED' ? 409 : 422;
      return accessFailure(new AccessError(status, error.message));
    }
    return accessFailure(error);
  }
}
