import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {referenceDatabase,generate} from '../../scripts/lead-routing/build-database-readiness.mjs';

const scalar=async(db,q,params=[])=>Object.values((await db.query(q,params)).rows[0])[0];
const denied=e=>e.code==='42501';
const rollback=db=>db.exec('rollback');
const fixtureCheck=async(db,sql)=>{
  // The hosted RPC definitions are private. Exercise the identical transaction and
  // permission checks with isolated identities, replacing only independently pinned
  // external authority tuples in this test. The operator generator has no override.
  const matches=[...sql.matchAll(/(\(select jsonb_build_array\(md5\(pg_get_functiondef\(p.oid\)\),pg_get_userbyid\(p.proowner\),p.prosecdef,[\s\S]*?to_regprocedure\('[^']+'\)\)) is not distinct from ('\[.*?\]'::jsonb)/g)];
  for(const m of matches){const actual=await scalar(db,'select '+m[1]);assert.ok(Array.isArray(actual));
    sql=sql.replace(m[0],m[1]+' is not distinct from '+ "'"+JSON.stringify(actual)+"'::jsonb");}
  return sql;
};
const up=async(ref,db,f)=>db.exec(await fixtureCheck(db,await generate(ref,f,{repair:true})));
const pinMaster=async(db)=>{
  const master=randomUUID();
  await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$
    select $1='${master}'::uuid and exists(select from public.app_organizations where id=$2 and active)$$`);
  return {master,org:await scalar(db,'select id from public.app_organizations limit 1')};
};
const sign=(db,actor)=>db.query("select set_config('test.subject',$1,false)",[actor]);
const ledger='public.app_master_marketplace_routing_results(uuid,text,text,bigint)';
const ids=db=>scalar(db,"select to_regprocedure($1)::oid::text",[ledger]);

test('known earlier hosted shape preserves pre-existing WA recovery and routing rows, restores scoped ledger, and withholds other RPCs',async t=>{
  const ref=await referenceDatabase(),target=await referenceDatabase({observedBase:true});
  t.after(()=>Promise.all([ref.db.close(),target.db.close()]));
  const db=target.db,{master,org}=await pinMaster(db);
  await db.exec(`insert into lead_routing.marketplace_signed_event(event_key,fingerprint,channel,kind,args)
    values(decode(repeat('11',32),'hex'),decode(repeat('22',32),'hex'),'whatsapp','message','{"fixture":true}');
    update lead_routing.marketplace_signed_event set failed_at=now(),next_at=null,diagnostic='FIXTURE_TRANSIENT',total_attempts=3`);
  const signed=()=>scalar(db,"select to_jsonb(e) from lead_routing.marketplace_signed_event e");
  const queue=await signed(),oldWriter=()=>scalar(db,"select md5(pg_get_functiondef('lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)'::regprocedure))");
  const writer=await oldWriter();
  const pending=await scalar(db,`insert into lead_routing.conversation(account,peer_key,kind,preferred_agency,pending_reason,inquiry_key,campaign,topic)
    values('1316430438228100','fixture-ledger','inquiry','agency-seven','no_eligible_campaign_staff','fixture','marketplace','Fixture') returning id::text`);
  await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel,requested_agency) values($1,'website','agency-six')",[pending]);
  const before=await scalar(db,'select to_jsonb(c) from lead_routing.conversation c where id=$1',[pending]);
  const raw=await generate(ref.db,'ledger',{repair:true});
  assert.match(raw,/a923de98fe127357c1133319844bc85a/);
  await assert.rejects(db.exec(raw),e=>e.code==='55000'&&e.detail.includes('hosted authority app_private.master_identity'));await rollback(db);
  for(const f of ['routing-storage','work-storage','report-fields']){await up(ref.db,db,f);await up(ref.db,db,f);}
  await up(ref.db,db,'ledger');const oid=await ids(db);assert.ok(oid);await up(ref.db,db,'ledger');assert.equal(await ids(db),oid);
  assert.deepEqual(await scalar(db,"select to_jsonb(c)-'marketplace_wait_reason' from lead_routing.conversation c where id=$1",[pending]),before);
  await db.exec('set role authenticated');await sign(db,randomUUID());
  await assert.rejects(db.query("select public.app_master_marketplace_routing_results($1,'agency-seven','assignments',null)",[org]),denied);
  await sign(db,master);
  const listed=await scalar(db,"select public.app_master_marketplace_routing_results($1,'agency-seven','assignments',null)",[org]);
  assert.equal(listed.rows.find(r=>r.lead===pending)?.pending_scope_agency,'agency-seven');
  const other=await scalar(db,"select public.app_master_marketplace_routing_results($1,'agency-six','assignments',null)",[org]);
  assert.equal(other.rows.some(r=>r.lead===pending),false);await db.exec('reset role');
  await up(ref.db,db,'failure-fields');await up(ref.db,db,'failures');await up(ref.db,db,'failure-fields');await up(ref.db,db,'failures');
  await db.exec('set role authenticated');
  const failures=await db.query('select * from public.app_master_marketplace_channel_failures($1)',[org]);
  assert.equal(failures.rows.length,1);assert.equal(failures.rows[0].diagnostic_code,'FIXTURE_TRANSIENT');assert.equal(failures.rows[0].attempts,3);
  await db.exec('reset role');
  const blocked={report:'marketplace_handover','inbox-read':'marketplace_handover','inbox-reply':'phase5_check_reply_owner'};
  for(const [feature,missing] of Object.entries(blocked)){
    const packageSql=await fixtureCheck(db,await generate(ref.db,feature,{repair:true}));
    await assert.rejects(db.exec(packageSql),e=>e.code==='55000'&&e.detail.includes(missing));await rollback(db);
  }
  assert.deepEqual(await signed(),queue);assert.equal(await oldWriter(),writer);
});

test('repairs only missing approved public RPCs and one known older ledger, preserving owner, grants, returns and unknown newer definitions',async t=>{
  const reference=await referenceDatabase(),target=await referenceDatabase();
  t.after(()=>Promise.all([reference.db.close(),target.db.close()]));const db=target.db;
  const {master,org}=await pinMaster(db);
  const sigs={ledger:[ledger],failures:['public.app_master_marketplace_channel_failures(uuid,timestamptz,text)'],
    report:['public.app_master_inquiry_report(uuid,date,date,time,time,text,text,text,text,text,bigint,timestamptz,text)'],
    'inbox-read':['public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean)',
      'public.app_marketplace_inbox_detail(text,text,bigint,timestamptz,text,bigint)'],
    'inbox-reply':['public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean)','public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)']};
  for(const f of Object.keys(sigs)){
    for(const sig of sigs[f])await db.exec('drop function '+sig);
    await up(reference.db,db,f);
    for(const sig of sigs[f]){
      const meta=await db.query("select prosecdef,has_function_privilege('anon',oid,'EXECUTE') anon,has_function_privilege('authenticated',oid,'EXECUTE') member,has_function_privilege('service_role',oid,'EXECUTE') svc from pg_proc where oid=to_regprocedure($1)",[sig]);
      assert.deepEqual(meta.rows,[{prosecdef:true,anon:false,member:true,svc:false}]);
    }
  }
  const own=await scalar(db,`insert into lead_routing.conversation(account,peer_key,kind,inquiry_key,campaign,topic,agency,staff)
    values('1316430438228100','fixture-my-staff','inquiry','one','marketplace','Fixture','agency-six','one') returning id::text`);
  await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,'website')",[own]);
  await sign(db,target.members['agency-sixone']);await db.exec('set role authenticated');
  const detail=await scalar(db,"select public.app_marketplace_inbox_detail('agency-six','staff',$1)",[own]);
  assert.equal(detail.lead.id,own);assert.equal(detail.lead.agency,'agency-six');
  await sign(db,target.members['agency-sixtwo']);
  await assert.rejects(db.query("select public.app_marketplace_inbox_detail('agency-six','staff',$1)",[own]),denied);
  await sign(db,target.members['agency-sevenone']);
  await assert.rejects(db.query("select public.app_marketplace_inbox_detail('agency-six','staff',$1)",[own]),denied);
  await sign(db,randomUUID());
  await assert.rejects(db.query('select * from public.app_master_marketplace_channel_failures($1)',[org]),denied);
  await assert.rejects(db.query('select public.app_master_inquiry_report($1)',[org]),denied);
  await assert.rejects(db.query("select public.app_marketplace_work_inbox('agency-six','staff')"),denied);
  await assert.rejects(db.query("select public.app_marketplace_inbox_detail('agency-six','agency',3)"),denied);
  await assert.rejects(db.query("select public.app_marketplace_prepare_inbox_reply('agency-six',3,1,gen_random_uuid(),'Fixture',false)"),denied);
  assert.equal(await scalar(db,"select public.app_marketplace_staff_can_dispatch(3,null,'whatsapp',null)"),false);
  await sign(db,master);
  assert.deepEqual((await db.query('select * from public.app_master_marketplace_channel_failures($1)',[org])).rows,[]);
  assert.ok(await scalar(db,'select public.app_master_inquiry_report($1)',[org]));
  await db.exec('reset role');
  const current=await scalar(db,'select pg_get_functiondef(to_regprocedure($1))',[ledger]);
  const old=current.replace(",\n        'pending_scope_agency', w.scope_agency",'').replace(",\n          case when c.preferred_agency = p_agency then c.preferred_agency else i.requested_agency end as scope_agency",'');
  assert.notEqual(old,current);
  const state=()=>scalar(db,'select jsonb_build_array(oid::text,proowner::text,proacl::text) from pg_proc where oid=to_regprocedure($1)',[ledger]);
  const original=await state();await db.exec(old);
  assert.equal(await scalar(db,'select md5(pg_get_functiondef(to_regprocedure($1)))',[ledger]),'4028a6b592ac201fce97afd4341d8eaf');
  await up(reference.db,db,'ledger');assert.deepEqual(await state(),original);
  assert.equal(await scalar(db,'select pg_get_functiondef(to_regprocedure($1))',[ledger]),current);
  await db.exec(current.replace('declare\n  result jsonb','declare\n  -- unknown target revision\n  result jsonb'));
  const drift=await scalar(db,'select md5(pg_get_functiondef(to_regprocedure($1)))',[ledger]);
  await assert.rejects(up(reference.db,db,'ledger'),e=>e.code==='55000'&&e.detail.includes('existing definition / ACL / owner '+ledger));await rollback(db);
  assert.equal(await scalar(db,'select md5(pg_get_functiondef(to_regprocedure($1)))',[ledger]),drift);
  await db.exec('alter table lead_routing.marketplace_staff_reply disable trigger phase5_check_reply_owner');
  await assert.rejects(up(reference.db,db,'inbox-reply'),e=>e.code==='55000'&&e.detail.includes('required active producer/consent/owner trigger'));await rollback(db);
});
