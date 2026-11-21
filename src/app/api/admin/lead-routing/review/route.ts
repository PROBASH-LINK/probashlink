import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { isUuid } from '@/lib/security/policy';
import { projectRefs } from '@/lib/lead-routing/project-refs.mjs';
import { masterManagementReadOnly } from '@/lib/lead-routing/agency-intake-policy';

function leadId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= BigInt('9223372036854775807');
}
function reviewError(code: string) {
  if (code === '42501') return new AccessError(403,'REVIEW_AUTHORITY_REQUIRED');
  if (['22023','23505','55000'].includes(code)) return new AccessError(409,'REVIEW_EVIDENCE_OR_STATE_CHANGED');
  return new AccessError(503,'INQUIRY_REVIEW_UNAVAILABLE');
}


async function centralReviewActor(request: Request) {
  const config = await authConfiguration();
  if (request.method === 'POST' && (masterManagementReadOnly() || config.preview))
    throw new AccessError(403,'PREVIEW_READ_ONLY');
  if (config.url !== 'https://' + projectRefs.alislah + '.supabase.co')
    throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
  return requireMasterOwner(request);
}

function evidenceResult(data: unknown) {
  if (!data || typeof data !== 'object' || !('evidence' in data) || !Array.isArray(data.evidence) ||
      data.evidence.length > 25 || !('next' in data) ||
      (data.next !== null && (typeof data.next !== 'string' || !data.next || data.next.length > 500)))
    throw new AccessError(503,'INQUIRY_REVIEW_UNAVAILABLE');
  const evidence = data.evidence.map(row => {
    if (!row || typeof row.evidence !== 'string' || !row.evidence || row.evidence.length > 500 ||
        typeof row.occurred_at !== 'string' || typeof row.topic !== 'string' ||
        (row.preferred_agency !== null && typeof row.preferred_agency !== 'string') ||
        (row.action !== 'resolve' && row.action !== 'consent')) throw new AccessError(503,'INQUIRY_REVIEW_UNAVAILABLE');
    const {evidence,occurred_at,topic,preferred_agency,action}=row;
    return {evidence,occurred_at,topic,preferred_agency,action};
  });
  return {evidence,next:data.next};
}

export async function GET(request: Request) {
  if (process.env.PROBASHLINK_ROUTING_REVIEW !== 'enabled')
    return new Response(null,{status:404,headers:privateHeaders});
  try {
    const master = await centralReviewActor(request);
    const params = new URL(request.url).searchParams;
    const lead = params.get('lead'), after = params.get('after');
    if ([...params.keys()].some(key => !['lead','after'].includes(key) || params.getAll(key).length !== 1) || !leadId(lead) ||
        (after !== null && (!after.length || after.length > 500)))
      throw new AccessError(400,'INVALID_REVIEW');
    const {data,error} = await master.supabase.rpc('app_master_inquiry_review_evidence', {
      p_org:master.organizationId,p_source:lead,p_after:after,
    });
    if (error) throw reviewError(error.code);
    return Response.json(evidenceResult(data),{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}

export async function POST(request: Request) {
  if (process.env.PROBASHLINK_ROUTING_REVIEW !== 'enabled')
    return new Response(null, {status:404, headers:privateHeaders});
  try {
    const master = await centralReviewActor(request);
    const input = await readJson(request,2048);
    if (Object.keys(input).some(k => !['action','lead','evidence','requestId'].includes(k)) ||
        !isUuid(input.requestId) || !leadId(input.lead) ||
        (input.action !== 'resolve' && input.action !== 'retry' && input.action !== 'consent') ||
        (input.action === 'retry' ? input.evidence !== undefined :
          typeof input.evidence !== 'string' || input.evidence.length < 1 || input.evidence.length > 500))
      throw new AccessError(400,'INVALID_REVIEW');
    const {data,error} = await master.supabase.rpc('app_master_review_inquiry', {
      p_org:master.organizationId, p_request:input.requestId, p_action:input.action,
      p_source:input.lead, p_evidence:input.evidence ?? null,
    });
    if (error) throw reviewError(error.code);
    if (!data || !leadId(data.lead) || typeof data.version !== 'string' || !/^\d{1,19}$/.test(data.version) ||
        typeof data.state !== 'string' || !data.state) throw new AccessError(503,'INQUIRY_REVIEW_UNAVAILABLE');
    return Response.json({lead:data.lead,version:data.version,state:data.state},{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
