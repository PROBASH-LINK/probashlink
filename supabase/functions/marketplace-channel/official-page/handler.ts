import { validSignature } from '../../ai-channel/protocol.ts';
import { isOfficialPageEnvelope, officialApp, officialPage, receiveMarketplacePage } from '../marketplace-messenger.ts';
import { createOfficialPageAgent } from './worker.ts';

type Env = (key: string) => string | undefined;
type PeerGate = (peer: string) => boolean | Promise<boolean>;
type Args = Record<string, unknown>;
const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const graph = 'https://graph.facebook.com/v22.0';
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(v);
const digits = (v: unknown): v is string => typeof v === 'string' && /^\d{5,30}$/.test(v);
const json = (value: unknown, status = 200) => Response.json(value, {status, headers:{'Cache-Control':'no-store'}});

async function body(req: Request, max: number) {
  if (Number(req.headers.get('content-length') || 0) > max) throw Error('TOO_LARGE');
  const reader = req.body?.getReader();
  if (!reader) throw Error('INVALID_REQUEST');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > max) throw Error('TOO_LARGE');
      chunks.push(part.value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

/** Selected POST routes only. The outer dispatcher retains the hosted GET/probe/legacy routes. */
export function createOfficialPageHandler(env: Env, waitUntil: (task: Promise<unknown>) => void,
  allowPeer: PeerGate, transport: typeof fetch = fetch) {
  const drain = createOfficialPageAgent(env, transport, {allowRecipient:allowPeer});
  const service = env('SUPABASE_SERVICE_ROLE_KEY');
  const rpc = async (name: string, args: Args, jwt = service) => {
    if (!jwt) throw Error('NOT_CONFIGURED');
    const key = jwt === service ? service : env('SUPABASE_ANON_KEY');
    if (!key) throw Error('NOT_CONFIGURED');
    const response = await transport(central + '/rest/v1/rpc/' + name, {method:'POST',
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000),
      headers:{apikey:key, Authorization:'Bearer '+jwt, 'Content-Type':'application/json'},body:JSON.stringify(args)});
    if (!response.ok) { await response.body?.cancel(); throw Error('RPC_UNAVAILABLE'); }
    return response.json();
  };
  return async (req: Request): Promise<Response> => {
    try {
      if (!service || env('SUPABASE_URL') !== central ||
          (env('PROBASHLINK_COMMUNICATION_MODE') ?? env('PROBASHLINK_DATABASE_MODE') ?? 'central') !== 'central' ||
          env('PROBASHLINK_MARKETPLACE_PAGE_BRIDGE') !== 'enabled' ||
          (env('PROBASHLINK_MARKETPLACE_PAGE_APP_ID') ?? officialApp) !== officialApp ||
          (env('PROBASHLINK_MARKETPLACE_PAGE_ID') ?? officialPage) !== officialPage) return json({error:'PAGE_LANE_OFF'}, 503);
      const route = new URL(req.url).pathname.split('/').at(-1);
      if (!['page','staff-page-send','page-takeover'].includes(route || '')) return json({error:'NOT_FOUND'},404);
      if (req.method !== 'POST') return json({error:'METHOD_NOT_ALLOWED'},405);
      if (route === 'page') {
        const raw = await body(req,256000), secret=env('PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET');
        if (!secret) return json({error:'PAGE_LANE_OFF'},503);
        if (!await validSignature(raw,req.headers.get('x-hub-signature-256'),secret)) return json({error:'INVALID_SIGNATURE'},401);
        const envelope = JSON.parse(new TextDecoder().decode(raw));
        if (!isOfficialPageEnvelope(envelope)) return json({error:'WRONG_PAGE'},403);
        if (req.headers.has('x-probashlink-messenger-probe') || Object.hasOwn(envelope,'probashlink_bridge_probe')) return json({error:'USE_BRIDGE_PROBE_ROUTE'},400);
        let admitted = false;
        await receiveMarketplacePage(envelope,officialPage,async args => {
          if (!digits(args.p_peer)) throw Error('INVALID_REQUEST');
          if ((await allowPeer(args.p_peer)) !== true) return 'central';
          const decision = await rpc('app_marketplace_official_page_ingest', args);
          if (decision !== 'central') throw Error('INGRESS_UNAVAILABLE');
          admitted = true;
          return decision;
        }, async args => {
          if (!digits(args.p_peer)) throw Error('INVALID_REQUEST');
          if ((await allowPeer(args.p_peer)) !== true) return;
          const state = await rpc('app_marketplace_official_page_receipt',args);
          if (!['applied','held','unrelated'].includes(state)) throw Error('RECEIPT_UNAVAILABLE');
        });
        if (admitted) waitUntil(drain().catch(() => {}));
        return json({received:true});
      }
      const auth = req.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/)?.[1];
      if (!auth || auth === service) return json({error:'DENIED'},403);
      const takeover = route === 'page-takeover';
      const input = JSON.parse(new TextDecoder().decode(await body(req,512)));
      if (!input || !Number.isSafeInteger(input.id) || input.id < 1 ||
          (!takeover && !uuid(input.request_id)) || Object.keys(input).some(k => k !== 'id' && (takeover || k !== 'request_id'))) return json({error:'INVALID_REQUEST'},400);
      const owner = await rpc('app_marketplace_reply_identity',{p_id:input.id},auth);
      if (owner?.channel !== 'messenger' || !uuid(owner.subject) || typeof owner.agency !== 'string' || !Number.isSafeInteger(owner.version)) return json({error:'ASSIGNED_STAFF_REQUIRED'},403);
      // Only the service-side guarded lookup returns the PSID. It is never returned to staff clients.
      const identity = {p_id:input.id,p_subject:owner.subject,p_agency:owner.agency,p_version:owner.version};
      const peer = await rpc('app_marketplace_official_page_staff_peer',identity);
      if (!digits(peer) || (await allowPeer(peer)) !== true) return json({error:'AUDIENCE_DENIED'},403);
      if (takeover) {
        const detail = await rpc('app_marketplace_official_page_take_over',{p_agency:owner.agency,p_id:input.id},auth);
        if (detail?.state !== 'staff_active') return json({error:'TAKEOVER_DENIED'},409);
        return json({state:'staff_active',handover:{state:'staff_active',summary:detail.summary,updatedAt:detail.updatedAt}});
      }
      const token=env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');
      if (!token || (env('PROBASHLINK_ROUTED_REPLY_MODE') ?? 'enabled') !== 'enabled' ||
          (await rpc('app_marketplace_channel_settings',{}))?.send_enabled !== true) return json({error:'SEND_PAUSED'},503);
      const key = input.request_id;
      const attempt = await rpc('app_marketplace_official_page_reply_begin',{...identity,p_key:key});
      if (attempt?.state === 'accepted') return json({state:'accepted'});
      if (attempt?.state !== 'ready') return json({state:'review'},409);
      let provider: string | null = null;
      try {
        if (attempt.recipient !== peer || (await allowPeer(peer)) !== true || typeof attempt.text !== 'string' || !attempt.text.trim()) throw Error('STALE_DRAFT');
        if (await rpc('app_marketplace_official_page_staff_can_dispatch',{p_id:input.id,p_key:key,p_recipient:peer},auth) !== true) throw Error('DISPATCH_DENIED');
        const res = await transport(graph+'/'+officialPage+'/messages',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
          headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({messaging_type:'RESPONSE',recipient:{id:peer},message:{text:attempt.text,metadata:'pl-reply:'+key}})});
        if (res.ok) {
          const sent = await res.json();
          if (sent.recipient_id === peer && typeof sent.message_id === 'string' && sent.message_id.length > 0 && sent.message_id.length <= 500) provider=sent.message_id;
        } else await res.body?.cancel();
      } catch { /* The reservation prevents another attempt after an ambiguous provider outcome. */ }
      const saved = await rpc('app_marketplace_page_reply_finish',{p_key:key,p_provider:provider});
      if (!provider || saved !== true) return json({state:'review'},409);
      if (await rpc('app_marketplace_official_page_confirm_delivery',{p_key:key,p_provider:provider,p_peer:peer}) !== true) return json({state:'review'},409);
      return json({state:'accepted'});
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message === 'TOO_LARGE') return json({error:'BODY_TOO_LARGE'},413);
      if (message === 'INVALID_REQUEST' || error instanceof SyntaxError) return json({error:'INVALID_REQUEST'},400);
      return json({error:'PAGE_LANE_UNAVAILABLE'},503);
    }
  };
}
