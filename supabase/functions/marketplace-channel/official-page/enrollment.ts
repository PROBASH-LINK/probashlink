import { equalToken } from '../../ai-channel/protocol.ts';
import { officialApp, officialPage } from '../marketplace-messenger.ts';
import { enrollOfficialPage } from '../page-subscription.ts';

type Env = (name: string) => string | undefined;
const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const graph = 'https://graph.facebook.com/v22.0';
const callback = central + '/functions/v1/marketplace-channel/page';
const error = (message: string, code: number) => Response.json({error:message},
  {status:code,headers:{'Cache-Control':'no-store'}});

/** Operator-only reviewer enrollment through the existing, verified shared Page callback. */
export function createOfficialPageEnrollment(env: Env, allowedReviewers: () => boolean, transport: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    if (new URL(req.url).pathname.split('/').at(-1)!=='page-subscription') return error('NOT_FOUND',404);
    if (req.method!=='POST') return error('METHOD_NOT_ALLOWED',405);
    const service=env('SUPABASE_SERVICE_ROLE_KEY');
    const provided=req.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if (!service || !provided || !await equalToken(service,provided)) return error('DENIED',403);
    const peers=(env('PROBASHLINK_MARKETPLACE_PAGE_TESTERS') ?? '').split(',').map(item=>item.trim());
    if (env('PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE')!=='reviewers' ||
        !peers.every(peer=>/^\d{5,30}$/.test(peer) && peer!==officialPage) || !allowedReviewers())
      return error('NAMED_APP_ROLE_TESTER_REQUIRED',409);
    if (env('SUPABASE_URL')!==central || env('PROBASHLINK_MARKETPLACE_PAGE_BRIDGE')!=='enabled' ||
        (env('PROBASHLINK_COMMUNICATION_MODE') ?? env('PROBASHLINK_DATABASE_MODE') ?? 'central')!=='central' ||
        (env('PROBASHLINK_MARKETPLACE_AGENT_MODE') ?? 'enabled')!=='enabled' ||
        (env('PROBASHLINK_MARKETPLACE_PAGE_APP_ID') ?? officialApp)!==officialApp ||
        (env('PROBASHLINK_MARKETPLACE_PAGE_ID') ?? officialPage)!==officialPage)
      return error('PAGE_LANE_OFF',503);
    const call=async(url:string, init:RequestInit)=>{
      const r=await transport(url,{...init,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});
      if (!r.ok) {void r.body?.cancel();throw Error('ENROLLMENT_UPSTREAM_UNAVAILABLE');}
      return r.json();
    };
    const attempt=crypto.randomUUID();
    const rpc=async(name:string):Promise<boolean>=>await call(central+'/rest/v1/rpc/app_marketplace_official_page_'+name,{
      method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify({p_attempt:attempt}),
    })===true;
    try {
      return await enrollOfficialPage(env,graph,callback,call,()=>rpc('enroll'),{
        // A dedicated callback would need separate origin proof. This deployment
        // retains the App's previously verified shared callback and WhatsApp URL.
        dependencies:requireDirectChallenge=>requireDirectChallenge ? Promise.resolve(false) : rpc('begin_enrollment'),
        provenBridge:()=>rpc('prove_bridge'),
      });
    } catch {return error('PAGE_ENROLLMENT_UPSTREAM_UNAVAILABLE',503);}
  };
}
