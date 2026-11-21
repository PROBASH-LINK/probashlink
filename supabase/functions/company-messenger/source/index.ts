import {routeAymanMessenger} from './ayman-router.ts';
import {handleMessenger} from './handler.ts';
import {validSignature} from '../company-whatsapp/handler.ts';
type RouterConfig = {databaseUrl: string; serviceKey: string};
const SRP_PAGE = '1289416494265325';
// The original handler owns GET verification, all manual sends and non-SRP traffic.
async function routeSrpMessenger(request: Request, config: RouterConfig,
  original: (request: Request) => Promise<Response>,
  verify: (raw: string, signature: string, secret: string) => Promise<boolean>,
  transport: typeof fetch = fetch): Promise<Response> {
  const fail = (error: string, status = 503) => Response.json({error}, {status, headers: {'Cache-Control': 'no-store'}});
  const url = new URL(request.url);
  if (request.method !== 'POST' || url.pathname.endsWith('/send')) return original(request);
  let raw: string, body: {object?: string; entry?: Array<{id?: string}>};
  try {
    raw = await request.clone().text();
    if (raw.length > 2000000) return fail('PAYLOAD_TOO_LARGE', 413);
    body = JSON.parse(raw);
  } catch { return original(request); }
  if (body?.object !== 'page' || !Array.isArray(body.entry) || !body.entry.some(e => e?.id === SRP_PAGE)) return original(request);
  try {
    const headers = {apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`, 'Content-Type': 'application/json'};
    const response = await transport(`${config.databaseUrl}/rest/v1/rpc/srp_company_messenger_config`,
      {method: 'POST', headers, body: '{}', redirect: 'error', signal: AbortSignal.timeout(8000)});
    if (!response.ok) return fail('SRP_CONFIGURATION_UNAVAILABLE');
    const c = await response.json();
    if (c?.account !== SRP_PAGE || !c.secret) return fail('SRP_CONFIGURATION_UNAVAILABLE');
    const signature = request.headers.get('x-hub-signature-256') || '';
    if (!await verify(raw, signature, c.secret)) return fail('INVALID_SIGNATURE', 401);
    // Preserve the exact signed payload. The SRP receiver independently verifies it
    // and processes only its own Page. Its JWT gate stays enabled.
    const received = await transport(`${config.databaseUrl}/functions/v1/srp-messenger`,
      {method: 'POST', headers: {...headers, 'x-hub-signature-256': signature}, body: raw,
       redirect: 'error', signal: AbortSignal.timeout(25000)});
    const result = await received.json().catch(() => null);
    if (!received.ok || result?.received !== true) return fail('SRP_INGESTION_NOT_CONFIRMED');
    // Never acknowledge a mixed batch without the unchanged original handler.
    // SRP's existing idempotent ingestion protects Meta's whole-batch retries.
    if (body.entry.some(e => e?.id !== SRP_PAGE)) return original(request);
    return Response.json({received: true}, {headers: {'Cache-Control': 'no-store'}});
  } catch { return fail('SRP_INGESTION_NOT_CONFIRMED'); }
}

const config={centralUrl:'https://qxuxaymcsrjpzjserwzd.supabase.co',centralPublicKey:'sb_publishable_lshmg98FZ_dKO03wquEAjQ_TocDt7fK',databaseUrl:Deno.env.get('SUPABASE_URL')||'',serviceKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||''};
export const handleCompanyRequest = (request: Request) => routeAymanMessenger(request,config,r=>routeSrpMessenger(r,config,q=>handleMessenger(q,config),validSignature),validSignature);
