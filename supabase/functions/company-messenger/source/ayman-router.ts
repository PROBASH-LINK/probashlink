type RouterConfig = {databaseUrl: string; serviceKey: string};
type Verify = (raw: string, signature: string, secret: string) => Promise<boolean>;
type Original = (request: Request) => Promise<Response>;
export const AYMAN_PAGE_ID = '1361065357093972';
const AYMAN_APP_ID = '4339647366290571';
class AymanBridgeFailure extends Error {
 constructor(readonly code: string, readonly status = 503) {super(code);}
}
const fail = (code: string, status = 503) => Response.json({error: code}, {
 status, headers: {'Cache-Control': 'private, no-store'},
});
async function boundedText(request: Request): Promise<string> {
 // Preserve the live outer router's 2,000,000 UTF-16 code-unit limit. UTF-8
 // needs at most three bytes per code unit, so bound transport memory too.
 const limit=6_000_000;
 const reader=request.body?.getReader();if(!reader)return '';
 const chunks:Uint8Array[]=[];let total=0;
 try {
  while(true){const value=await reader.read();if(value.done)break;total+=value.value.byteLength;
   if(total>limit)throw new AymanBridgeFailure('PAYLOAD_TOO_LARGE',413);chunks.push(value.value);}
 } finally {
  // A cloned request is a tee: awaiting cancellation can wait forever for the
  // untouched original branch. Release this reader without blocking rejection.
  void reader.cancel().catch(()=>{});reader.releaseLock();
 }
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 if(text.length>2_000_000)throw new AymanBridgeFailure('PAYLOAD_TOO_LARGE',413);
 return text;
}
async function signature(raw: string, secret: string): Promise<string> {
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(raw)));
 return 'sha256='+Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
}
async function forwardOwnPage(raw: string, body: {entry: Array<{id?:unknown}>}, request: Request,
 config: RouterConfig, verify: Verify, transport: typeof fetch): Promise<void> {
 let origin:string;
 try {
  const parsed=new URL(config.databaseUrl);
  if(parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw Error();
  origin=parsed.origin;
 } catch {throw new AymanBridgeFailure('AYMAN_CONFIGURATION_UNAVAILABLE');}
 if(!['https://qxuxaymcsrjpzjserwzd.supabase.co','https://api.alislahint.com'].includes(origin)||!config.serviceKey)
  throw new AymanBridgeFailure('AYMAN_CONFIGURATION_UNAVAILABLE');
 const cResponse=await transport(origin+'/rest/v1/rpc/ayman_company_messenger_bridge_config',{
  method:'POST',headers:{apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Content-Type':'application/json'},
  body:'{}',redirect:'error',signal:AbortSignal.timeout(8000),
 });
 if(!cResponse.ok)throw new AymanBridgeFailure('AYMAN_CONFIGURATION_UNAVAILABLE');
 const c=await cResponse.json();
 if(c?.company!=='ayman'||c.app_id!==AYMAN_APP_ID||c.account!==AYMAN_PAGE_ID||c.enabled!==true
  ||typeof c.ingress_secret!=='string'||!c.ingress_secret
  ||typeof c.receiver_secret!=='string'||c.receiver_secret.length<32||c.receiver_secret===c.ingress_secret)
  throw new AymanBridgeFailure('AYMAN_CONFIGURATION_UNAVAILABLE');
 if(!await verify(raw,request.headers.get('x-hub-signature-256')||'',c.ingress_secret))
  throw new AymanBridgeFailure('INVALID_SIGNATURE',401);
 const forwarded=JSON.stringify({object:'page',entry:body.entry.filter(e=>e?.id===AYMAN_PAGE_ID)});
 const received=await transport(origin+'/functions/v1/ayman-messenger',{
  method:'POST',headers:{'Content-Type':'application/json','x-hub-signature-256':await signature(forwarded,c.receiver_secret)},
  body:forwarded,redirect:'error',signal:AbortSignal.timeout(25000),
 });
 const result=await received.json().catch(()=>null);
 if(!received.ok||result?.received!==true||result.company!=='ayman'||result.account!==AYMAN_PAGE_ID)
  throw new AymanBridgeFailure('AYMAN_INGESTION_NOT_CONFIRMED');
}

/** Add only this exact Page before the unchanged SRP/Thawabet receiver.
 * Own-only traffic never reads the old company configuration. For mixed batches,
 * old ingestion and the own relay run independently; either failure requests a
 * whole-batch retry while each receiver's durable ledger protects duplicates.
 * GET verification, sends and every unrelated envelope retain the original path.
 */
export async function routeAymanMessenger(request: Request,config:RouterConfig,original:Original,
 verify:Verify,transport:typeof fetch=fetch):Promise<Response>{
 const url=new URL(request.url);
 if(request.method!=='POST'||url.pathname.endsWith('/send'))return original(request);
 let raw:string,body:{object?:unknown;entry?:Array<{id?:unknown}>};
 try {raw=await boundedText(request.clone());body=JSON.parse(raw);}
 catch(error){if(error instanceof AymanBridgeFailure)return fail(error.code,error.status);return original(request);}
 if(body?.object!=='page'||!Array.isArray(body.entry)||!body.entry.some(e=>e?.id===AYMAN_PAGE_ID))
  return original(request);
 const hasOther=body.entry.some(e=>e?.id!==AYMAN_PAGE_ID);
 const own=forwardOwnPage(raw,body as {entry:Array<{id?:unknown}>},request,config,verify,transport)
  .then(()=>({ok:true as const})).catch(error=>({ok:false as const,
   code:error instanceof AymanBridgeFailure?error.code:'AYMAN_INGESTION_NOT_CONFIRMED',
   status:error instanceof AymanBridgeFailure?error.status:503}));
 const old=hasOther?Promise.resolve().then(()=>original(request)).catch(()=>fail('PROCESSING_NOT_CONFIRMED')):Promise.resolve(null);
 const [ownResult,oldResult]=await Promise.all([own,old]);
 if(oldResult&&!oldResult.ok)return oldResult;
 if(ownResult.ok===false)return fail(ownResult.code,ownResult.status);
 return oldResult||Response.json({received:true},{headers:{'Cache-Control':'private, no-store'}});
}
