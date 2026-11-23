import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint17,signInAudit,masterId,marketingId,financeId,opsId,leaderId} from '../fixtures/sprint17-audit.mjs';

const stamped="now()-interval '35 days',now()+interval '1 minute'";
const migration='20261124010100_sprint17_audit_sources.sql';
const roleKeys={
  master_admin:[], finance_staff:['finance.receipt.view'],operations_staff:['medical.view','visa.view','bmet.view','flight.view'],
  marketing_staff:['lead.view','inquiry.view','staff.task.view','whatsapp.view','messenger.view','facebook.comment.view'],
  team_leader:['staff.task.view','inquiry.view','audit.team.view'],
};
const subjects={master_admin:masterId,finance_staff:financeId,operations_staff:opsId,marketing_staff:marketingId,team_leader:leaderId};
async function read(db,role='master_admin',agency='alislah',keys=roleKeys[role],kind='events'){
  await signInAudit(db,subjects[role]);await db.exec('reset role');
  return (await db.query('select * from app_private.s17_source_'+kind+'($1,$2,$3,$4,'+stamped+')',[role,agency,subjects[role],keys])).rows;
}
const withRollback=async(db,fn)=>{await db.exec('begin');try{await fn();}finally{await db.exec('rollback');}};

test('authoritative source projections, scoped visibility and query plans',async t=>{
  const db=new PGlite();t.after(()=>db.close());await seedSprint17(db);
  await t.test('source events have repeatable unique IDs, real outcomes and no private payloads',async()=>{
    const rows=await read(db),again=await read(db);
    assert.deepEqual(rows.map(x=>x.id).sort(),again.map(x=>x.id).sort());
    assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
    const receipt=rows.find(x=>x.source==='staff_receipts');
    assert.equal(receipt.action,'receipt.posted');assert.equal(receipt.actor_id,financeId);assert.equal(receipt.actor_role,'finance_staff');
    assert.match(receipt.correlation,/^[0-9a-f-]{36}$/);assert.equal(receipt.record_id,null);
    const statuses=rows.filter(x=>['official_requests','official_acknowledgements','official_delivery'].includes(x.source));
    assert.deepEqual(statuses.map(x=>x.outcome).sort(),['accepted','delivered','requested']);
    assert.ok(statuses.filter(x=>x.actor_kind==='provider').every(x=>x.actor_id===null&&x.actor_role===null));
    assert.equal(statuses.find(x=>x.outcome==='requested').actor_id,marketingId);
    assert.equal(new Set(statuses.map(x=>x.correlation)).size,1);
    const workflow=rows.find(x=>x.source==='operations_journal');assert.equal(workflow.actor_role,null);
    assert.equal(rows.find(x=>x.source==='marketing_leads').actor_role,'marketing_staff');
    assert.ok(rows.every(x=>x.agency_id==='alislah'));
    assert.doesNotMatch(JSON.stringify(rows),/SYNTHETIC_PRIVATE|PRIVATE_PHONE|555000|synthetic-private-id|passport_scan|\/storage\/|SYNTHETIC-SECRET/i);
    assert.deepEqual(await read(db,'master_admin','mahmuda'),[]);
  });
  await t.test('personal and team visibility use existing role, actor, and live record authority before projection',async()=>{
    const finance=await read(db,'finance_staff');assert.deepEqual(finance.map(e=>e.source),['staff_receipts']);
    const ops=await read(db,'operations_staff');assert.deepEqual(ops.map(e=>e.source),['operations_journal']);
    const marketing=await read(db,'marketing_staff');assert.ok(marketing.length>=3);assert.ok(marketing.every(e=>e.actor_id===marketingId));
    assert.ok(marketing.some(e=>e.record_kind==='lead'&&e.record_id==='1601'));
    assert.ok(!marketing.some(e=>e.actor_kind==='provider'||e.source==='staff_receipts'));
    const withoutInquiry=await read(db,'marketing_staff','alislah',['staff.task.view']);assert.ok(withoutInquiry.every(e=>e.record_id===null));
    const team=await read(db,'team_leader');assert.ok(team.length>=1);assert.ok(team.every(e=>e.module==='tasks'&&e.record_id===null));
    assert.ok((await read(db,'team_leader','alislah',['staff.task.view'])).every(e=>e.actor_id===leaderId));
    await withRollback(db,async()=>{
      await db.query("update public.app_record_ownership set assigned_user_id=$1 where table_name='passport_list' and record_id in ('1502','1501')",[marketingId]);
      assert.deepEqual(await read(db,'finance_staff'),[]);assert.deepEqual(await read(db,'operations_staff'),[]);
      assert.ok((await read(db)).some(e=>e.source==='staff_receipts'));
    });
  });
  await t.test('receipt evidence cannot cross agencies, reuse a peer, or turn an ambiguous correlation into delivery',async()=>withRollback(db,async()=>{
    const rows=await read(db);const requestId=rows.find(e=>e.source==='official_requests').correlation;
    await db.query(`insert into lead_routing.official_meta_event(id,thread,kind,payload,channel,account,peer,received_at)
      select 17800,'46000000-0000-4000-8000-000000000103','receipt',jsonb_build_object('status','delivered','id',r.provider_id),'whatsapp','1495328603655136','5550001',now()
      from lead_routing.official_meta_reply r where r.request_id=$1`,[requestId]);
    assert.equal((await read(db)).filter(e=>e.source==='official_delivery').length,1);
    await db.query(`insert into lead_routing.official_meta_reply(request_id,thread,body,kind,created_at,status,provider_id,accepted_at,subject,ownership_version)
      select gen_random_uuid(),thread,'PRIVATE_CANARY','text',now(),'accepted',provider_id,now(),subject,ownership_version from lead_routing.official_meta_reply where request_id=$1`,[requestId]);
    assert.equal((await read(db)).filter(e=>e.source==='official_delivery').length,0);
    await db.query("insert into lead_routing.audit(conversation,version,agency,staff,decision,actor) select id,version,'mahmuda',staff,'assigned','service_role' from lead_routing.conversation where id=1602");
    assert.ok((await read(db)).every(e=>!e.source.startsWith('official_')));
  }));
  await t.test('imported, system and unknown attribution remain distinct from staff whose identity and role are unrecorded',async()=>withRollback(db,async()=>{
    await db.exec(`insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
      values(1602,1,'alislah','x','followup_cleared','phase4_migration'),(1602,1,'alislah','x','assign','postgres'),
      (1602,1,'alislah','x','reassigned','PRIVATE_REDACTED_IDENTITY')`);
    const rows=await read(db);
    for(const kind of ['imported','system','unknown'])assert.ok(rows.some(e=>e.actor_kind===kind&&e.actor_id===null&&e.actor_role===null));
    assert.doesNotMatch(JSON.stringify(rows),/PRIVATE_REDACTED_IDENTITY/);
  }));
  await t.test('missing and unsafe optional evidence are individually unavailable, verified unrelated sources remain readable',async()=>withRollback(db,async()=>{
    await db.exec('alter table app_private.operations_work_audit disable row level security');
    const state=await read(db,'master_admin','alislah',[],'coverage');
    assert.ok(state.some(s=>s.source==='operations_journal'&&s.state==='unavailable'));
    assert.ok(state.some(s=>s.source==='document_access'&&s.state==='unavailable'));
    assert.ok(state.some(s=>s.source==='staff_receipts'&&s.state==='available'));
    assert.ok((await read(db)).every(e=>e.source!=='operations_journal'));
    await db.exec('alter table app_private.operations_work_audit enable row level security;grant update(new_value) on app_private.operations_work_audit to authenticated');
    assert.ok((await read(db)).every(e=>e.source!=='operations_journal'));
    const vacant=await db.query("select count(*) as n from app_private.s17_source_events('master_admin',null,$1,'{}',now()+interval '1 day',now())",[masterId]);
    assert.equal(vacant.rows[0].n,0);
  }));
  await t.test('an internal notice, actual inbound preference, and expressly requested Page reply have distinct outcomes',async()=>withRollback(db,async()=>{
    await db.exec(`create table lead_routing.marketplace_registry_audit(agency text primary key,registered_by uuid,registered_at timestamptz);
      alter table lead_routing.marketplace_registry_audit enable row level security;
      create table lead_routing.marketplace_sla_notice(id bigint primary key,agency text,opened_at timestamptz);
      create table lead_routing.marketplace_sla_episode(notice_id bigint,opened_at timestamptz);
      create table lead_routing.official_whatsapp_preference_event(account text,provider_event text,peer_key text,opted_out boolean,occurred_at timestamptz);
      create table if not exists lead_routing.event(account text,provider_event text,conversation bigint);
      alter table lead_routing.marketplace_sla_notice enable row level security;
      alter table lead_routing.marketplace_sla_episode enable row level security;
      alter table lead_routing.official_whatsapp_preference_event enable row level security;
      alter table lead_routing.event enable row level security;
      alter table lead_routing.official_meta_interaction_action add column if not exists actor uuid,add column if not exists action text;
      insert into lead_routing.audit(conversation,version,agency,staff,decision,actor,created_at)
        select id,version,agency,staff,'assign','postgres',now()-interval '1 day' from lead_routing.conversation where id=1602;
      insert into lead_routing.marketplace_sla_notice values(1701,'alislah',now()),(1702,'mahmuda',now());
      insert into lead_routing.marketplace_sla_episode values(1701,now()-interval '1 day');
      insert into lead_routing.official_whatsapp_preference_event values('1316430438228100','TEST_PROVIDER_ID','TEST_PRIVATE_CONTACT',true,now());
      insert into lead_routing.event(account,provider_event,conversation) values('1316430438228100','TEST_PROVIDER_ID',1602)`);
    await db.query(`insert into lead_routing.official_meta_interaction_action(key,surface,provider_id,actor,action,created_at)
      values(gen_random_uuid(),'comment','private-comment-1',$1,'reply',now())`,[marketingId]);
    await db.query("insert into lead_routing.marketplace_registry_audit values('alislah',$1,now())",[masterId]);
    const rows=await read(db),notices=rows.filter(r=>r.source==='internal_notices');
    const registration=rows.find(e=>e.source==='marketplace_registration');assert.equal(registration.actor_id,masterId);assert.equal(registration.actor_role,null);
    assert.equal(notices.length,2);assert.equal(new Set(notices.map(r=>r.id)).size,2);
    assert.ok(notices.every(r=>r.action==='notice.opened'&&r.actor_kind==='system'&&r.outcome==='success'));
    const pref=rows.find(r=>r.source==='official_preferences');assert.equal(pref.action,'contact.opted_out');assert.equal(pref.actor_id,null);
    assert.doesNotMatch(JSON.stringify(pref),/TEST_PROVIDER|TEST_PRIVATE/);
    const comment=rows.find(r=>r.source==='official_comments');assert.equal(comment.action,'comment.reply.requested');
    assert.equal(comment.actor_id,marketingId);assert.equal(comment.outcome,'requested');
  }));
  await t.test('synthetic 101-agency history uses scoped time index and exact historical binding index',async()=>withRollback(db,async()=>{
    await db.exec(`insert into lead_routing.audit(conversation,version,agency,staff,decision,actor,created_at)
       select n*1000+j,1,'test-'||n,'synthetic','assign','postgres',now()-(j||' hours')::interval
       from generate_series(1,101) n cross join generate_series(1,150) j;analyze lead_routing.audit`);
    const plans=await Promise.all([
      db.query("explain (format json) select id from lead_routing.audit where agency='test-80' and created_at>now()-interval '3 hours' order by created_at,id"),
      db.query("explain (format json) select agency from lead_routing.audit where conversation=80001 and version=1"),
    ]);
    assert.match(JSON.stringify(plans[0].rows),/s17_routing_agency_time/);assert.match(JSON.stringify(plans[1].rows),/s17_routing_version/);
  }));
  await t.test('private adapters reject direct clients and downgrade retains original audit rows',async()=>{
    await signInAudit(db,masterId);
    await assert.rejects(db.query("select * from app_private.s17_source_events('master_admin',null,$1,'{}',now()-interval '1 day',now())",[masterId]),e=>e.code==='42501');
    await db.exec('reset role');const before=(await db.query('select count(*) n from app_private.s16_marketing_events')).rows[0].n;
    await db.exec(await readFile(new URL('../../supabase/rollbacks/'+migration,import.meta.url),'utf8'));
    assert.equal((await db.query('select count(*) n from app_private.s16_marketing_events')).rows[0].n,before);
  });
});
