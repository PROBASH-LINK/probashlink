const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const page = '1444015505466912';
const encoder = new TextEncoder();
const limit = 6_000_000; // Existing company callback's UTF-8 transport ceiling.

const failure = (error: string, status: number) =>
  Response.json({error}, {status, headers: {'Cache-Control': 'no-store'}});

async function inspect(request: Request, ceiling: number): Promise<Uint8Array | null> {
  const reader = request.clone().body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > ceiling) return null;
      parts.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const raw = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {raw.set(part,offset); offset += part.length;}
  return raw;
}

/** Keep the live shared callback; send only official Page entries to Central.
 * Agency handlers receive their original signed request unless a mixed official
 * batch has to be split. In that case verify first, then sign each subset. */
export async function routeMarketplacePage(request: Request, env: (key: string) => string | undefined,
  original: (request: Request) => Promise<Response>, transport: typeof fetch = fetch): Promise<Response> {
  if (request.method !== 'POST' || !/\/company-messenger\/?$/.test(new URL(request.url).pathname)) return original(request);
  const probeHeader = request.headers.get('x-probashlink-messenger-probe');
  if (probeHeader !== null && probeHeader !== 'v1') return failure('INVALID_BRIDGE_PROBE',400);
  const probe = probeHeader === 'v1';
  if (!probe && env('PROBASHLINK_MARKETPLACE_PAGE_BRIDGE') !== 'enabled') return original(request);
  let raw: Uint8Array | null;
  let envelope: {object?:unknown;entry?:Array<{id?:unknown;messaging?:unknown}|null>;probashlink_bridge_probe?:unknown};
  try {
    raw = await inspect(request,probe ? 1024 : limit);
    if (!raw) return failure('PAYLOAD_TOO_LARGE',413);
    const text = new TextDecoder('utf-8',{fatal:true}).decode(raw);
    if (text.length > 2_000_000) return failure('PAYLOAD_TOO_LARGE',413);
    envelope = JSON.parse(text);
  } catch {return probe ? failure('INVALID_BRIDGE_PROBE',400) : original(request);}
  if (envelope?.object !== 'page' || !Array.isArray(envelope.entry)) return probe ? failure('INVALID_BRIDGE_PROBE',400) : original(request);
  if (probe || Object.hasOwn(envelope,'probashlink_bridge_probe')) {
    const entry = envelope.entry[0], nonce = envelope.probashlink_bridge_probe;
    if (!probe || Object.keys(envelope).length !== 3 || envelope.entry.length !== 1 ||
        entry?.id !== page || Object.keys(entry).length !== 2 || !Array.isArray(entry.messaging) || entry.messaging.length ||
        typeof nonce !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/.test(nonce))
      return failure('INVALID_BRIDGE_PROBE',400);
  }
  const own: unknown[] = [], other: unknown[] = [];
  for (const entry of envelope.entry) (entry?.id === page ? own : other).push(entry);
  if (!own.length) return original(request);
  const unverified = async (code: string, status: number) => {
    // A shared callback can receive agency events authenticated by another
    // configured app. The original router verifies that raw request itself.
    if (other.length) {
      const response=await original(request).catch(()=>null);
      if (response) void response.body?.cancel().catch(()=>{});
    }
    return failure(code,status);
  };
  const secret = env('PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET');
  if (!secret || env('SUPABASE_URL') !== central) return unverified('MARKETPLACE_BRIDGE_UNAVAILABLE',503);
  const signature = request.headers.get('x-hub-signature-256') || '';
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return unverified('INVALID_SIGNATURE',401);
  try {
    const key = await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
    const mac = Uint8Array.from(signature.slice(7).match(/../g)!, pair => parseInt(pair,16));
    if (!await crypto.subtle.verify('HMAC',key,mac,new Uint8Array(raw))) return unverified('INVALID_SIGNATURE',401);
    async function signedSubset(entries: unknown[]) {
      const body = JSON.stringify({...envelope,entry:entries});
      const digest = new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(body)));
      const signed = 'sha256='+Array.from(digest, b=>b.toString(16).padStart(2,'0')).join('');
      return {body,headers:{'Content-Type':'application/json','x-hub-signature-256':signed}};
    }
    const forwarded = other.length ? await signedSubset(own) :
      {body:new Uint8Array(raw),headers:{'Content-Type':'application/json','x-hub-signature-256':signature}};
    const remaining = other.length ? await signedSubset(other) : null;
    const oldResponse = remaining
      ? original(new Request(request.url,{method:'POST',...remaining})).catch(()=>failure('AGENCY_INGRESS_UNAVAILABLE',503))
      : Promise.resolve(null);
    const officialResponse = transport(central+'/functions/v1/marketplace-channel/page',
      {method:'POST',body:forwarded.body,headers:probe ? {...forwarded.headers,'x-probashlink-messenger-probe':'v1'} : forwarded.headers,
        redirect:'error',signal:AbortSignal.timeout(25000)})
      .then(async res => {
        if (!res.ok) {void res.body?.cancel();return null;}
        return await res.json();
      }).catch(()=>null);
    // Wait for both durably idempotent lanes, including when one fails.
    const [agency,accepted] = await Promise.all([oldResponse,officialResponse]);
    if (agency && !agency.ok) return agency;
    if (agency && (await agency.clone().json().catch(()=>null))?.received !== true)
      return failure('AGENCY_INGESTION_UNCONFIRMED',503);
    if (probe) {
      if (other.length || accepted?.bridge_probe !== envelope.probashlink_bridge_probe ||
          accepted?.page !== page) return failure('MARKETPLACE_BRIDGE_PROBE_FAILED',503);
      return Response.json({page,bridge_probe:accepted.bridge_probe},{headers:{'Cache-Control':'no-store'}});
    }
    if (accepted?.received !== true) return failure('MARKETPLACE_INGESTION_UNCONFIRMED',503);
    return agency || Response.json({received:true},{headers:{'Cache-Control':'no-store'}});
  } catch {return failure('MARKETPLACE_INGESTION_UNCONFIRMED',503);}
}
