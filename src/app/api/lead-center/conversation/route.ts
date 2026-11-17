import { AccessError, accessFailure, requirePermission } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';

export async function POST(request: Request) {
  try {
    const { supabase } = await requirePermission('portal.management', request);
    const body = await readJson(request, 256);
    if (Object.keys(body).some(key => key !== 'lead_id') || !/^[1-9]\d{0,17}$/.test(String(body.lead_id ?? '')) ||
        !['string', 'number'].includes(typeof body.lead_id) || (typeof body.lead_id === 'number' && !Number.isSafeInteger(body.lead_id))) {
      throw new AccessError(400, 'INVALID_LEAD');
    }
    const { data, error } = await supabase.rpc('app_open_lead_chat', { p_lead: String(body.lead_id) });
    if (error) {
      const allowed = ['NOT_AUTHORIZED', 'INVALID_PHONE', 'LEAD_UNASSIGNED', 'CONVERSATION_CONFLICT'];
      throw new AccessError(error.message === 'NOT_AUTHORIZED' ? 403 : 409, allowed.includes(error.message) ? error.message : 'LEAD_CONVERSATION_UNAVAILABLE');
    }
    return Response.json(data, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
