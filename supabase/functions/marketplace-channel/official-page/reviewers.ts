import { equalToken } from '../../ai-channel/protocol.ts';
import { pageAudience } from '../marketplace-messenger.ts';
import { createOfficialPageHandler } from './handler.ts';
import { createOfficialPageAgent } from './worker.ts';
import { createOfficialPageEnrollment } from './enrollment.ts';

type Env = (key: string) => string | undefined;
type Handler = (req: Request) => Promise<Response>;
const json = (error: string, status: number) =>
  Response.json({error}, {status, headers:{'Cache-Control':'no-store'}});
/** Keep existing agency and WhatsApp requests on their own handlers. */
export function routeCentralPage(env: Env, legacy: Handler, wait: (job: Promise<unknown>) => void,
  transport: typeof fetch = fetch): Handler {
  return async req => {
    const path = new URL(req.url).pathname.split('/').at(-1);
    if (path === 'page-subscription') return createOfficialPageEnrollment(env,()=>pageAudience(env) !== null,transport)(req);
    if (path !== 'page' && path !== 'staff-page-send' && path !== 'page-takeover' && path !== 'page-drain')
      return legacy(req);
    if (path === 'page' && (req.method === 'GET' || req.headers.has('x-probashlink-messenger-probe')))
      return legacy(req);
    if (req.method !== 'POST') return json('METHOD_NOT_ALLOWED', 405);
    const allowed = pageAudience(env);
    if (!allowed) return json('PAGE_INTAKE_PAUSED', 503);
    if (path === 'page-drain') {
      const key = env('SUPABASE_SERVICE_ROLE_KEY');
      const bearer = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
      if (!key || !bearer || !await equalToken(bearer,key)) return json('DENIED',403);
      try {
        await createOfficialPageAgent(env,transport,{allowRecipient:allowed})();
        return new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
      } catch { return json('PAGE_WORKER_UNAVAILABLE',503); }
    }
    return createOfficialPageHandler(env,wait,allowed,transport)(req);
  };
}
