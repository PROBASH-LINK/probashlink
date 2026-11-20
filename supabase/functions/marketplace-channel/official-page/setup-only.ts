import { equalToken, validSignature } from '../../ai-channel/protocol.ts';
import { officialPage, officialApp, isOfficialPageEnvelope } from '../marketplace-messenger.ts';
import { configureOfficialPageSubscriptionOnly } from '../page-subscription.ts';

type Env = (key:string)=>string|undefined;
type Handler = (request:Request)=>Promise<Response>;
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const graph='https://graph.facebook.com/v22.0';
export const setupOnly='setup_only';
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fetchOptions={cache:'no-store',credentials:'omit',redirect:'error'} as const;

async function setupChallenge(url:URL,env:Env,transport:typeof fetch) {
  const challenge=url.searchParams.get('hub.challenge')??'';
  if(url.searchParams.get('hub.mode')!=='subscribe'||!challenge||challenge.length>200||/[^\x20-\x7e]/.test(challenge)||
     !await equalToken(url.searchParams.get('hub.verify_token')??'',env('PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN')??''))
    return reply({error:'VERIFICATION_FAILED'},403);
  const token=env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');
  if(!token)return reply({error:'PAGE_TOKEN_REQUIRED'},503);
  try {
    const r=await transport(graph+'/me?fields=id',{...fetchOptions,headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(12000)});
    if(!r.ok){void r.body?.cancel();return reply({error:'CENTRAL_PAGE_NOT_VERIFIED'},503);}
    if((await r.json())?.id!==officialPage)return reply({error:'CENTRAL_PAGE_NOT_VERIFIED'},503);
    return new Response(challenge,{headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});
  }catch{return reply({error:'CENTRAL_PAGE_NOT_VERIFIED'},503);}
}

function credentialKind(value:string) {
  if(/^sb_secret_[a-zA-Z0-9_-]{20,256}$/.test(value))return 'secret';
  if(value.length>4096 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value))return null;
  try {
    const decode=(part:string)=>JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));
    const [header,body]=value.split('.');
    const claims=decode(body);
    if(decode(header)?.alg!=='HS256'||claims?.ref!=='qxuxaymcsrjpzjserwzd'||claims?.role!=='service_role')return null;
    return 'jwt';
  } catch{return null;}
}

