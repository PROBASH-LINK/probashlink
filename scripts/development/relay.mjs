import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {appOrigin,hostedOrigin,localOrigin,publicKey,relayOrigin} from './config.mjs';

const workspaceArgs=['p_agency','p_section','p_query','p_status','p_offset','p_limit'];
// Only reviewed read-entry points. A public PostgREST GET/HEAD executes in a read-only database transaction.
const rpcArgs={
  app_employee_onboarding_status:[],app_my_isolated_company_access:[],app_marketplace_my_agencies:[],
  app_master_access:['p_organization_id'],app_can_access_record:['p_table','p_record_id','p_permission','p_organization_id'],
  app_legacy_document_access:['p_bucket','p_name'],s11_access_context:[],s12_master_overview:[],
  s12_master_agencies:['p_query','p_offset','p_limit'],s12_master_users:['p_query','p_offset','p_limit'],
  s12_master_user:['p_user_id'],s12_master_activity:['p_offset','p_limit'],
  s13_central_agencies:[],s13_central_section:workspaceArgs,s14_agency_context:[],s14_agency_workspace:workspaceArgs,
  s14_agency_staff_member:['p_agency','p_staff_id'],s14_my_invitations:[],s15_staff_context:[],
  s15_staff_workspace:['p_role',...workspaceArgs],s15_staff_document:['p_role','p_agency','p_id'],
  s15_staff_receipt_options:['p_role','p_agency','p_query','p_offset','p_limit'],
  s15_staff_workflow_options:['p_role','p_agency','p_section','p_id'],
  s16_marketing_context:[],s16_marketing_workspace:workspaceArgs,s16_marketing_channel:workspaceArgs,
  s16_marketing_detail:['p_agency','p_section','p_id'],
};
const corsHeaders=['apikey','authorization','content-type','accept','accept-profile','content-profile','range','range-unit','prefer','x-client-info','x-supabase-api-version'];
const authRead=new Set(['/auth/v1/user','/auth/v1/.well-known/jwks.json','/auth/v1/health']);
const postgresScalar=v=>typeof v==='string'||typeof v==='boolean'||(typeof v==='number'&&Number.isSafeInteger(v));
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
class Refusal extends Error {constructor(status=403,code='LOCAL_READ_ONLY'){super(code);this.status=status;}}
function refuse(status,code){throw new Refusal(status,code);}
function safeBearer(value,{key,upstream}){
  if(!value)return undefined;
  if(value==='Bearer '+key)return value;
  const match=/^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(value);
  if(match&&value.length<=12288){
    try{
      const claims=JSON.parse(Buffer.from(match[2],'base64url').toString('utf8'));
      if(claims.role==='authenticated'&&typeof claims.sub==='string'&&
        (claims.iss===upstream+'/auth/v1'||(upstream===localOrigin&&claims.iss==='http://localhost:54321/auth/v1')))return value;
    }catch{/* Upstream verifies signatures; only normal user-token shapes may reach it. */}
  }
  refuse(403,'LOCAL_USER_TOKEN_REQUIRED');
}
async function jsonBody(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']??''))refuse(415,'LOCAL_JSON_REQUIRED');
  const parts=[];let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>16384)refuse(413,'LOCAL_REQUEST_TOO_LARGE');parts.push(chunk);}
  let value;try{value=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{refuse(400,'LOCAL_INVALID_JSON');}
  if(!plain(value))refuse(400,'LOCAL_JSON_OBJECT_REQUIRED');
  return value;
}
function only(params,allowed){for(const k of params.keys())if(!allowed.includes(k)||params.getAll(k).length!==1)refuse();}
function authBody(kind,body){
  const allowed=kind==='password'?['email','password','gotrue_meta_security']:['refresh_token'];
  if(Object.keys(body).some(k=>!allowed.includes(k)))refuse();
  const keys=kind==='password'?['email','password']:['refresh_token'];
  if(keys.some(k=>typeof body[k]!=='string'||!body[k]||body[k].length>8192))refuse(400,'LOCAL_INVALID_AUTH_REQUEST');
  if(body.gotrue_meta_security!==undefined&&(!plain(body.gotrue_meta_security)||Object.keys(body.gotrue_meta_security).length!==0))refuse();
  return JSON.stringify(Object.fromEntries(keys.map(k=>[k,body[k]])));
}
async function classify(req,url){
  const method=req.method,p=url.pathname,params=url.searchParams;
  if(p==='/auth/v1/token'&&method==='POST'){
    only(params,['grant_type']);const grant=params.get('grant_type');if(!['password','refresh_token'].includes(grant))refuse();
    return {method,body:authBody(grant,await jsonBody(req))};
  }
  if(p==='/auth/v1/logout'&&method==='POST'){
    only(params,['scope']);if(params.get('scope')!=='local')refuse();
    return {method};
  }
  if(authRead.has(p)&&method==='GET'){only(params,[]);return {method};}
  const rpc=/^\/rest\/v1\/rpc\/([a-z][a-z0-9_]{0,100})$/.exec(p);
  if(rpc){
    const name=rpc[1];if(!Object.hasOwn(rpcArgs,name)||!['GET','HEAD','POST'].includes(method))refuse();
    only(params,rpcArgs[name]);
    if(method==='POST'){
      if(params.size)refuse();const args=await jsonBody(req);
      for(const [key,value] of Object.entries(args)){
        // None of the registered RPC signatures accepts arrays/JSON or nullable parameters.
        // Do not silently reinterpret an object, array, or SQL NULL as a different scalar.
        if(!rpcArgs[name].includes(key)||!postgresScalar(value))refuse(400,'LOCAL_INVALID_RPC_ARGUMENT');
        params.set(key,String(value));
      }
    }
    return {method:method==='HEAD'?'HEAD':'GET'};
  }
  if(/^\/rest\/v1\/[A-Za-z][A-Za-z0-9_]{0,62}$/.test(p)&&['GET','HEAD'].includes(method)){
    if([...params.keys()].some(k=>['apikey','access_token','_method'].includes(k.toLowerCase())))refuse();
    return {method};
  }
  refuse();
}
function errorResponse(res,status,code){
  if(res.headersSent){res.destroy();return;}
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});
  res.end(JSON.stringify({code,error:code,message:code}));
}
export function createRelay(config,transport=fetch){
  if(![localOrigin,hostedOrigin].includes(config.upstream)||!publicKey(config.key,config.upstream))throw Error('Invalid read-only relay configuration');
  return createServer({maxHeaderSize:24576,requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
    try{
      // Request targets never select upstream hosts. Also reject encoded path components and method tunneling.
      const raw=req.url??'',path=raw.split('?')[0];
      if(req.headers.host!==new URL(relayOrigin).host||!path.startsWith('/')||path.includes('//')||/[\\%#]/.test(path)||
        path.split('/').some(part=>part==='.'||part==='..')||raw.length>24576||req.headers['x-http-method-override']||
        req.headers['x-method-override']||req.headers['x-http-method']||req.headers['content-encoding'])refuse();
      const origin=req.headers.origin;
      if(origin!==undefined&&origin!==appOrigin)refuse();
      if(origin===appOrigin){res.setHeader('access-control-allow-origin',appOrigin);res.setHeader('vary','Origin');
        res.setHeader('access-control-expose-headers','Content-Range, Range-Unit');}
      if(req.method==='OPTIONS'){
        if(origin!==appOrigin||!['GET','HEAD','POST'].includes(req.headers['access-control-request-method'])||
          (req.headers['access-control-request-headers']??'').split(',').filter(Boolean).some(h=>!corsHeaders.includes(h.trim().toLowerCase())))refuse();
        res.writeHead(204,{'access-control-allow-methods':'GET, HEAD, POST','access-control-allow-headers':corsHeaders.join(', '),'cache-control':'no-store'});res.end();return;
      }
      if(req.headers.apikey!==config.key)refuse(403,'LOCAL_PUBLIC_KEY_REQUIRED');
      const url=new URL(raw,config.upstream);if(url.origin!==config.upstream)refuse();
      const selected=await classify(req,url);
      const headers=new Headers({apikey:config.key});
      const bearer=safeBearer(req.headers.authorization,config);if(bearer)headers.set('authorization',bearer);
      if(url.pathname==='/auth/v1/logout'&&(!bearer||bearer==='Bearer '+config.key))refuse();
      if(selected.body!==undefined)headers.set('content-type','application/json');
      const profile=req.headers['accept-profile'];if(profile&&profile!=='public')refuse();
      if(req.headers['content-profile']&&req.headers['content-profile']!=='public')refuse();
      for(const k of ['accept','range','range-unit','x-supabase-api-version'])if(typeof req.headers[k]==='string')headers.set(k,req.headers[k]);
      if(req.headers.prefer){const parts=req.headers.prefer.split(',').map(s=>s.trim());if(parts.some(s=>!/^count=(exact|planned|estimated)$/.test(s)))refuse();headers.set('prefer',parts.join(','));}
      const upstream=await transport(url,{...selected,headers,redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(15000)});
      if(upstream.status>=300&&upstream.status<400&&upstream.status!==304){await upstream.body?.cancel();refuse(502,'LOCAL_UPSTREAM_REDIRECT_DENIED');}
      res.statusCode=upstream.status;res.setHeader('cache-control','private, no-store');res.setHeader('x-content-type-options','nosniff');
      for(const k of ['content-type','content-range','range-unit'])if(upstream.headers.has(k))res.setHeader(k,upstream.headers.get(k));
      if(!upstream.body||req.method==='HEAD'){res.end();return;}await pipeline(Readable.fromWeb(upstream.body),res);
    }catch(error){errorResponse(res,error instanceof Refusal?error.status:502,error instanceof Refusal?error.message:'LOCAL_UPSTREAM_UNAVAILABLE');}
  });
}
