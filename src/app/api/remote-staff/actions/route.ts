import { createClient } from '@supabase/supabase-js';
import { AccessError, accessFailure, requirePermission } from '@/lib/security/access';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { isUuid } from '@/lib/security/policy';
import { previewRuntime } from '@/lib/security/preview-write-policy';
import { parseLegacyDocument, legacyStorageOrigins } from '@/lib/documents/legacy-reference';
import { dispatchRemoteStaffNotification } from '@/lib/remote-staff/notifications';

export const maxDuration = 45;

export async function POST(request: Request) {
  try {
    if (previewRuntime(process.env) || process.env.VERCEL_ENV === 'preview') throw new AccessError(403, 'PREVIEW_READ_ONLY');
    const actor = await requirePermission('portal.management', request);
    const body = await readJson(request, 8192);
    const { action, recordId } = body;
    if (action !== 'approve' && action !== 'medical-fit' && action !== 'clear-commission') {
      throw new AccessError(400, 'INVALID_ACTION');
    }
    const extraKey = action === 'approve' ? 'leader' : action === 'clear-commission' ? 'proof' : '';
    if (Object.keys(body).some(key => key !== 'action' && key !== 'recordId' && key !== extraKey) ||
      typeof recordId !== 'number' || !Number.isSafeInteger(recordId) || recordId <= 0) {
      throw new AccessError(400, 'INVALID_INPUT');
    }
    const leader = action === 'approve' ? textField(body.leader, 150) : null;
    const proof = action === 'clear-commission' ? parseLegacyDocument(body.proof) : null;
    if (action === 'clear-commission' && (!proof || proof.bucket !== 'payment_proofs')) {
      throw new AccessError(400, 'INVALID_DOCUMENT');
    }

    const { data, error } = await actor.supabase.rpc('app_remote_staff_action', {
      p_organization_id: actor.organizationId,
      p_action: action,
      p_record_id: recordId,
      p_leader: leader,
      p_proof_name: proof?.name ?? null,
    });
    if (error) {
      if (error.code === '42501') throw new AccessError(403, 'RESOURCE_ACCESS_DENIED');
      if (error.code === 'P0002' || error.code === '23505') throw new AccessError(409, 'REMOTE_STAFF_ACTION_CONFLICT');
      if (['42P01', 'PGRST202', '42883'].includes(error.code)) throw new AccessError(503, 'LEGACY_SOURCE_UNAVAILABLE');
      throw new AccessError(503, 'REMOTE_STAFF_ACTION_UNAVAILABLE');
    }
    if (!isUuid(data?.eventId)) throw new AccessError(503, 'REMOTE_STAFF_ACTION_UNAVAILABLE');

    // From here the RPC transaction is committed. Provider errors must not turn
    // a completed approval/financial workflow into a retry of the business action.
    let notification = data.state === 'sending' ? 'in-progress' : data.state as string;
    if (notification === 'pending') {
      try {
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const instance = process.env.REMOTE_STAFF_ULTRAMSG_INSTANCE_ID;
        const token = process.env.REMOTE_STAFF_ULTRAMSG_TOKEN;
        if (process.env.REMOTE_STAFF_NOTIFICATIONS_ENABLED === 'true' && instance && token &&
          url && key && (legacyStorageOrigins as readonly string[]).includes(url)) {
          const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
          notification = await dispatchRemoteStaffNotification(data.eventId, { instance, token }, {
            async claim(id) {
              const result = await admin.rpc('app_remote_staff_claim_notification', { p_event: id });
              if (result.error) throw Error('CLAIM_UNCONFIRMED');
              return result.data;
            },
            async settle(id, state, reason, providerId) {
              const result = await admin.rpc('app_remote_staff_settle_notification', {
                p_event: id, p_state: state, p_reason: reason, p_provider_id: providerId ?? null,
              });
              if (result.error) throw Error('OUTCOME_UNCONFIRMED');
            },
          });
        }
      } catch {
        notification = 'unknown';
        console.warn('Remote Staff notification outcome could not be confirmed', { action });
      }
    }
    return Response.json({ success: true, notification }, { headers: privateHeaders });
  } catch (error) {
    return accessFailure(error);
  }
}
