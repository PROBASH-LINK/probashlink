import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { projectRefs } from '@/lib/lead-routing/project-refs.mjs';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson } from '@/lib/security/http';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { createServerSupabase } from '@/utils/supabase/server';

export const dynamic = 'force-dynamic';
type Context = {params: Promise<{company:string}>};
const keyPattern = /^[a-f0-9]{64}$/;
const idPattern = /^[1-9]\d{0,17}$/;

async function handle(request: Request, {params}: Context) {
  try {
    if (!centralCommunicationEnabled() || process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== 'true')
      throw new AccessError(404, 'INBOX_UNAVAILABLE');
    const opening = request.method === 'POST';
    if (!(opening ? workspaceSameOrigin : workspaceReadOrigin)(request, process.env.APP_ORIGIN))
      throw new AccessError(403, 'INVALID_ORIGIN');
    const {company} = await params;
    if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company)) throw new AccessError(404, 'UNKNOWN_COMPANY');
    if ((await authConfiguration()).url !== 'https://'+projectRefs.alislah+'.supabase.co')
      throw new AccessError(503, 'CENTRAL_AUTH_NOT_CONFIGURED');
    const db = await createServerSupabase();
    if (!(await db.auth.getUser()).data.user) throw new AccessError(401, 'SIGN_IN_REQUIRED');
    const query = new URL(request.url).searchParams;
    const allowed = opening ? ['scope'] : ['scope','beforeTime','beforeKey','id','indicator'];
    if ([...query.keys()].some(k => !allowed.includes(k) || query.getAll(k).length !== 1))
      throw new AccessError(400,'INVALID_NOTICE_QUERY');
    const scope = query.get('scope');
    const indicator = query.has('indicator');
    if (indicator && (query.size !== 2 || query.get('indicator') !== '1')) throw new AccessError(400,'INVALID_NOTICE_QUERY');
    const time = query.get('beforeTime'), before = query.get('beforeKey');
    const body = opening ? await readJson(request,512) : null;
    const id = body ? body.id : query.get('id');
    if ((scope !== 'staff' && scope !== 'agency') ||
        ((time === null) !== (before === null)) || (before !== null && !keyPattern.test(before)) ||
        (time !== null && (time.length > 40 || !Number.isFinite(Date.parse(time)))) ||
        (id !== null && (typeof id !== 'string' || !idPattern.test(id) || time !== null)) ||
        (!opening && id !== null && scope !== 'agency') ||
        (body && (Object.keys(body).length !== 2 || typeof body.key !== 'string' || !keyPattern.test(body.key) || !id)))
      throw new AccessError(400, 'INVALID_NOTICE_QUERY');
    const {data,error} = await db.rpc('app_marketplace_inquiry_notices', {
      p_agency: company, p_scope: scope, p_id: id, p_key: body?.key ?? null,
      p_before_time: time, p_before_key: before, p_mark: opening && communicationWritesEnabled(), p_indicator: indicator,
    });
    if (error || !data || (indicator ? typeof data.unread !== 'boolean' : !Array.isArray(data.rows))) {
      if (error?.code === '42501') throw new AccessError(403,'NOTICE_NOT_AVAILABLE');
      throw new AccessError(503,'NOTICES_UNAVAILABLE');
    }
    return Response.json(data,{headers:privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}

export { handle as GET, handle as POST };
