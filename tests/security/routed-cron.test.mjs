import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import * as projectionWorker from '../../src/lib/lead-routing/projection-worker.mjs';
import {validCron} from '../../src/lib/security/secrets.ts';
import {previewRuntime} from '../../src/lib/security/preview-write-policy.ts';

const {projectRefs}=projectionWorker;
const url='http://127.0.0.1/api/cron/lead-routing';
const env={NODE_ENV:'production',VERCEL_ENV:'production',LEAD_ROUTING_WORKER_ENABLED:'true',CRON_SECRET:randomUUID()};
for(const agency of Object.keys(projectRefs))env['LEAD_ROUTING_'+agency.toUpperCase()+'_WORKER_KEY']=randomUUID();
const source=readFileSync(new URL('../../src/app/api/cron/lead-routing/route.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function route(testEnv,transport=()=>assert.fail('Unexpected transport')){
 const exports={};
 const modules={'@/lib/lead-routing/projection-worker.mjs':projectionWorker,'@/lib/security/secrets':{validCron},
   '@/lib/security/preview-write-policy':{previewRuntime},'@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}}};
 runInNewContext(compiled,{exports,require:key=>{assert.ok(Object.hasOwn(modules,key));return modules[key];},
   process:{env:testEnv},Response,fetch:transport});
 return exports;
}
const request=(bearer='Bearer '+env.CRON_SECRET,method='GET')=>new Request(url,{method,headers:{Authorization:bearer}});

test('cron rejects unauthenticated, weak or missing secrets, HEAD and all disabled/preview environments',async()=>{
 for(const credentials of ['', 'Bearer wrong', 'bearer '+env.CRON_SECRET]){
   assert.equal((await route(env).GET(request(credentials))).status,401);
 }
 for(const secret of ['',undefined,'short'])assert.equal((await route({...env,CRON_SECRET:secret}).GET(request('Bearer '+secret))).status,401);
 assert.equal((await route(env).GET(request(undefined,'HEAD'))).status,405);
 for(const change of [{NODE_ENV:'development'},{VERCEL_ENV:undefined},{VERCEL_ENV:'preview'},{APP_ENV:'isolated'},
  {PROBASHLINK_DATABASE_MODE:'central'},{PROBASHLINK_COMMUNICATION_MODE:'central'},
  {UPGRADE_PREVIEW:'true'},{ROUTING_FIXTURE_DATABASE:'/tmp/synthetic'},{LEAD_ROUTING_WORKER_ENABLED:undefined}]){
   const r=await route({...env,...change}).GET(request());assert.deepEqual(await r.json(),{state:'disabled'});
 }
});

test('explicitly enabled routing worker processes one committed message at its pinned destination',async()=>{
 const calls=[];
 const event={account_id:'1316430438228100',conversation_id:'4',agency_id:'thawabet',staff_id:'T2',owner_version:'1',
  event_id:'test-message',occurred_at:'2026-11-18T00:00:00Z',lease_token:randomUUID(),content:{text:'fictional',type:'text'}};
 const transport=async(address,init)=>{
   const parsed=new URL(address);calls.push(parsed);
   assert.equal(init.redirect,'error');assert.ok(init.signal instanceof AbortSignal);
   switch(parsed.pathname.split('/').at(-1)){
    case 'routing_worker_claim':return Response.json([event]);
    case 'routing_worker_receive':
      assert.equal(parsed.host,projectRefs.thawabet+'.supabase.co');
      return Response.json({event:event.event_id,ref:projectRefs.thawabet,agency:'thawabet'});
    case 'routing_worker_finish':assert.equal(parsed.host,projectRefs.alislah+'.supabase.co');return Response.json(true);
    default:assert.fail('Forbidden target');
   }
 };
 const cron=route(env,transport);
 assert.equal(cron.maxDuration,60);assert.equal(cron.runtime,'nodejs');
 const result=await cron.GET(request());assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{applied:1,failedAttempts:0,expired:0});
 assert.equal(calls.length,3);
});

test('the retained projection handler and legacy marketplace worker have no Vercel schedule',()=>{
 // The legacy Meta cutover removed both ticks. Current dispatch and recovery use database-owned schedules.
 const schedule=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));
 assert.ok(Array.isArray(schedule.crons));
 assert.equal(schedule.crons.some(c=>c.path===new URL(url).pathname || c.path==='/api/cron/marketplace-communication'),false);
});

test('unavailable central transport produces a redacted failure; incomplete configuration makes zero RPCs',async()=>{
 const failed=await route(env,async()=>{throw Error('synthetic sensitive material');}).GET(request());
 assert.equal(failed.status,503);assert.deepEqual(await failed.json(),{error:'ROUTING_WORKER_UNAVAILABLE'});
 const missing=await route({...env,LEAD_ROUTING_SRP_WORKER_KEY:undefined}).GET(request());
 assert.equal(missing.status,503);
});
