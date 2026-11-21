import {requireCompanyAccess} from '@/lib/companies/access';
import {centralCommunicationEnabled, communicationWritesEnabled} from '@/lib/lead-routing/communication-mode';
import {projectRefs} from '@/lib/lead-routing/project-refs.mjs';
import {staffSendEnabled} from '@/lib/lead-routing/staff-send-gate';
import {AccessError, accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders, readJson} from '@/lib/security/http';
import {workspaceReadOrigin} from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';
type Context = {params: Promise<{company:string}>};
const positiveId = /^[1-9]\d{0,17}$/;
const version = /^(?:0|[1-9]\d{0,17})$/;
function validTime(input: unknown): input is string {
  return typeof input === 'string' && input.length <= 40 && /(?:Z|[+-]\d\d:\d\d)$/.test(input) && Number.isFinite(Date.parse(input));
}

async function handle(request: Request, {params}: Context) {
  try {
    if ((await params).company !== 'mahmuda' || !centralCommunicationEnabled() || process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== 'true')
      throw new AccessError(404, 'INBOX_UNAVAILABLE');
    if ((await authConfiguration()).url !== 'https://' + projectRefs.alislah + '.supabase.co')
      throw new AccessError(503, 'CENTRAL_AUTH_NOT_CONFIGURED');
    const marking = request.method === 'POST';
    if (!marking && !workspaceReadOrigin(request,process.env.APP_ORIGIN)) throw new AccessError(403,'INVALID_ORIGIN');
    const env = process.env;
    const canMarkSeen = communicationWritesEnabled() && env.NODE_ENV === 'production' && env.VERCEL_ENV === 'production' &&
      env.APP_ENV !== 'isolated' && env.APP_ENV !== 'localqa' && env.UPGRADE_PREVIEW !== 'true' &&
      !env.ROUTING_FIXTURE_DATABASE && env.PROBASHLINK_COMMUNICATION_DEMO !== 'true';
    if (marking && !canMarkSeen) throw new AccessError(403,'CENTRAL_WRITES_PAUSED');
    const actor = await requireCompanyAccess('mahmuda', request);
    const q = new URL(request.url).searchParams;
    const body = marking ? await readJson(request,2048) : null;
    const scope = body ? body.scope : q.get('scope') ?? 'staff';
    if (scope !== 'staff' && scope !== 'agency') throw new AccessError(400,'INVALID_SCOPE');
    if (scope === 'agency' ? !['owner','admin'].includes(actor.companyRole) : !['staff','admin','owner'].includes(actor.companyRole))
      throw new AccessError(403,'INQUIRY_ACCESS_REQUIRED');
    const allowed = ['scope','q','unread','mine','beforeTime','beforeId','id'];
    if ([...q.keys()].some(key => !allowed.includes(key) || q.getAll(key).length !== 1))
      throw new AccessError(400,'INVALID_CHAT_FILTER');
    let result;
    if (body) {
      if (q.size || Object.keys(body).some(key => !['scope','id','version','throughTime','throughEvent'].includes(key)) ||
          typeof body.id !== 'string' || !positiveId.test(body.id) || typeof body.version !== 'string' || !version.test(body.version) ||
          !validTime(body.throughTime) || typeof body.throughEvent !== 'string' || !body.throughEvent || body.throughEvent.length > 500)
        throw new AccessError(400,'INVALID_READ_MARK');
      result = await actor.supabase.rpc('app_mahmuda_mark_chat_seen', {
        p_scope:scope, p_id:body.id, p_version:body.version, p_time:body.throughTime, p_event:body.throughEvent,
      });
    } else {
      const search = (q.get('q') ?? '').trim();
      const beforeTime = q.get('beforeTime'), beforeId = q.get('beforeId'), id = q.get('id');
      if (search.length > 160 || (beforeTime === null) !== (beforeId === null) ||
          (id !== null && (!positiveId.test(id) || beforeId !== null)) ||
          (beforeTime !== null && !validTime(beforeTime)) || (beforeId !== null && !positiveId.test(beforeId)) ||
          ['mine','unread'].some(key => q.has(key) && q.get(key) !== '1'))
        throw new AccessError(400,'INVALID_CHAT_FILTER');
      result = await actor.supabase.rpc('app_mahmuda_assigned_chats', {
        p_scope:scope, p_search:search, p_unread:q.has('unread'), p_mine:q.has('mine'),
        p_before_time:beforeTime, p_before_id:beforeId, p_id:id,
      });
    }
    if (result.error || (marking ? result.data !== true : result.data?.actor !== actor.user.id || !Array.isArray(result.data?.rows)))
      throw new AccessError(result.error?.code === '42501' ? 403 : 503,'ASSIGNED_CHATS_UNAVAILABLE');
    return Response.json(marking ? {ok:true} : {...result.data,canMarkSeen,canSendReply:canMarkSeen && staffSendEnabled(env)}, {headers:privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
export {handle as GET, handle as POST};
