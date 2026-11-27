import { officialMetaChannelEnabled } from '../_shared/official-meta/channel-policy.ts';
import { parseOfficialInteractions } from './interactions.ts';
import { officialMetaWebhook } from '../_shared/official-meta/ingress.ts';

type Json = Record<string, unknown>;
const object = (value: unknown): Json =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {};
const objects = (value: unknown): Json[] => Array.isArray(value) ? value.map(object) : [];
const id = (value: unknown): string | null =>
  typeof value === 'string' && /^[\w.+=:/-]{1,500}$/.test(value) ? value : null;
const peerId = (value: unknown): string | null =>
  typeof value === 'string' && /^\d{5,30}$/.test(value) ? value : null;

export function createOfficialMetaInbox(env: (name: string) => string | undefined, transport = fetch) {
  const origin = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const enabled = env('OFFICIAL_META_INGRESS_ENABLED') === 'true';
  const webhook = officialMetaWebhook({
    appSecret: env('OFFICIAL_META_APP_SECRET') ?? '',
    verifyToken: env('OFFICIAL_META_VERIFY_TOKEN') ?? '',
    accept: async received => {
      const entries = received.filter(({channel}) => officialMetaChannelEnabled(env,channel));
      // Signed records that cannot fit the existing numeric-peer contract are
      // terminally ignored, not retried as if storage were temporarily down.
      // Keep only safe counts: never log message bodies, peers or credentials.
      const ignored = {invalidMessages: 0, invalidReceipts: 0, invalidCollections: 0};
      const whatsappRecords = (value: unknown): Json[] => {
        if (value !== undefined && !Array.isArray(value)) {
          ignored.invalidCollections++;
          return [];
        }
        return objects(value);
      };
      const events = entries.flatMap(({channel, accountId, events}) => events.flatMap(event => {
        if(channel==='comment'||channel==='call')return [];
        const base = {channel, account: accountId};
        if (channel === 'whatsapp') {
          return [
            ...whatsappRecords(event.messages).flatMap(message => {
              const key = id(message.id), peer = peerId(message.from);
              if (!key || !peer) { ignored.invalidMessages++; return []; }
              return [{...base, key, peer, kind: 'message', payload: message}];
            }),
            ...whatsappRecords(event.statuses).flatMap(status => {
              const key = id(status.id), peer = peerId(status.recipient_id), state = status.status;
              if (!key || !peer || typeof state !== 'string' ||
                  !['sent', 'delivered', 'read', 'failed'].includes(state)) { ignored.invalidReceipts++; return []; }
              return [{...base, key: key + ':' + state, peer, kind: 'receipt', payload: status}];
            }),
          ];
        }
        const message = object(event.message);
        const peer = peerId(object(message.is_echo === true ? event.recipient : event.sender).id);
        if (!peer) return [];
        const key = id(message.mid);
        if (key) return [{...base, key, peer, kind: message.is_echo === true ? 'echo' : 'message', payload: event}];
        const delivery = object(event.delivery);
        const read = object(event.read);
        const deliveries = Array.isArray(delivery.mids)
          ? Array.from(new Set(delivery.mids.map(id).filter((mid): mid is string => mid !== null)))
          : [];
        const receipts: Array<typeof base & {key: string; peer: string; kind: string; payload: Json}> = deliveries.map(mid => ({
          ...base, key: 'delivery:' + mid, peer, kind: 'receipt',
          payload: {sender: event.sender, recipient: event.recipient, delivery: {...delivery, mids: [mid]}},
        }));
        const watermark = read.watermark;
        if (typeof watermark === 'number' && Number.isSafeInteger(watermark) && watermark > 0) {
          receipts.push({
            ...base, key: 'read:' + peer + ':' + watermark, peer, kind: 'receipt',
            payload: {sender: event.sender, recipient: event.recipient, read},
          });
        }
        return receipts;
      }));
      const interactions=await parseOfficialInteractions(entries);
      async function persist(name:string,values:unknown[]){
        if(!values.length)return;
        const response=await transport(new URL('/rest/v1/rpc/'+name,origin),{
          method:'POST',headers:{apikey:serviceKey!,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
          body:JSON.stringify({events:values}),redirect:'error',signal:AbortSignal.timeout(8000),
        });
        // RPCs complete synchronously (200/204). An async/partial response,
        // configuration/permission error, timeout or interrupted response does
        // not prove a commit; ingress must return 503 and let dedupe handle retry.
        if(response.status !== 200 && response.status !== 204) {
          await response.body?.cancel().catch(() => {});
          throw Error('EVENT_STORAGE_UNAVAILABLE');
        }
        await response.arrayBuffer();
      }
      const intakeRpc=env('OFFICIAL_META_AUTOMATIC_ROUTING_ENABLED')==='true'
        ? 'official_meta_accept_routed' : 'official_meta_accept';
      await persist(intakeRpc,events);
      await persist('official_meta_accept_interactions',interactions);
      if (Object.values(ignored).some(count => count > 0)) {
        console.warn('OFFICIAL_META_PERMANENTLY_IGNORED', ignored);
      }
      // No durable marker for an ignored-only batch. Mixed batches are ACKed
      // only after all supported records have completed the existing RPC path.
      return {durable: events.length > 0 || interactions.length > 0};

    },
  });
  return (request: Request) => enabled && origin && serviceKey
    ? webhook(request)
    : new Response(null, {status: 503, headers: {'Cache-Control': 'no-store'}});
}
