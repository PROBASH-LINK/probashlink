import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const ts=createRequire(import.meta.url)('typescript');
const compile=path=>ts.transpileModule(readFileSync(new URL('../../src/'+path,import.meta.url),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const compiled=compile('components/market/central-catalog.server.ts'),mode=compile('lib/lead-routing/communication-mode.ts');
function communication(env){
  const exports={}; runInNewContext(mode,{exports,process:{env}});return exports;
}
const relay='http://127.0.0.1:54328';
const hosted='https://approved-central.example.invalid';
const local={PROBASHLINK_COMMUNICATION_MODE:'central',NODE_ENV:'development',APP_ENV:'localqa',APP_ORIGIN:'http://localhost:3000',PROBASHLINK_LOCAL_READ_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:relay};
const published={agencies:[{id:'sample',name:'Public fixture agency',type:'recruiting',registration:''}],offerings:[]};
function setup(env=local,reply=()=>Response.json(published)){
  const calls=[];
  const exports={};
  const adapters={
    'server-only':{},react:{cache:fn=>fn},'@/lib/security/owner-pilot':{ownerPilotOrigin:hosted},
    '@/lib/lead-routing/communication-mode':communication(env),
    '@/lib/security/public-auth-config':{publicAuthConfiguration:({url})=>({url,key:'public-fixture'})},
    './catalog':{agencies:[],countries:[],works:[]},
    './public-catalog.server':{readPublicAgency:()=>null,readPublicCatalog:()=>assert.fail('No fixture publications may substitute for a Central read')},
  };
  runInNewContext(compiled,{exports,process:{env},AbortSignal,require(id){assert.ok(Object.hasOwn(adapters,id));return adapters[id];},
    fetch:async(url,init)=>{calls.push({url,init});return reply();}});
  return {load:exports.loadMarketplaceDirectory,calls};
}
test('the reviewed local launcher obtains the published directory through its exact relay',async()=>{
  const {load,calls}=setup();const directory=await load();
  assert.equal(directory.mode,'published');assert.equal(directory.central,true);assert.equal(directory.unavailable,undefined);
  assert.equal(directory.agencies[0].name,'Public fixture agency');assert.equal(calls.length,1);
  assert.equal(calls[0].url,relay+'/rest/v1/rpc/app_marketplace_catalog');assert.equal(calls[0].init.body,'{}');
  assert.equal(calls[0].init.cache,'no-store');assert.equal(calls[0].init.credentials,'omit');assert.equal(calls[0].init.redirect,'error');
});
test('outside the local launcher the pinned hosted central project remains mandatory',async()=>{
  for(const overrides of [{NODE_ENV:'production'},{APP_ENV:'isolated'},{APP_ORIGIN:'https://example.invalid'},
    {PROBASHLINK_LOCAL_READ_ONLY:'false'},{VERCEL:'1'},{VERCEL_ENV:'preview'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54328'},{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54327'},
    {NEXT_PUBLIC_SUPABASE_URL:'https://other.example.invalid'}]){
    const {load,calls}=setup({...local,...overrides});
    await assert.rejects(load,/MARKETPLACE_CENTRAL_PROJECT_REQUIRED/);assert.equal(calls.length,0);
  }
  const production=setup({PROBASHLINK_COMMUNICATION_MODE:'central',NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:hosted});
  assert.equal((await production.load()).agencies.length,1);assert.equal(production.calls[0].url,hosted+'/rest/v1/rpc/app_marketplace_catalog');
});
test('an isolated worktree preview is accepted only for the exact loopback pair it declares',async()=>{
  const preview={...local,APP_ORIGIN:'http://localhost:3100',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54329',
    PROBASHLINK_LOCAL_APP_PORT:'3100',PROBASHLINK_LOCAL_RELAY_PORT:'54329'};
  const {load,calls}=setup(preview);assert.equal((await load()).mode,'published');
  assert.equal(calls[0].url,'http://127.0.0.1:54329/rest/v1/rpc/app_marketplace_catalog');
  for(const overrides of [{PROBASHLINK_LOCAL_RELAY_PORT:undefined},{PROBASHLINK_LOCAL_APP_PORT:'3000'},{APP_ORIGIN:'http://localhost:3000'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54328'},{NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54329'},{APP_ORIGIN:'http://127.0.0.1:3100'}]){
    const {load,calls}=setup({...preview,...overrides});
    await assert.rejects(load,/MARKETPLACE_CENTRAL_PROJECT_REQUIRED/);assert.equal(calls.length,0);
  }
});
test('an absent or malformed relay catalog is explicitly unavailable; a verified empty catalog stays published',async()=>{
  for(const reply of [()=>new Response(null,{status:503}),()=>Response.json({agencies:[{}],offerings:[]}),()=>{throw Error('Connection unavailable');}]){
    const {load}=setup(local,reply);const unavailable=await load();
    assert.equal(unavailable.unavailable,true);assert.equal(unavailable.agencies.length,0);assert.equal(unavailable.offerings.length,0);
  }
  const {load}=setup(local,()=>Response.json({agencies:[],offerings:[]}));
  const empty=await load();assert.equal(empty.unavailable,undefined);assert.equal(empty.agencies.length,0);
  const production=setup({PROBASHLINK_COMMUNICATION_MODE:'central',NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:hosted},()=>new Response(null,{status:503}));
  await assert.rejects(production.load,/MARKETPLACE_CATALOG_UNAVAILABLE/);
});

test('legacy marketplace-only membership still requires verified Auth and the native scoped read',async()=>{
  const code=compile('lib/companies/marketplace-membership.ts');
  const approved={id:'sample-agency',name:'Public fixture agency',role:'staff'};
  async function membership(env,{signedIn=true,preview=false,records=[approved],error=null}={}){
    const calls=[],exports={};
    class AccessError extends Error{constructor(status,reason){super(reason);this.status=status;}}
    const deps={'server-only':{},'@/lib/lead-routing/communication-mode':communication(env),
      '@/utils/supabase/server':{},'@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},
      '@/lib/security/owner-pilot':{ownerPilotOrigin:hosted},'@/lib/security/auth-config':{authConfiguration:async()=>({url:env.NEXT_PUBLIC_SUPABASE_URL,preview})}};
    runInNewContext(code,{exports,require(id){assert.ok(Object.hasOwn(deps,id));return deps[id];}});
    const client={auth:{getUser:async()=>{calls.push('getUser');return {data:{user:signedIn?{id:'fixture'}:null}};}},
      rpc:async(key)=>{calls.push(key);return {data:records,error};}};
    return {calls,pending:exports.myMarketplaceAgencies(client)};
  }
  const valid=await membership(local);assert.deepEqual(JSON.parse(JSON.stringify(await valid.pending)),[approved]);assert.deepEqual(valid.calls,['getUser','app_marketplace_my_agencies']);
  const guest=await membership(local,{signedIn:false});await assert.rejects(guest.pending,/SIGN_IN_REQUIRED/);assert.deepEqual(guest.calls,['getUser']);
  for(const [env,opts] of [[local,{preview:true}],[{...local,NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54327'},{}],
    [{...local,NODE_ENV:'production'},{}],[{...local,PROBASHLINK_COMMUNICATION_MODE:'legacy'},{}]]){
    const blocked=await membership(env,opts);await assert.rejects(blocked.pending,/CENTRAL_PROJECT_REQUIRED/);assert.equal(blocked.calls.length,0);
  }
  const missing=await membership(local,{error:{code:'PGRST202'}});await assert.rejects(missing.pending,/MEMBERSHIP_UNAVAILABLE/);
  const invalid=await membership(local,{records:[{...approved,role:'master'}]});await assert.rejects(invalid.pending,/INVALID_MEMBERSHIP/);
});
