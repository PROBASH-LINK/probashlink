import { officialApp, officialPage } from './marketplace-messenger.ts';

const fields = ['messages','messaging_postbacks','message_echoes','message_deliveries','message_reads'];
type Subscription = {id?:string; object?:string; callback_url?:string; active?:boolean;
  fields?:Array<string|{name:string}>; subscribed_fields?:string[]};
type Call = (url:string, init:RequestInit)=>Promise<unknown>;
type Env = (key:string)=>string|undefined;
const status = (error:string, code=409)=>Response.json({error},{status:code,headers:{'Cache-Control':'no-store'}});
type Readiness = {dependencies:(requireChallenge:boolean)=>Promise<boolean>; provenBridge:()=>Promise<boolean>};
const sharedCallback = 'https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/company-messenger';

async function probeSharedCallback(call:Call, secret:string) {
  const nonce=crypto.randomUUID();
  const body=JSON.stringify({object:'page',entry:[{id:officialPage,messaging:[]}],probashlink_bridge_probe:nonce});
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(body)));
  const signature='sha256='+Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
  const result=await call(sharedCallback,{method:'POST',headers:{'Content-Type':'application/json',
    'x-hub-signature-256':signature,'x-probashlink-messenger-probe':'v1'},body}) as
    {page?:string;bridge_probe?:string};
  return result?.page===officialPage && result.bridge_probe===nonce;
}

// Operator-only. Manage the subscription for this Page, never the app-wide callback.
export async function enrollOfficialPage(env:Env, graph:string, callback:string, call:Call, enable:()=>Promise<boolean>, readiness?:Readiness) {
  return configurePage(env,graph,callback,call,enable,readiness);
}

/** Register the Page's provider fields only, through the verified shared callback.
 * This mode does not assert Central readiness or change any database state. */
export async function configureOfficialPageSubscriptionOnly(env:Env, graph:string, callback:string, call:Call) {
  return configurePage(env,graph,callback,call,null);
}

