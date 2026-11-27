// Disposable SQL/HTTP-contract tests. Event 17 is a synthetic ID, never a hosted record.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import ts from 'typescript';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';
const root=new URL('../../',import.meta.url), account='1495328603655136';
const sql=name=>readFile(new URL('supabase/'+name,root),'utf8');
const intakeModule={exports:{}};
vm.runInNewContext(ts.transpileModule(await readFile(new URL('src/lib/lead-routing/official-whatsapp-intake.ts',root),'utf8'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:intakeModule,exports:intakeModule.exports});
const intake=intakeModule.exports;
const plain=x=>JSON.parse(JSON.stringify(x));

test('HTTP contract accepts only stored event/evidence and validates correlated results',()=>{
 const valid={kind:'intake',id:'17',evidence:'Verified signed source event'};
 assert.deepEqual(plain(intake.parseOfficialIntakeRequest(valid)),valid);
 for(const bad of [{...valid,id:'0'},{...valid,id:'9223372036854775808'},{...valid,id:17},
  {...valid,account}, {...valid,staff:'12'},{...valid,inquiry:'2'},{...valid,peer:'15550100000'},
  {...valid,evidence:'no'},null])assert.equal(intake.parseOfficialIntakeRequest(bad),null);
 const result={kind:'intake',id:'17',inquiry:'1',thread:randomUUID(),state:'context_required'};
 assert.deepEqual(plain(intake.parseOfficialIntakeResult(result,valid)),result);
 for(const bad of [{...result,id:'18'},{...result,inquiry:'0'},{...result,thread:'fake'},{...result,state:'assigned'}])
  assert.equal(intake.parseOfficialIntakeResult(bad,valid),null);
});

test('stored official event intake preserves authorization, dedupe, audit, routing and legacy support',async t=>{
 const db=new PGlite(), master=randomUUID(), org=randomUUID();
 const value=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
 const asMaster=async(id,note='Verified durable official event')=>db.transaction(async tx=>{
  await tx.exec('set local role authenticated');
  return (await tx.query('select public.app_master_official_whatsapp_intake($1,$2,$3) as result',[org,id,note])).rows[0].result;
 });
 const add=async(id,peer='15550101700',overrides={})=>{
  const payload={id:'wamid.synthetic.'+id,from:peer,type:'text',text:{body:'Hi'},timestamp:String(Math.floor(Date.now()/1000)),...overrides};
  await db.query(`insert into lead_routing.official_meta_event(id,channel,account,peer,event_key,kind,payload)
   overriding system value values($1,'whatsapp',$2,$3,$4,'message',$5)`,[id,account,peer,'wamid.synthetic.'+id,JSON.stringify(payload)]);
 };
 try{
  await setup(db);
  for(const file of ['20261121204909_official_meta_inbox','20261121205756_official_meta_triage'])
   await db.exec(await sql('migrations/'+file+'.sql'));
  await db.exec(await sql('proposed/official-whatsapp-event-intake.sql'));
  await db.query('insert into public.app_organizations values($1,true)',[org]);
  await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
  // Fixture-only active Master/session predicate; production functions are never replaced.
  await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$
   select $1=nullif(current_setting('test.master',true),'')::uuid and $2=nullif(current_setting('test.org',true),'')::uuid $$;
   create or replace function app_private.session_is_active() returns boolean language sql stable as $$
   select coalesce(current_setting('test.active',true),'true')='true' $$;`);
  await db.query("select set_config('test.master',$1,false),set_config('test.org',$2,false),set_config('test.subject',$1,false)",[master,org]);
  await add(17);
  await t.test('anonymous/service-role callers and non-Master or expired sessions cannot create',async()=>{
   for(const role of ['anon','service_role'])await assert.rejects(db.transaction(async tx=>{
    await tx.exec('set local role '+role);
    await tx.query('select public.app_master_official_whatsapp_intake($1,17,$2)',[org,'Verified event']);
   }),/permission denied/);
   await db.query("select set_config('test.subject',$1,false)",[randomUUID()]);
   await assert.rejects(asMaster(17),/MASTER_TRIAGE_DENIED/);
   await db.query("select set_config('test.subject',$1,false),set_config('test.active','false',false)",[master]);
   await assert.rejects(asMaster(17),/MASTER_TRIAGE_DENIED/);
   await db.exec("select set_config('test.active','true',false)");
   assert.equal(await value('select count(*)::int from lead_routing.conversation'),0);
  });
  await t.test('disabled intake, forged sender and unsupported payloads fail without writes',async()=>{
   await db.exec('update lead_routing.marketplace_write_control set enabled=false');
   await assert.rejects(asMaster(17),/Central intake writes paused/);
   await db.exec('update lead_routing.marketplace_write_control set enabled=true');
   await add(18,'15550101800',{from:'15550109999'});
   await assert.rejects(asMaster(18),/VERIFIED_EVENT_REQUIRED/);
   await add(19,'15550101900',{type:'image'});
   await assert.rejects(asMaster(19),/VERIFIED_EVENT_REQUIRED/);
   await assert.rejects(asMaster(999),/EVENT_SCOPE_MISMATCH/);
   assert.equal(await value('select count(*)::int from lead_routing.conversation'),0);
  });
  let created;
  await t.test('Event 17 atomically creates a real pending context record, binds and audits without allocation',async()=>{
   created=await asMaster(17);
   assert.equal(created.state,'context_required');
   const row=(await db.query(`select c.kind,c.pending_reason,c.agency,c.staff,c.peer_key,t.account,t.peer,
    a.operator_id,a.thread=e.thread as audited_binding from lead_routing.official_meta_event e
    join lead_routing.official_meta_thread t on t.id=e.thread join lead_routing.conversation c on c.id=t.inquiry
    join lead_routing.official_meta_triage_audit a on a.event_id=e.id where e.id=17`)).rows[0];
   assert.equal(row.kind,'clarification'); assert.equal(row.pending_reason,'inquiry_context_required');
   assert.equal(row.agency,null);assert.equal(row.staff,null);assert.equal(row.operator_id,master);
   assert.equal(row.account,account);assert.equal(row.peer,'15550101700');assert.equal(row.audited_binding,true);
   assert.match(row.peer_key,/^official-wa:1495328603655136:/);
   assert.equal(await value('select count(*)::int from lead_routing.outbox'),0);
   assert.equal(await value('select count(*)::int from lead_routing.marketplace_staff_reply'),0);
   assert.equal(await value('select count(*)::int from lead_routing.peer_lane'),0);
  });
  await t.test('replay is idempotent; later messages reuse the same scoped customer record',async()=>{
   assert.deepEqual(await asMaster(17),created);
   await add(20);
   const next=await asMaster(20);
   assert.equal(next.inquiry,created.inquiry);assert.equal(next.thread,created.thread);
   assert.equal(await value('select count(*)::int from lead_routing.conversation'),1);
   assert.equal(await value('select count(*)::int from lead_routing.official_meta_triage_audit'),2);
   assert.equal(await value('select count(*)::int from lead_routing.message'),1);
   assert.equal(await value(`select count(*)::int from public.app_marketplace_staff_scope('agency-six',null,null)`),0);
  });
  await t.test('legacy identity collision requires review and never creates a duplicate customer',async()=>{
   await db.query("insert into lead_routing.peer_lane values('1316430438228100','existing-peer','15550102100','legacy')");
   await add(21,'15550102100');
   await assert.rejects(asMaster(21),/EXISTING_IDENTITY_REVIEW_REQUIRED/);
   assert.equal(await value('select count(*)::int from lead_routing.conversation'),1);
   assert.equal(await value('select thread is null from lead_routing.official_meta_event where id=21'),true);
  });
  await t.test('legacy Phone ID contract remains usable; official ID cannot bypass it via caller data',async()=>{
   const args=['1316430438228100','legacy.synthetic','15550102200',new Date().toISOString(),{type:'text',text:'Hello'}];
   assert.equal(await value('select public.app_marketplace_whatsapp($1,$2,$3,$4,$5)',args),'central');
   await assert.rejects(db.query('select public.app_marketplace_whatsapp($1,$2,$3,$4,$5)',[account,...args.slice(1)]),/Invalid bound message/);
   assert.equal(await value(`select count(*)::int from lead_routing.official_meta_triage_audit where event_id=17`),1);
  });
 }finally{await db.close();}
});
