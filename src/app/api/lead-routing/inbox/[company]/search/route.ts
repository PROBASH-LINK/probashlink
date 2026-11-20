import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { inboxSearchLimit } from '@/lib/lead-routing/inbox-work';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson } from '@/lib/security/http';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { createServerSupabase } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, {params}: {params: Promise<{company: string}>}) {
  if (!centralCommunicationEnabled() || process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== 'true') {
    return new Response(null, {status: 404, headers: privateHeaders});
  }
  try {
    if (!workspaceSameOrigin(request, process.env.APP_ORIGIN)) throw new AccessError(403, 'INVALID_ORIGIN');
    const {company} = await params;
    const body = await readJson(request, 1024);
    if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company) || Object.keys(body).some(k => !['scope','query','before'].includes(k))
      || !['agency','staff'].includes(String(body.scope)) || typeof body.query !== 'string'
      || !body.query.trim() || body.query.length > inboxSearchLimit
      || (body.before != null && (typeof body.before !== 'string' || !/^[1-9]\d{0,17}$/.test(body.before)))) {
      throw new AccessError(400, 'INVALID_SEARCH');
    }
    const config = await authConfiguration();
    if (config.url !== ownerPilotOrigin || config.preview) throw new AccessError(503, 'CENTRAL_PROJECT_REQUIRED');
    const client = await createServerSupabase();
    if (!(await client.auth.getUser()).data.user) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    const {data, error} = await client.rpc('app_marketplace_search_inbox', {
      p_agency: company, p_scope: body.scope, p_query: body.query.trim(), p_before: body.before ?? null,
    });
    if (error || !Array.isArray(data)) throw new AccessError(error?.code === '42501' ? 403 : 503, 'SEARCH_UNAVAILABLE');
    const items = data.slice(0,25);
    return Response.json({items, next: data.length > 25 ? items.at(-1)?.id : null}, {headers: privateHeaders});
  } catch (error) {return accessFailure(error);}
}
