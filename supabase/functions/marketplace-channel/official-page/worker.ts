import { drainMarketplaceAgent, type Rpc } from '../marketplace-agent.ts';
import { officialPage, officialApp } from '../marketplace-messenger.ts';

type Env = (name: string) => string | undefined;
type Options = {
  rpc?: Rpc;
  allowRecipient?: (peer: string) => boolean | Promise<boolean>;
};
const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const pageMessages = 'https://graph.facebook.com/v22.0/' + officialPage + '/messages';
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {};
const uuid = (value: unknown) => typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
const peer = (value: unknown): value is string => typeof value === 'string' && /^\d{5,30}$/.test(value);

/** Callable from an authenticated operator route or the signed Page receiver after
 * durable ingestion. The caller supplies the enrolled audience for this release. */
export function createOfficialPageAgent(env: Env, transport: typeof fetch = fetch, options: Options = {}) {
  const rpc: Rpc = options.rpc || (async (name, args) => {
    const service = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!service) throw Error('CENTRAL_SERVICE_REQUIRED');
    const response = await transport(central + '/rest/v1/rpc/' + name, {
      method:'POST', headers:{apikey:service, Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify(args), cache:'no-store', redirect:'error', credentials:'omit', signal:AbortSignal.timeout(12_000),
    });
    if (!response.ok) {
      void response.body?.cancel();
      throw Error('PAGE_AGENT_RPC_UNAVAILABLE');
    }
    return response.json();
  });

  return async function drain() {
    const allowRecipient = options.allowRecipient;
    const token = env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');
    if (!allowRecipient || !token || env('SUPABASE_URL') !== central ||
        env('PROBASHLINK_MARKETPLACE_PAGE_BRIDGE') !== 'enabled' ||
        (env('PROBASHLINK_COMMUNICATION_MODE') ?? env('PROBASHLINK_DATABASE_MODE') ?? 'central') !== 'central' ||
        (env('PROBASHLINK_MARKETPLACE_AGENT_MODE') ?? 'enabled') !== 'enabled' ||
        (env('PROBASHLINK_MARKETPLACE_PAGE_ID') ?? officialPage) !== officialPage ||
        (env('PROBASHLINK_MARKETPLACE_PAGE_APP_ID') ?? officialApp) !== officialApp) return;

    const settings = object(await rpc('app_marketplace_channel_settings', {}));
    if (settings.assistant_enabled !== true || settings.send_enabled !== true) return;
    const key = env('OPENAI_API_KEY') || object(await rpc('ai_openai_config', {}).catch(()=>null)).key;

    // Keep the central classifier, bounded loop, decision evidence and uncertain
    // send protocol. Replace only its transport-specific database entry points.
    let graphStarted = false;
    let reservation: {id:unknown; lease:unknown; recipient:string} | null = null;
    const scoped: Rpc = async (name, args) => {
      if (name === 'app_marketplace_agent_claim') {
        reservation = null;
        graphStarted = false;
        return rpc('app_marketplace_agent_claim_page', {});
      }
      if (name === 'app_marketplace_agent_decide') {
        const result = await rpc('app_marketplace_official_page_agent_decide', args);
        if (result === null) return null;
        const packet = object(result);
        if (!uuid(args.p_id) || !uuid(args.p_lease) || packet.channel !== 'messenger' ||
            !peer(packet.recipient) || typeof packet.text !== 'string' ||
            !packet.text.trim() || packet.text.length > 2000) throw Error('INVALID_OFFICIAL_PAGE_RESERVATION');
        reservation = {id:args.p_id,lease:args.p_lease,recipient:packet.recipient};
        return packet;
      }
      if (name === 'app_marketplace_agent_authorize_dispatch') {
        if (args.p_channel !== 'messenger' || !peer(args.p_recipient)) throw Error('INVALID_PAGE_DESTINATION');
        if (await allowRecipient(args.p_recipient) !== true) {
          // This worker owns the reserved packet; retain it for review without a
          // provider ID. A SQL takeover that already suppressed it will win.
          await rpc('app_marketplace_agent_finish', {p_id:args.p_id,p_lease:args.p_lease,p_provider:null});
          return false;
        }
        return rpc('app_marketplace_official_page_agent_can_dispatch',
          {p_id:args.p_id,p_lease:args.p_lease,p_recipient:args.p_recipient});
      }
      if (name === 'app_marketplace_agent_finish') {
        if (!reservation || reservation.id !== args.p_id || reservation.lease !== args.p_lease)
          throw Error('OFFICIAL_PAGE_LEASE_MISMATCH');
        // A SQL authorization call can commit and lose its HTTP response. Do
        // not clear that lease by treating it as a failed Graph submission.
        if (!graphStarted) return false;
        const finished = await rpc(name, args);
        if (typeof args.p_provider === 'string' && (finished !== true ||
            await rpc('app_marketplace_official_page_confirm_delivery',
              {p_key:args.p_id,p_provider:args.p_provider,p_peer:reservation.recipient}) !== true))
          throw Error('PAGE_SEND_LEDGER_UNCONFIRMED');
        return finished;
      }
      throw Error('UNEXPECTED_PAGE_AGENT_OPERATION');
    };

    await drainMarketplaceAgent(scoped, typeof key === 'string' ? key : '', async (packet, id, authorize) => {
      const body = JSON.stringify({messaging_type:'RESPONSE',recipient:{id:packet.recipient},
        message:{text:packet.text,metadata:'pl-reply:'+id}});
      const headers = {Authorization:'Bearer '+token,'Content-Type':'application/json'};
      // This is the final asynchronous operation before the one Graph POST.
      await authorize();
      graphStarted = true;
      const response = await transport(pageMessages, {method:'POST',headers,body,cache:'no-store',
        redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12_000)});
      if (!response.ok) {
        void response.body?.cancel();
        throw Error('PAGE_SEND_UNCONFIRMED');
      }
      const sent = object(await response.json());
      if (sent.recipient_id !== packet.recipient || typeof sent.message_id !== 'string' ||
          !sent.message_id.trim() || sent.message_id.length > 500) throw Error('PAGE_SEND_UNCONFIRMED');
      return sent.message_id;
    }, transport);
  };
}
