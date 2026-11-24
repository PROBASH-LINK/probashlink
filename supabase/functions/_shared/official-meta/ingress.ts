import { equalToken, validSignature } from '../../ai-channel/protocol.ts';

export const officialMetaAssets = {
  page: '1444015505466912',
  waba: '1124770890155238',
  phone: '1495328603655136',
} as const;

type Item = Record<string, unknown>;
const object = (value: unknown): Item =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {};
const list = (value: unknown): Item[] => Array.isArray(value) ? value.map(object) : [];

export type OfficialMetaEntry = {
  channel: 'whatsapp' | 'messenger' | 'comment' | 'call';
  accountId: string;
  events: Item[];
};

export function selectOfficialMetaEntries(payload: unknown): OfficialMetaEntry[] {
  const root = object(payload);
  const entries = list(root.entry);
  if (root.object === 'page') {
    const comments:OfficialMetaEntry[]=entries.filter(entry=>entry.id===officialMetaAssets.page)
      .map(entry=>({channel:'comment',accountId:officialMetaAssets.page,events:list(entry.changes)
        .filter(change=>change.field==='feed'&&object(change.value).item==='comment')
        .map(change=>({value:object(change.value),time:entry.time}))}));
    const messages = entries.filter(entry => entry.id === officialMetaAssets.page)
      .map<OfficialMetaEntry>(entry => ({
        channel: 'messenger',
        accountId: officialMetaAssets.page,
        events: list(entry.messaging).filter(event => {
          const message = object(event.message);
          const account = message.is_echo === true ? object(event.sender) : object(event.recipient);
          return account.id === officialMetaAssets.page;
        }),
      }))
      .filter(entry => entry.events.length > 0);
    return [...messages,...comments.filter(entry=>entry.events.length>0)];
  }
  if (root.object !== 'whatsapp_business_account') return [];
  const calls:OfficialMetaEntry[]=entries.filter(entry=>entry.id===officialMetaAssets.waba)
    .map(entry=>({channel:'call',accountId:officialMetaAssets.phone,events:list(entry.changes)
      .filter(change=>change.field==='calls'&&object(object(change.value).metadata).phone_number_id===officialMetaAssets.phone)}));
  const messages=entries.filter(entry => entry.id === officialMetaAssets.waba)
    .map<OfficialMetaEntry>(entry => ({
      channel: 'whatsapp',
      accountId: officialMetaAssets.phone,
      events: list(entry.changes).filter(change => {
        const value = object(change.value);
        return change.field === 'messages' && value.messaging_product === 'whatsapp' &&
          object(value.metadata).phone_number_id === officialMetaAssets.phone;
      }).map(change => object(change.value)),
    }))
    .filter(entry => entry.events.length > 0);
  return [...messages,...calls.filter(entry=>entry.events.length>0)];
}

const payloadLimit = 2_000_000;

export function officialMetaWebhook(config: {
  appSecret: string;
  verifyToken: string;
  // Resolve only after the whole selected batch has been durably accepted.
  accept: (entries: OfficialMetaEntry[]) => Promise<void | {durable: boolean}>;
}) {
  return async (request: Request): Promise<Response> => {
    const respond = (status: number, body: string | null = null) =>
      new Response(body, { status, headers: { 'Cache-Control': 'no-store' } });
    if (!config.appSecret || config.verifyToken.length < 16) return respond(503);
    if (request.method === 'GET') {
      const query = new URL(request.url).searchParams;
      const challenge = query.get('hub.challenge');
      if (query.get('hub.mode') !== 'subscribe' || !challenge ||
        !await equalToken(query.get('hub.verify_token') ?? '', config.verifyToken)) return respond(403);
      return respond(200, challenge);
    }
    if (request.method !== 'POST') return respond(405);
    const signature = request.headers.get('x-hub-signature-256');
    if (!signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return respond(401);
    if (Number(request.headers.get('content-length')) > payloadLimit) return respond(413);
    const reader = request.body?.getReader();
    if (!reader) return respond(400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > payloadLimit) return respond(413);
        chunks.push(part.value);
      }
    } catch {
      return respond(400);
    } finally {
      await reader.cancel().catch(() => {});
    }
    const raw = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      raw.set(chunk, offset);
      offset += chunk.byteLength;
    }
    if (!await validSignature(raw, signature, config.appSecret)) return respond(401);
    let payload: unknown;
    try {
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
    } catch {
      return respond(400);
    }
    const entries = selectOfficialMetaEntries(payload);
    if (entries.length > 0) {
      try {
        const accepted = await config.accept(entries);
        if (accepted && accepted.durable) return new Response(null, {status: 200, headers: {
          'Cache-Control': 'no-store', 'X-Official-Meta-Durable': 'accepted',
        }});
      } catch {
        return respond(503);
      }
    }
    return respond(200);
  };
}
