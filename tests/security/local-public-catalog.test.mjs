import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const ts=createRequire(import.meta.url)('typescript');
const source=readFileSync(new URL('../../src/components/market/central-catalog.server.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const relay='http://127.0.0.1:54328';
const hosted='https://approved-central.example.invalid';
const local={NODE_ENV:'development',APP_ENV:'localqa',APP_ORIGIN:'http://localhost:3000',PROBASHLINK_LOCAL_READ_ONLY:'true',NEXT_PUBLIC_SUPABASE_URL:relay};
const published={agencies:[{id:'sample',name:'Public fixture agency',type:'recruiting',registration:''}],offerings:[]};
function setup(env=local,reply=()=>Response.json(published)){
  const calls=[];
  const exports={};
  const adapters={
    'server-only':{},react:{cache:fn=>fn},'@/lib/security/owner-pilot':{ownerPilotOrigin:hosted},
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true,localCommunicationDemo:()=>false},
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
  const production=setup({NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:hosted});
  assert.equal((await production.load()).agencies.length,1);assert.equal(production.calls[0].url,hosted+'/rest/v1/rpc/app_marketplace_catalog');
});
test('an absent or malformed relay catalog is explicitly unavailable; a verified empty catalog stays published',async()=>{
  for(const reply of [()=>new Response(null,{status:503}),()=>Response.json({agencies:[{}],offerings:[]}),()=>{throw Error('Connection unavailable');}]){
    const {load}=setup(local,reply);const unavailable=await load();
    assert.equal(unavailable.unavailable,true);assert.equal(unavailable.agencies.length,0);assert.equal(unavailable.offerings.length,0);
  }
  const {load}=setup(local,()=>Response.json({agencies:[],offerings:[]}));
  const empty=await load();assert.equal(empty.unavailable,undefined);assert.equal(empty.agencies.length,0);
  const production=setup({NODE_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:hosted},()=>new Response(null,{status:503}));
  await assert.rejects(production.load,/MARKETPLACE_CATALOG_UNAVAILABLE/);
});
