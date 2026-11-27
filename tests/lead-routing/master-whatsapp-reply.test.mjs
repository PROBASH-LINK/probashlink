// New focused tests only. PGlite + mocked Meta; never sends a live message.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import ts from 'typescript';
import vm from 'node:vm';
import {setup} from './central-marketplace-fixture.mjs';
import {createOfficialMetaSender} from '../../supabase/functions/official-meta-inbox/send.ts';
const read=async file=>(await readFile(new URL('../../'+file,import.meta.url),'utf8')).replaceAll('\r\n','\n');

test('Master reply HTTP gate uses caller session only, rejects extra recipient/text, and reports queue truthfully',async()=>{
 class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
 const routeModule={exports:{}},thread=randomUUID(),key=randomUUID();
 let preview=false,denied=false,rpcError=null,calls=[];
 const context={organizationId:randomUUID(),supabase:{rpc:async(name,args)=>{
  calls.push({name,args});return {data:{requestId:key,inquiry:'29',thread,state:'queued',providerId:null},error:rpcError};
 }}};
 const imports={
  '@/lib/lead-routing/agency-intake-policy':{metaTriageWritesEnabled:()=>true},
  '@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.code},{status:e.status})},
  '@/lib/security/auth-config':{authConfiguration:async()=>({url:'https://central.test',preview})},
  '@/lib/security/http':{privateHeaders:{'Cache-Control':'no-store'},readJson:r=>r.json()},
  '@/lib/security/master-owner':{requireMasterOwner:async()=>{if(denied)throw new AccessError(403,'MASTER_ACCESS_DENIED');return context;}},
  '@/lib/security/owner-pilot':{ownerPilotOrigin:'https://central.test'},
  '@/lib/security/policy':{isUuid:v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v)},
 };
 vm.runInNewContext(ts.transpileModule(await read('src/app/api/admin/meta-triage/reply/route.ts'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
  {module:routeModule,exports:routeModule.exports,require:name=>{assert.ok(imports[name],name);return imports[name];},Response,BigInt});
 const call=body=>routeModule.exports.POST(new Request('http://localhost:3000/api/admin/meta-triage/reply',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
 const input={id:'29',thread,requestId:key};
 preview=true;assert.equal((await call(input)).status,403);preview=false;
 denied=true;assert.equal((await call(input)).status,403);denied=false;
 assert.equal((await call({...input,message:'Arbitrary content',recipient:'15550000000'})).status,400);
 assert.equal(calls.length,0);
 const result=await call(input);assert.equal(result.status,200);assert.equal((await result.json()).state,'queued');
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),{name:'app_master_official_whatsapp_reply',args:{p_org:context.organizationId,p_inquiry:'29',p_thread:thread,p_key:key}});
 rpcError={code:'PGRST202'};assert.equal((await (await call(input)).json()).error,'MASTER_REPLY_BACKEND_NOT_DEPLOYED');
});

test('Master clarification queue reuses existing sender with live gates, audit and no duplicate dispatch',async t=>{
 const db=new PGlite(),org=randomUUID(),master=randomUUID(),session=randomUUID(),phone='1495328603655136';
 let sendCount=0;
 const value=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const queue=(target,key=randomUUID())=>db.transaction(async tx=>{
  await tx.exec('set local role authenticated');
  return (await tx.query('select public.app_master_official_whatsapp_reply($1,$2,$3,$4) result',[org,target.inquiry,target.thread,key])).rows[0].result;
 });
 try{
  const users=await setup(db);
  await db.exec('create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz)');
  for(const file of ['20261121204909_official_meta_inbox','20261121205756_official_meta_triage'])
   await db.exec(await read('supabase/migrations/'+file+'.sql'));
  // Minimal disposable media columns and exact reviewed claim routine; no storage tests here.
  await db.exec('alter table lead_routing.official_meta_reply add column kind text default \'text\', add column media_path text, add column media_mime text, add column media_size integer, add column media_name text, add column media_duration integer, add column location jsonb');
  const media=await read('supabase/migrations/20261122063000_official_meta_staff_media.sql');
  await db.exec(media.slice(media.indexOf('create or replace function public.official_meta_claim_reply()'),media.indexOf('-- 8. Staff history:')));
  await db.exec(await read('supabase/proposed/official-whatsapp-event-intake.sql'));
  // The existing hosted session predicate is reused by the new worker branch.
  // This disposable adapter lets the test revoke application session readiness.
  await db.exec(`create function app_private.employee_session_ready(uuid,uuid) returns boolean language sql stable as $$
   select coalesce(current_setting('test.session_ready',true),'true')='true' $$;`);
  await db.exec(await read('supabase/proposed/official-whatsapp-master-reply.sql'));
  await db.query('insert into public.app_organizations values($1,true)',[org]);
  await db.query('insert into auth.users values($1,now(),false,null,null)',[master]);
  await db.query('insert into auth.sessions values($1,$2,now()+interval \'1 day\')',[session,master]);
  await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
  await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$
   select $1=nullif(current_setting('test.master',true),'')::uuid and $2=nullif(current_setting('test.org',true),'')::uuid $$;
   create or replace function auth.jwt() returns jsonb language sql stable as $$select current_setting('test.jwt',true)::jsonb$$;`);
  await db.query("select set_config('test.master',$1,false),set_config('test.subject',$1,false),set_config('test.org',$2,false),set_config('test.jwt',$3,false)",
   [master,org,JSON.stringify({aal:'aal2',session_id:session})]);
  const target=async n=>{
   const peer='1555010'+String(n),id='wamid.master.fixture.'+n;
   await db.query(`insert into lead_routing.official_meta_event(id,channel,account,peer,event_key,kind,payload)
    overriding system value values($1,'whatsapp',$2,$3,$4,'message',$5)`,[n,phone,peer,id,
     JSON.stringify({id,from:peer,type:'text',text:{body:'Synthetic context question'},timestamp:String(Math.floor(Date.now()/1000))})]);
   return await value('select public.app_master_official_whatsapp_intake($1,$2,$3)',[org,n,'Synthetic signed fixture']);
  };
  const first=await target(201);
  await t.test('Staff/anonymous/service roles and closed-window input cannot obtain Master sending',async()=>{
   assert.equal(await value("select has_function_privilege('anon','public.app_master_official_whatsapp_reply(uuid,bigint,uuid,uuid)','execute')"),false);
   assert.equal(await value("select has_function_privilege('service_role','public.app_master_official_whatsapp_reply(uuid,bigint,uuid,uuid)','execute')"),false);
   await db.query("select set_config('test.subject',$1,false)",[users['agency-sixone']]);
   await assert.rejects(queue(first),/MASTER_REPLY_DENIED/);
   await db.query("select set_config('test.subject',$1,false)",[master]);
   await db.exec("update lead_routing.official_meta_event set received_at=now()-interval '25 hours' where id=201");
   await assert.rejects(queue(first),/REPLY_WINDOW_CLOSED/);
   await db.exec('update lead_routing.official_meta_event set received_at=now() where id=201');
   assert.equal(await value('select count(*)::int from lead_routing.official_meta_reply'),0);
  });
  let queued;
  await t.test('queue is authenticated, fixed-body, audited and idempotent across request IDs',async()=>{
   queued=await queue(first);assert.equal(queued.state,'queued');
   assert.deepEqual(await queue(first,queued.requestId),queued);
   await assert.rejects(queue(first),/MASTER_REPLY_ALREADY_EXISTS/);
   assert.equal(await value('select count(*)::int from lead_routing.official_meta_reply'),1);
   assert.equal(await value('select count(*)::int from lead_routing.official_meta_reply_audit'),1);
   assert.match(await value('select body from lead_routing.official_meta_reply'),/আপনি কোন দেশে যেতে চান/);
  });
  const env={SUPABASE_URL:'https://database.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',OFFICIAL_META_WORKER_TOKEN:'synthetic-worker-key-at-least-24',
   OFFICIAL_META_GRAPH_VERSION:'v27.0',OFFICIAL_META_SEND_ENABLED:'true',OFFICIAL_META_WHATSAPP_TOKEN:'fixture-token',OFFICIAL_META_ENABLED_CHANNELS:'whatsapp'};
  const rpc={official_meta_recover_replies:['select public.official_meta_recover_replies()',()=>[]],
   official_meta_claim_reply:['select public.official_meta_claim_reply()',()=>[]],
   official_meta_catalog_for_claim:['select public.official_meta_catalog_for_claim($1,$2)',b=>[b.p_key,b.p_attempt]],
   official_meta_finish_reply:['select public.official_meta_finish_reply($1,$2,$3,$4)',b=>[b.p_key,b.p_attempt,b.p_status,b.p_provider_id]]};
  const sender=createOfficialMetaSender(name=>env[name],async(url,init)=>{
   url=new URL(url);
   if(url.hostname==='graph.facebook.com'){
    sendCount++;const body=JSON.parse(init.body);
    return Response.json({contacts:[{wa_id:body.to}],messages:[{id:'wamid.synthetic.master.'+sendCount}]});
   }
   const method=url.pathname.split('/').at(-1);assert.ok(rpc[method],method);
   const [sql,args]=rpc[method];const body=JSON.parse(init.body);const result=await value(sql,args(body));
   return method==='official_meta_finish_reply'?new Response(null,{status:204}):Response.json(result);
  });
  const dispatch=()=>sender(new Request('https://edge.test/dispatch',{method:'POST',headers:{Authorization:'Bearer '+env.OFFICIAL_META_WORKER_TOKEN}}));
  await t.test('existing sender records provider acceptance once and never resends a replay',async()=>{
   assert.equal((await dispatch()).status,204);assert.equal(sendCount,1);
   const status=await queue(first,queued.requestId);assert.equal(status.state,'accepted');assert.match(status.providerId,/^wamid\./);
   assert.equal((await dispatch()).status,204);assert.equal(sendCount,1);
  });
  await t.test('logout between queue/dispatch cancels send while preserving failed audit',async()=>{
   const second=await target(202);const pending=await queue(second);
   await db.query('delete from auth.sessions where id=$1',[session]);
   assert.equal((await dispatch()).status,204);assert.equal(sendCount,1);
   assert.equal(await value('select status from lead_routing.official_meta_reply where request_id=$1',[pending.requestId]),'failed');
   assert.equal(await value("select count(*)::int from lead_routing.official_meta_reply_audit where request_id=$1 and status='failed'",[pending.requestId]),1);
   await db.query('insert into auth.sessions values($1,$2,now()+interval \'1 day\')',[session,master]);
  });
  await t.test('existing application session revocation blocks worker even while Auth session still exists',async()=>{
   const pending=await queue(await target(204));
   await db.exec("select set_config('test.session_ready','false',false)");
   assert.equal((await dispatch()).status,204);assert.equal(sendCount,1);
   assert.equal(await value('select status from lead_routing.official_meta_reply where request_id=$1',[pending.requestId]),'failed');
   await db.exec("select set_config('test.session_ready','true',false)");
  });
  await t.test('closure before dispatch fails closed; existing staff send contract stays unchanged',async()=>{
   const third=await target(203);const pending=await queue(third);
   await db.query('update lead_routing.conversation set closed_at=now() where id=$1',[third.inquiry]);
   assert.equal((await dispatch()).status,204);assert.equal(sendCount,1);
   assert.equal(await value('select status from lead_routing.official_meta_reply where request_id=$1',[pending.requestId]),'failed');
   const source=await value("select prosrc from pg_proc where oid=to_regprocedure('public.official_meta_queue_reply(text,uuid,uuid,text)')");
   assert.match(source,/app_marketplace_staff_scope/);assert.match(source,/INQUIRY_ACCESS_REQUIRED/);
   assert.equal(await value('select count(*)::int from lead_routing.outbox'),0);
  });
 }finally{await db.close();}
});
