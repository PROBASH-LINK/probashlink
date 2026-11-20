import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { projectRefs } from '@/lib/lead-routing/project-refs.mjs';
import { staffSendEnabled } from '@/lib/lead-routing/staff-send-gate';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson } from '@/lib/security/http';
import { workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { createServerSupabase } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, {params}: {params: Promise<{company: string}>}) {
  if (!centralCommunicationEnabled() || !staffSendEnabled(process.env)) {
    return new Response(null, {status: 404, headers: privateHeaders});
  }
  try {
    if (!communicationWritesEnabled()) throw new AccessError(403, 'CENTRAL_WRITES_PAUSED');
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
    const {company} = await params;
    if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company)) throw new AccessError(404, 'UNKNOWN_COMPANY');
    const input = await readJson(request, 512);
    if (Object.keys(input).length !== 1 || typeof input.id !== 'string' ||
        !/^[1-9]\d{0,15}$/.test(input.id) || !Number.isSafeInteger(Number(input.id))) {
      throw new AccessError(400, 'INVALID_INQUIRY');
    }
    const config = await authConfiguration();
    if (config.preview || config.url !== 'https://' + projectRefs.alislah + '.supabase.co') {
      throw new AccessError(503, 'CENTRAL_AUTH_NOT_CONFIGURED');
    }
    const client = await createServerSupabase();
    const {data: {user}} = await client.auth.getUser();
    if (!user) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    // The central RPC resolves the current viewer's assignment for this inquiry.
    const {data: owner, error} = await client.rpc('app_marketplace_reply_identity', {p_id: input.id});
    if (error) throw new AccessError(503, 'ROUTING_UNAVAILABLE');
    if (!owner || owner.subject !== user.id || owner.agency !== company || owner.channel !== 'messenger') {
      throw new AccessError(403, 'ASSIGNED_STAFF_REQUIRED');
    }
    const {data: {session}, error: sessionError} = await client.auth.getSession();
    if (sessionError || !session || session.user.id !== user.id) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    const result = await fetch(config.url + '/functions/v1/marketplace-channel/page-takeover', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {apikey: config.key, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json'},
      body: JSON.stringify({id: Number(input.id)}),
    });
    if (!result.ok) {
      await result.body?.cancel();
      if (result.status === 403) throw new AccessError(403, 'TAKEOVER_DENIED');
      if (result.status === 409) throw new AccessError(409, 'TAKEOVER_UNCONFIRMED');
      throw new AccessError(503, 'TAKEOVER_UNAVAILABLE');
    }
    const detail = await result.json();
    if (detail?.state !== 'staff_active' || detail.handover?.state !== 'staff_active') {
      throw new AccessError(503, 'TAKEOVER_UNCONFIRMED');
    }
    const summary = typeof detail.handover.summary === 'string' ? detail.handover.summary : null;
    return Response.json({state: 'staff_active', summary}, {headers: privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