export async function operatorAuthorized(headers:Headers,env:Env,transport:typeof fetch) {
  const bearer=headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const keys=[...new Set([bearer,headers.get('apikey')].filter((k):k is string=>Boolean(k)))];
  const service=env('SUPABASE_SERVICE_ROLE_KEY');
  if(service)for(const key of keys)if(await equalToken(key,service))return true;
  for(const key of keys){
    const kind=credentialKind(key);if(!kind)continue;
    // Parsed claims only reject unrelated inputs. The project gateway/PostgREST
    // must authorize the caller's own credential for this service-only, read-only
    // RPC. Never substitute a server credential into this verification request.
    try{
      const proofHeaders:Record<string,string>={apikey:key,'Content-Type':'application/json'};
      if(kind==='jwt')proofHeaders.Authorization='Bearer '+key;
      const r=await transport(central+'/rest/v1/rpc/app_marketplace_channel_settings',{
        ...fetchOptions,method:'POST',headers:proofHeaders,body:'{}',signal:AbortSignal.timeout(12000)});
      if(!r.ok){void r.body?.cancel();continue;}
      const settings=await r.json();
      if(typeof settings?.send_enabled==='boolean' && typeof settings?.assistant_enabled==='boolean')return true;
    }catch{/* Authorization stays closed if the independent project check fails. */}
  }
  return false;
}
async function bounded(request:Request,limit:number) {
  const reader=request.body?.getReader();
  if (!reader || Number(request.headers.get('content-length')??0)>limit) {void reader?.cancel();return null;}
  const chunks:Uint8Array[]=[];let size=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();if(done)break;
      size+=value.byteLength;if(size>limit){void reader.cancel();return null;}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return bytes;
}
export function routeSetupOnly(env:Env, previous:Handler, transport:typeof fetch=fetch):Handler {
  return async req=>{
    if(env('PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE')!==setupOnly)return previous(req);
    const path=new URL(req.url).pathname.replace(/\/+$/,'').split('/').at(-1);
    if(!['marketplace-channel','page','page-subscription','page-takeover','page-drain','staff-page-send'].includes(path??''))return previous(req);
    if(path==='page-takeover'||path==='page-drain'||path==='staff-page-send')return reply({error:'SETUP_ONLY_MESSAGING_DISABLED'},403);
    const bridge=env('PROBASHLINK_MARKETPLACE_PAGE_BRIDGE')==='enabled';
    const config=env('SUPABASE_URL')===central &&
      (env('PROBASHLINK_COMMUNICATION_MODE')??env('PROBASHLINK_DATABASE_MODE')??'central')==='central' &&
      (env('PROBASHLINK_MARKETPLACE_PAGE_ID')??officialPage)===officialPage &&
      (env('PROBASHLINK_MARKETPLACE_PAGE_APP_ID')??officialApp)===officialApp;
    if(!config)return reply({error:'OFFICIAL_CENTRAL_CONFIGURATION_REQUIRED'},503);
    if(path==='page' && req.method==='GET') return setupChallenge(new URL(req.url),env,transport);
    if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
    if(path==='page'){
      if(req.headers.has('x-probashlink-messenger-probe'))return previous(req);
      if(!bridge)return reply({error:'OFFICIAL_PAGE_BRIDGE_DISABLED'},503);
      const secret=env('PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET');
      if(!secret)return reply({error:'PAGE_SECRET_UNAVAILABLE'},503);
      const raw=await bounded(req,6_000_000);
      if(raw===null)return reply({error:'PAGE_BODY_UNAVAILABLE'},413);
      if(!await validSignature(raw,req.headers.get('x-hub-signature-256'),secret))return reply({error:'INVALID_SIGNATURE'},401);
      let envelope;
      try{envelope=JSON.parse(new TextDecoder().decode(raw));}catch{return reply({error:'INVALID_PAGE_ENVELOPE'},400);}
      if(!isOfficialPageEnvelope(envelope))return reply({error:'WRONG_PAGE'},403);
      if(Object.hasOwn(envelope,'probashlink_bridge_probe'))return reply({error:'INVALID_BRIDGE_PROBE'},400);
      // No persistence, CRM lookup, worker scheduling, Graph request or customer payload in the response.
      return reply({received:true,mode:setupOnly,customer_intake:false,outbound_messaging:false});
    }
    // Studio Test can pass the selected project key in either header. Only an
    // exact server-side secret grants control; an unsigned role claim is insufficient.
    if(!await operatorAuthorized(req.headers,env,transport))return reply({error:'DENIED'},403);
    let operation='configure_setup_only_subscription';
    if(path==='marketplace-channel'){
      const raw=await bounded(req,512);if(raw===null)return reply({error:'INVALID_OPERATOR_OPERATION'},400);
      try{
        const input=JSON.parse(new TextDecoder().decode(raw));
        if(!input||typeof input!=='object'||Object.keys(input).length!==1||
          !['inspect_setup_only','configure_setup_only_subscription'].includes(input.operation))throw Error();
        operation=input.operation;
      }catch{return reply({error:'INVALID_OPERATOR_OPERATION'},400);}
    }
    if(operation==='inspect_setup_only')return reply({mode:setupOnly,app:officialApp,page:officialPage,shared_bridge_enabled:bridge,
      customer_intake:false,outbound_messaging:false,central_enrollment:'not_requested'});
    if(!bridge)return reply({error:'OFFICIAL_PAGE_BRIDGE_DISABLED'},409);
    const call=async(url:string,init:RequestInit)=>{
      const response=await transport(url,{...init,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!response.ok){void response.body?.cancel();throw Error('SETUP_UPSTREAM_UNAVAILABLE');}
      return response.json();
    };
    try{return await configureOfficialPageSubscriptionOnly(env,graph,central+'/functions/v1/marketplace-channel/page',call);}
    catch{return reply({error:'SETUP_SUBSCRIPTION_UPSTREAM_UNAVAILABLE'},503);}
  };
}