async function configurePage(env:Env, graph:string, callback:string, call:Call, enable:(()=>Promise<boolean>)|null, readiness?:Readiness) {
  const app=env('PROBASHLINK_MARKETPLACE_PAGE_APP_ID') || officialApp;
  const token=env('PROBASHLINK_MARKETPLACE_PAGE_TOKEN');
  const secret=env('PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET');
  if (!/^\d+$/.test(app) || !secret || !token || !env('PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN') ||
      (env('PROBASHLINK_MARKETPLACE_PAGE_ID') || officialPage)!==officialPage)
    return status('PAGE_CONFIGURATION_REQUIRED',503);
  if (readiness && !await readiness.dependencies(false)) return status('CENTRAL_PAGE_DEPENDENCIES_REQUIRED');
  const appHeaders={Authorization:'Bearer '+app+'|'+secret};
  const pageHeaders={Authorization:'Bearer '+token};
  const identity=await call(graph+'/me?fields=id',{headers:pageHeaders}) as {id?:string};
  if (identity.id!==officialPage) return status('PAGE_TOKEN_ID_MISMATCH');
  // Use a batch body so the Page token is absent from request URLs.
  const batch=new URLSearchParams({batch:JSON.stringify([{method:'GET',relative_url:'debug_token?input_token='+encodeURIComponent(token)}])});
  const result=await call(graph+'/',{method:'POST',headers:appHeaders,body:batch}) as Array<{code:number;body:string}>;
  if (!Array.isArray(result) || result[0]?.code!==200) return status('PAGE_TOKEN_SCOPE_UNCONFIRMED');
  const tokenInfo=JSON.parse(result[0].body)?.data;
  if (tokenInfo?.is_valid!==true || tokenInfo.app_id!==app || !Array.isArray(tokenInfo.scopes) ||
      !tokenInfo.scopes.includes('pages_messaging')) return status('PAGES_MESSAGING_REQUIRED');
  if (!tokenInfo.scopes.includes('pages_manage_metadata')) return status('PAGE_METADATA_PERMISSION_REQUIRED');

  const configured=await call(graph+'/'+app+'/subscriptions',{headers:appHeaders}) as {data?:Subscription[]};
  const allowBridge=env('PROBASHLINK_MARKETPLACE_PAGE_BRIDGE')==='enabled' && (Boolean(readiness) || enable===null);
  const page=configured.data?.find(s=>s.object==='page' && s.active===true &&
    ((enable!==null && s.callback_url===callback) || (allowBridge && s.callback_url===sharedCallback)));
  if (!page) return status(enable===null?'EXISTING_SHARED_PAGE_CALLBACK_REQUIRED':'DEDICATED_PAGE_CALLBACK_REQUIRED');
  const appFields=page.fields?.map(f=>typeof f==='string'?f:f.name) || [];
  if (!fields.every(f=>appFields.includes(f))) {
    if (enable===null) return Response.json({error:'APP_WEBHOOK_FIELDS_REQUIRED',app,page:officialPage,
      missing_app_fields:fields.filter(f=>!appFields.includes(f)),central_enrollment:'not_requested'},
      {status:409,headers:{'Cache-Control':'no-store'}});
    return status('APP_WEBHOOK_FIELDS_REQUIRED');
  }
  if (page.callback_url===sharedCallback) {
    // Meta's Page-object callback is already verified. Confirm the new internal
    // route independently, without a customer event or any change to that URL.
    if (!await probeSharedCallback(call,secret) || (readiness && !await readiness.provenBridge()))
      return status('SHARED_PAGE_BRIDGE_UNCONFIRMED');
  } else if (readiness && !await readiness.dependencies(true)) return status('PAGE_HANDSHAKE_REQUIRED');

  const pagePath=graph+'/'+officialPage+'/subscribed_apps';
  const read=async()=>{
    const data=await call(pagePath+'?fields=id,subscribed_fields&limit=100',{headers:pageHeaders}) as {
      data?:Subscription[];paging?:{next?:string}};
    if (!Array.isArray(data.data)) throw Error('PAGE_SUBSCRIPTIONS_UNAVAILABLE');
    const existing=data.data.find(s=>s.id===app);
    if ((!existing && data.paging?.next) || (existing && (!Array.isArray(existing.subscribed_fields) ||
        !existing.subscribed_fields.every(f=>typeof f==='string')))) throw Error('PAGE_SUBSCRIPTIONS_INCOMPLETE');
    return existing ? existing.subscribed_fields! : null;
  };
  let prior: string[] | null;
  try { prior=await read(); }
  catch { return status('PAGE_SUBSCRIPTION_INVENTORY_UNAVAILABLE',503); }
  const requested=[...new Set([...(prior ?? []),...fields])];
  let observed: string[] | null=prior;
  let metaWrite: 'not_attempted' | 'acknowledged' | 'unconfirmed'='not_attempted';
  const partial=(error:string,code:number,central:'not_attempted'|'declined'|'unconfirmed',readback:boolean)=>
    Response.json({error,page:officialPage,app,meta_write:metaWrite,prior_fields:prior,
      requested_fields:requested,readback_available:readback,observed_fields:readback ? observed : null,
      central_enrollment:enable===null?'not_requested':central},{status:code,headers:{'Cache-Control':'no-store'}});
  if (!fields.every(f=>prior?.includes(f))) {
    metaWrite='unconfirmed';
    try {
      const saved=await call(pagePath,{method:'POST',headers:pageHeaders,
        body:new URLSearchParams({subscribed_fields:requested.join(',')})}) as {success?:boolean}|null;
      if (saved?.success===true) metaWrite='acknowledged';
    } catch { /* Meta may have applied the request before the response was lost. */ }
    try { observed=await read(); }
    catch { return partial('PAGE_SUBSCRIPTION_READBACK_UNAVAILABLE',503,'not_attempted',false); }
    if (!requested.every(f=>observed?.includes(f)))
      return partial('PAGE_SUBSCRIPTION_UNCONFIRMED',409,'not_attempted',true);
  }
  if (enable===null) return Response.json({app,page:officialPage,mode:'setup_only',fields_subscribed:true,
    prior_fields:prior,subscribed_fields:observed,meta_write:metaWrite,central_enrollment:'not_requested',
    customer_intake:false,outbound_messaging:false},{headers:{'Cache-Control':'no-store'}});
  try {
    if (!await enable()) return partial('PAGE_HANDSHAKE_OR_CENTRAL_WRITES_REQUIRED',409,'declined',true);
  } catch {
    // A lost RPC response may follow a commit. Retrying starts with a fresh Graph
    // inventory; withdrawing the App could remove unrelated fields on this Page.
    return partial('CENTRAL_PAGE_ENROLLMENT_UNCONFIRMED',503,'unconfirmed',true);
  }
  return Response.json({page:officialPage,subscribed:true},{headers:{'Cache-Control':'no-store'}});
}
