import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import {handleWhatsApp} from '../../supabase/functions/company-messenger/company-whatsapp/handler.ts';

const sourceRoot = fileURLToPath(new URL('../../src/', import.meta.url));
const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const origin = 'https://probashlink.com';
const companyPrefixes = {thawabet:'company', srp:'srp', mahmuda:'mahmuda', ayman:'ayman'};
const subject = '00000000-0000-4000-8000-000000000017';
const conversationId = '00000000-0000-4000-8000-000000000011';
const requestId = '00000000-0000-4000-8000-000000000012';
const message = {conversationId, requestId, body:'Fixture reply'};
const publicKey = 'sb_publishable_native_fixture_00000001';
const token = 'synthetic-session-bearer';

class AccessError extends Error {
 constructor(status, code) {super(code); this.status = status; this.code = code;}
}

function fixture(company, options = {}) {
 const env = {APP_ORIGIN:origin, COMPANY_WORKSPACES_ENABLED:'true', NEXT_PUBLIC_SUPABASE_URL:central, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publicKey,
  PROBASHLINK_DATABASE_MODE:'central', PROBASHLINK_CENTRAL_WRITES_ENABLED:'true', COMPANY_MESSAGING_WRITES_ENABLED:'true',
  [company.toUpperCase() + '_NATIVE_WHATSAPP_REPLIES_ENABLED']:'true', ...options.env};
 const config = {url:central, key:publicKey, preview:false, ...options.config};
 const imports = new Map([
  ['lib/security/access', {AccessError, authenticationFailureStatus:error => error ? 503 : 401,
   accessFailure:error=>Response.json({error:error.code},{status:error.status})}],
  ['lib/security/auth-config', {authConfiguration:async () => config, configuredIdentityAllowed:async () => true}],
  ['lib/security/onboarding', {employeeOnboardingStatus:async () => 'active', OnboardingReadError:class extends Error {}}],
  ['utils/supabase/server', {createServerSupabase:async () => actor.supabase}],
  ['lib/companies/business-data', {companyBusinessData:async () => {throw new AccessError(503,'DESTINATION_NOT_CONFIGURED');}}],
 ]);
 function load(id) {
  if (imports.has(id)) return imports.get(id);
  const source = readFileSync(path.join(sourceRoot, id + '.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports = {};
  const require = name => {
   if (name === 'server-only') return {};
   if (name.startsWith('@/')) return load(name.slice(2));
   assert.ok(name.startsWith('.'), 'Unexpected module '+name);
   return load(path.posix.normalize(path.posix.join(path.posix.dirname(id),name)));
  };
  vm.runInNewContext(compiled,{exports,require,Request,Response,URL,Headers,AbortSignal,Uint8Array,TextDecoder,TextEncoder,
   process:{env},fetch:(...args) => transport(...args)});
  imports.set(id,exports);
  return exports;
 }
 const {nativeWhatsAppReply} = load('lib/companies/native-whatsapp-reply');
 const authCalls = [], rpcCalls = [], requests = [];
 const user = {id:subject};
 const actor = {company,companyRole:'staff',user,profile:{id:'23',identityScope:'company',role:'Staff'},
  supabase:{
   auth:{
    getSession:async () => ({data:{session:{user:options.sessionUser ?? user,access_token:token}},error:null}),
    getUser:async passed => {authCalls.push(passed);return {data:{user:options.verifiedUser ?? user},error:null};},
   },
   rpc:async (name,args) => {
    rpcCalls.push([name,{...args}]);
    if(name==='app_my_'+company+'_access') return {data:options.membership ?? {company,role:'staff',id:'23',name:'Fixture',username:'fixture'},error:null};
    if(name==='app_master_company_access') return {data:null,error:{code:'42501'}};
    return {data:options.grant === undefined ? true : options.grant,error:options.rpcError ?? null};
   },
  }, ...options.actor};
 const transport = async (url, init) => {
  requests.push({url:String(url),init,body:JSON.parse(init.body)});
  return options.respond ? options.respond() : Response.json({company,state:'accepted'});
 };
 async function request(method = 'POST', query = '?channel=whatsapp', body = message, extraHeaders = {}, throughRoute = false) {
  const headers = {Origin:origin,'Content-Type':'application/json',...extraHeaders};
  const req = new Request(origin+'/api/companies/'+company+'/send'+query,
   {method,headers,...(method==='GET' ? {} : {body:JSON.stringify(body)})});
  try {return throughRoute ? await load('app/api/companies/thawabet/send/route')[method](req) : await nativeWhatsAppReply(req,actor,transport);}
  catch(error) {if (!(error instanceof AccessError)) throw error; return Response.json({error:error.code},{status:error.status});}
 }
 return {request,authCalls,rpcCalls,requests};
}

test('four agency-native WhatsApp senders dispatch once with a verified session, exact conversation and no caller-supplied recipient', async () => {
 for (const [company,prefix] of Object.entries(companyPrefixes)) {
  const client = fixture(company);
  const capability = await client.request('GET','?conversation='+conversationId);
  assert.equal(capability.status,200);
  assert.deepEqual(await capability.json(),{company,conversationId,canReply:true});
  assert.equal(client.requests.length,0);
  const sent = await client.request('POST','?channel=whatsapp',message,
   {Authorization:'Bearer unrelated-browser-value',apikey:'unrelated', 'x-organization-id':'foreign'});
  assert.equal(sent.status,200);
  assert.deepEqual(await sent.json(),{company,state:'accepted'});
  assert.ok(client.rpcCalls.every(([name,args])=>name==='app_my_native_whatsapp_reply_v2' && args.p_company===company && args.p_conversation===conversationId));
  assert.ok(client.rpcCalls.length>=2);
  assert.equal(client.requests.length,1);
  const [{url,init,body}] = client.requests;
  assert.equal(url,central+'/functions/v1/'+prefix+'-whatsapp/send');
  assert.equal(init.redirect,'error');
  assert.equal(new Headers(init.headers).get('Authorization'),'Bearer '+token);
  assert.equal(new Headers(init.headers).get('apikey'),publicKey);
  assert.equal(new Headers(init.headers).has('x-organization-id'),false);
  assert.deepEqual(body,message);
 }
});

test('the web route checks current company membership and same origin before dispatch, including in legacy destination mode', async () => {
 for (const company of Object.keys(companyPrefixes)) {
  const valid=fixture(company);
  assert.equal((await valid.request('POST','?channel=whatsapp',message,{},true)).status,200);
  assert.deepEqual(valid.rpcCalls.map(([name])=>name),['app_my_'+company+'_access','app_my_native_whatsapp_reply_v2']);
  assert.equal(valid.requests.length,1);

  const restricted=fixture(company,{membership:{company:'alislah',role:'admin',id:'23',name:'Fixture',username:'fixture'}});
  assert.equal((await restricted.request('POST','',message,{},true)).status,503);
  assert.equal(restricted.requests.length,0);
  const foreign=fixture(company);
  assert.equal((await foreign.request('POST','',message,{Origin:'https://unrelated.invalid'},true)).status,403);
  assert.equal(foreign.rpcCalls.length,0);
  assert.equal(foreign.requests.length,0);

  for (const override of [{VERCEL_ENV:'preview'}, {APP_ENV:'localqa'},
   {[company.toUpperCase()+'_INBOX_DATA_MODE']:'verified-snapshot-read-only'}]) {
   const staged=fixture(company,{env:{PROBASHLINK_DATABASE_MODE:undefined,...override}});
   assert.equal((await staged.request('POST','',message,{},true)).status,403);
   assert.equal(staged.requests.length,0);
  }

  const destination=fixture(company,{env:{PROBASHLINK_DATABASE_MODE:undefined}});
  const unresolved=await destination.request('POST','',message,{},true);
  assert.equal((await unresolved.json()).error,'DESTINATION_NOT_CONFIGURED');
  assert.equal(destination.requests.length,0);
 }
});

test('denials, missing preflight, conflicting identity and unconfigured modes cannot dispatch to any sender', async () => {
 for (const company of Object.keys(companyPrefixes)) {
  const disabled = {[company.toUpperCase()+'_NATIVE_WHATSAPP_REPLIES_ENABLED']:'false'};
  for (const options of [
   {grant:false}, {grant:null}, {grant:'true'}, {rpcError:{code:'PGRST202'}},
   {sessionUser:{id:requestId}}, {verifiedUser:{id:conversationId}},
   {actor:{companyRole:'owner',profile:{id:'23',identityScope:'management',role:'Admin'}}},
   {config:{preview:true}}, {config:{url:'https://other-project.invalid'}},
   {env:disabled}, {env:{COMPANY_MESSAGING_WRITES_ENABLED:'false'}},
   {env:{PROBASHLINK_DATABASE_MODE:'destination'}}, {env:{VERCEL_ENV:'preview'}},
   {env:{[company.toUpperCase()+'_INBOX_DATA_MODE']:'verified-snapshot-read-only'}},
   {env:{[company.toUpperCase()+'_WORKSPACE_DATA_MODE']:'destination'}},
   {env:{PROBASHLINK_DATABASE_MODE:undefined}}, {env:{PROBASHLINK_CENTRAL_WRITES_ENABLED:'false'}},
   {env:{PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'}},
  ]) {
   const client = fixture(company,options);
   const response = await client.request();
   assert.ok(response.status >= 400,company+' refused unverified dispatch');
   assert.equal(client.requests.length,0);
  }
 }
});

test('forged destinations, unexpected channels and invalid registry IDs never reach the sender', async () => {
 const client = fixture('mahmuda');
 for (const [query,body,header] of [
  ['?channel=messenger',message], ['?channel=website',message],
  ['?channel=whatsapp&channel=whatsapp',message],
  ['', {...message,to:'unauthorized-recipient'}], ['',{...message,company:'thawabet'}],
  ['', {...message,subject}], ['', {...message,conversationId:'73'}],
  ['', {...message,requestId:'bad'}], ['', {...message,body:'  '}],
  ['', {...message,body:'x'.repeat(4097)}],
 ]) {
  assert.ok((await client.request('POST',query,body,header)).status >= 400);
 }
 assert.equal(client.requests.length,0);
});

test('the staged Central read rollout requires the explicit agency switch and refuses source overrides', async () => {
 const env = {PROBASHLINK_DATABASE_MODE:undefined, PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'};
 for (const company of Object.keys(companyPrefixes)) {
  const staged = fixture(company,{env});
  assert.equal((await staged.request()).status,200);
  assert.equal(staged.requests.length,1);
  for (const override of [
   {[company.toUpperCase()+'_NATIVE_WHATSAPP_REPLIES_ENABLED']:undefined},
   {[company.toUpperCase()+'_WORKSPACE_DATA_MODE']:'destination'},
   {[company.toUpperCase()+'_DATA_WRITES_ENABLED']:'true'},
  ]) {
   const closed = fixture(company,{env:{...env,...override}});
   const response = await closed.request('GET','?conversation='+conversationId);
   assert.equal((await response.json()).canReply,false);
   assert.equal(closed.requests.length,0);
   assert.equal(closed.rpcCalls.length,0);
  }
 }
});

test('company confirmed downstream rejection, closed window and unavailable channel are distinguished from delivery', async () => {
 for (const [status,body] of [
  [502,{company:'ayman',state:'failed'}], [409,{error:'CHANNEL_NOT_READY'}],
  [403,{error:'ACCESS_DENIED'}], [409,{error:'RESPONSE_WINDOW_CLOSED'}],
 ]) {
  const client = fixture('ayman',{respond:() => Response.json(body,{status})});
  const response = await client.request();
  assert.equal(response.status,status);
  assert.deepEqual(await response.json(),{company:'ayman',...body});
  assert.equal(client.requests.length,1);
 }
});

test('uncertain outcomes leave a single attempt for review without retrying the provider', async () => {
 for (const respond of [
  () => {throw Error('connection closed');}, () => new Response('invalid',{status:200}),
  () => Response.json({company:'ayman',state:'delivered'}),
  () => Response.json({company:'srp',state:'pending'},{status:200}),
  () => Response.json({company:'srp',state:'uncertain'},{status:202}),
 ]) {
  const client=fixture('srp',{respond});
  const response=await client.request();
  assert.equal(response.status,202);
  assert.deepEqual(await response.json(),{company:'srp',state:'uncertain'});
  assert.equal(client.requests.length,1);
 }
});

test('existing THAWABET Edge resolves the recipient from its claim and stores the provider message ID once', async () => {
 const config = {centralUrl:central,databaseUrl:central,centralPublicKey:publicKey,serviceKey:'fixture_service'};
 const providerIds = [], graphBodies = [];
 const rpc = (value,status=200) => Response.json(value,{status});
 const transport = async (url,options) => {
  const parsed = new URL(url);
  if (parsed.origin === 'https://graph.facebook.com') {
   assert.equal(parsed.pathname,'/v25.0/fixture-account/messages');
   graphBodies.push(JSON.parse(options.body));
   return rpc({messages:[{id:'wamid.fixture.native'}]});
  }
  assert.equal(parsed.origin,central);
  const name = parsed.pathname.split('/').pop();
  if (name === 'user') return rpc({id:subject,email_confirmed_at:'2026-01-01T00:00:00Z'});
  if (name === 'app_my_thawabet_access') return rpc({company:'thawabet',role:'staff'});
  if (name === 'company_workspace_overview') return rpc({company:'thawabet',role:'staff',leads:1,newLeads:1});
  if (name === 'company_whatsapp_config') return rpc({enabled:true,token:'fixture_token',secret:'fixture_hmac',account:'fixture-account'});
  if (name === 'app_my_native_whatsapp_dispatch') {
   assert.equal(options.headers.Authorization,'Bearer '+token);
   assert.equal(options.headers.apikey,publicKey);
   return rpc(true);
  }
  if (name === 'company_whatsapp_claim') {
   assert.deepEqual(JSON.parse(options.body),{p_auth_user_id:subject,p_request_id:requestId,p_conversation_id:conversationId,p_body:message.body});
   return rpc(providerIds.length ? {send:false,state:'accepted'} : {send:true,to:'15550100123',account:'fixture-account'});
  }
  assert.equal(name,'company_whatsapp_complete');
  const result=JSON.parse(options.body);
  assert.deepEqual(result,{p_request_id:requestId,p_state:'accepted',p_provider_id:'wamid.fixture.native',p_error:null});
  providerIds.push(result.p_provider_id);
  return rpc({state:'accepted'});
 };
 for (let request = 0; request < 2; request++) {
  const inbound = new Request(central+'/functions/v1/company-whatsapp/send',{method:'POST',
   headers:{Authorization:'Bearer '+token},body:JSON.stringify(message)});
  const result=await handleWhatsApp(inbound,config,transport);
  assert.equal(result.status,200);
  assert.equal((await result.json()).state,'accepted');
 }
 assert.deepEqual(graphBodies,[{messaging_product:'whatsapp',to:'15550100123',type:'text',text:{body:message.body}}]);
 assert.deepEqual(providerIds,['wamid.fixture.native']);
});

test('existing THAWABET receipt receiver verifies the raw signature, WABA and phone before forwarding the provider status', async () => {
 const config = {centralUrl:central,databaseUrl:central,centralPublicKey:publicKey,serviceKey:'fixture_service'};
 const hmacKey='fixture_hmac';
 const events=[];
 const transport=async (url,options) => {
  const parsed=new URL(url);
  assert.equal(parsed.origin,central);
  if (parsed.pathname.endsWith('/company_whatsapp_config')) return Response.json({account:'fixture-account',waba:'fixture-waba',secret:hmacKey});
  assert.equal(parsed.pathname,'/rest/v1/rpc/company_whatsapp_inbound');
  events.push(JSON.parse(options.body));
  return Response.json(true);
 };
 async function receive(waba,account,valid=true) {
  const body=JSON.stringify({object:'whatsapp_business_account',entry:[{id:waba,changes:[{field:'messages',value:{
   metadata:{phone_number_id:account},statuses:[{id:'wamid.fixture.native',status:'delivered',timestamp:'1700000010'}],
  }}]}]});
  const signature='sha256='+createHmac('sha256',valid?hmacKey:'fixture_other').update(body).digest('hex');
  return handleWhatsApp(new Request(central+'/functions/v1/company-whatsapp',{method:'POST',
   headers:{'x-hub-signature-256':signature},body}),config,transport);
 }
 assert.equal((await receive('fixture-waba','fixture-account',false)).status,401);
 assert.equal((await receive('foreign-waba','fixture-account')).status,200);
 assert.equal((await receive('fixture-waba','foreign-account')).status,200);
 assert.equal(events.length,0);
 assert.equal((await receive('fixture-waba','fixture-account')).status,200);
 assert.equal(events.length,1);
 assert.equal(events[0].p_account,'fixture-account');
 assert.equal(events[0].p_event.id,'wamid.fixture.native');
 assert.equal(events[0].p_event.status,'delivered');
});

test('AL ISLAH official-send route preserves conversation authorization, recipient selection and uncertain delivery', async () => {
 const source=readFileSync(path.join(sourceRoot,'app/api/whatsapp-official/send/route.ts'),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const http={};
 const httpSource=readFileSync(path.join(sourceRoot,'lib/security/http.ts'),'utf8');
 const httpCode=ts.transpileModule(httpSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const policy=await import('../../src/lib/security/policy.ts');
 vm.runInNewContext(httpCode,{exports:http,require:name=>name==='./access'?{AccessError}:policy,Uint8Array,TextDecoder});
 const user={id:subject};
 const actor={user,supabase:{auth:{getSession:async()=>({data:{session:{user,access_token:token}}})}}};
 const packet={conversation_id:conversationId,request_id:requestId,message_text:'Fixture AL ISLAH reply'};
 const attempts=[];
 let preview=false, authorized=true, disposition='accepted';
 const dependencies={
  '@/lib/security/http':http,
  '@/lib/security/access':{AccessError,requirePermission:async permission=>{
   assert.equal(permission,'portal.management');
   if(!authorized) throw new AccessError(403,'NOT_AUTHORIZED');
   return actor;
  },accessFailure:error=>Response.json({error:error.code},{status:error.status})},
  '@/lib/security/auth-config':{authConfiguration:async()=>({url:central,key:publicKey,preview})},
  '@/lib/live-chat/conversation-access':{requireConversationRead:async (_req,id)=>{
   if(id!==conversationId) throw new AccessError(403,'NOT_AUTHORIZED');
  }},
 };
 const moduleExports={};
 vm.runInNewContext(code,{exports:moduleExports,require:name=>dependencies[name],Response,AbortSignal,fetch:async(url,init)=>{
  assert.equal(url,central+'/functions/v1/ai-channel/chat');
  assert.equal(init.redirect,'error');
  assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+token);
  assert.equal(new Headers(init.headers).get('apikey'),publicKey);
  attempts.push(JSON.parse(init.body));
  if(disposition==='window') return Response.json({error:'RESPONSE_WINDOW_CLOSED'},{status:409});
  if(disposition==='timeout') throw Error('fixture timeout');
  return Response.json({success:true,state:'accepted'});
 }});
 const send=(body=packet)=>moduleExports.POST(new Request(origin+'/api/whatsapp-official/send',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
 }));
 const success=await send({...packet,to:'foreign-recipient',channel:'messenger',sender:'foreign-sender'});
 assert.equal(success.status,200);
 assert.equal((await success.json()).success,true);
 assert.deepEqual(attempts,[packet]);
 authorized=false;
 assert.equal((await send()).status,403);
 authorized=true;
 assert.equal((await send({...packet,conversation_id:'00000000-0000-4000-8000-000000000099'})).status,403);
 preview=true;
 assert.equal((await (await send()).json()).error,'PREVIEW_READ_ONLY');
 assert.equal(attempts.length,1);
 preview=false;
 for(const [state,error] of [['window','RESPONSE_WINDOW_CLOSED'],['timeout','SEND_NEEDS_REVIEW']]){
  disposition=state;
  const before=attempts.length;
  const response=await send();
  assert.equal(response.status,409);
  assert.equal((await response.json()).error,error);
  assert.equal(attempts.length,before+1);
  assert.deepEqual(attempts.at(-1),packet);
 }
});
