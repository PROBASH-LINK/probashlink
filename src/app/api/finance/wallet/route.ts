import { AccessError, accessFailure, requirePermission } from '@/lib/security/access';
import { privateHeaders, readJson, recordId } from '@/lib/security/http';
import { isUuid } from '@/lib/security/policy';

export async function POST(request: Request) {
  try {
    const actor = await requirePermission('finance.approve', request);
    const input = await readJson(request);
    const requestId = request.headers.get('idempotency-key');
    if (!isUuid(requestId) || !Number.isFinite(input.amount) || Number(input.amount) <= 0) {
      throw new AccessError(400, 'INVALID_WALLET_OPERATION');
    }
    const { data, error } = await actor.supabase.rpc('app_settle_wallet', {
      p_source: recordId(input.source_id), p_target: input.target_id == null ? null : recordId(input.target_id),
      p_amount: input.amount, p_request: requestId,
    });
    if (error || !data?.ok) throw new AccessError(error?.code === '42501' ? 403 : 409, 'WALLET_NOT_SETTLED');
    return Response.json(data, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
