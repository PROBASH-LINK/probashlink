import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {centralDefaultDatabase} from '../lead-routing/central-default-fixture.mjs';
import {seedSprint16,signInMarketing,masterId,marketingId,marketingKeys} from '../fixtures/sprint16-marketing.mjs';

const identity = 'app_private.s16_summary(text,jsonb,boolean)';
const packageFile = side => readFile(new URL('../../scripts/sprint19-native-metric/' + side + '.sql',import.meta.url),'utf8');
const definition = db => db.query('select pg_get_functiondef($1::regprocedure) as ddl',[identity]).then(result=>result.rows[0].ddl);
const rejected = error => error.code==='55000';

test('recorded first-response clocks feed only the signed Marketing metric and roll back to the historical contract',{
  skip:process.env.PROBASH_TEST_PG_BIN && process.env.PROBASH_TEST_PG_CLIENT ? false : 'Requires local PostgreSQL 17 and driver',
},async t=>{
  const fixture = new PGlite();
  t.after(()=>fixture.close());
  await seedSprint16(fixture);
  const historical = await definition(fixture);
  const [forward,rollback] = await Promise.all(['forward','rollback'].map(packageFile));

  // Install with both real recorded source definitions and their private ACLs on native PG17.
  const {db,close} = await centralDefaultDatabase();
  t.after(close);
  await db.exec(historical);
  await db.exec('revoke all on function '+identity+' from public,anon,authenticated,service_role');
  await db.exec('grant select on lead_routing.recorded_report_facts to authenticated');
  await assert.rejects(db.exec(forward),rejected);
  await db.exec('rollback; revoke select on lead_routing.recorded_report_facts from authenticated');
  await db.exec('grant select (assigned_at) on lead_routing.recorded_report_facts to authenticated');
  await assert.rejects(db.exec(forward),rejected);
  await db.exec('rollback; revoke select (assigned_at) on lead_routing.recorded_report_facts from authenticated');
  const clockView = 'lead_routing.marketplace_assignment_details';
  const clockDefinition = (await db.query('select pg_get_viewdef($1::regclass) as def',[clockView])).rows[0].def.trim().replace(/;$/,'');
  await db.exec('create or replace view '+clockView+' with (security_invoker=true) as select * from ('+clockDefinition+') original where false');
  await assert.rejects(db.exec(forward),rejected);
  await db.exec('rollback; create or replace view '+clockView+' with (security_invoker=true) as '+clockDefinition);
  await db.exec(forward);
  const captured = await definition(db);
  assert.equal(captured,historical.replace('lead_routing.phase4_inquiry_facts','lead_routing.recorded_report_facts'));
  await db.exec(forward);
  await db.exec('grant execute on function '+identity+' to anon');
  await assert.rejects(db.exec(rollback),rejected);
  await db.exec('rollback; revoke execute on function '+identity+' from anon');
  await db.exec(rollback);
  await db.exec(rollback);
  const restored = await definition(db);
  assert.equal(restored,historical);
  await db.exec('create view lead_routing.phase4_inquiry_facts as select 1 as fixture');
  await assert.rejects(db.exec(forward),rejected);
  await db.exec('rollback');

  // Exercise the exact captured definition via the public workspace with synthetic times.
  await fixture.exec('alter table lead_routing.phase4_inquiry_facts rename to recorded_report_facts');
  const page = async (agency='alislah') => (await fixture.query(
    "select public.s16_marketing_workspace($1,'analytics','','',0,20) as page",[agency])).rows[0].page;
  const metric = (page,key) => page.metrics.find(item=>item.key===key);
  await signInMarketing(fixture);
  const unavailable = await page();
  assert.deepEqual([metric(unavailable,'responseMinutes').state,metric(unavailable,'responseMinutes').value],['unavailable',null]);
  await fixture.exec('reset role');
  await fixture.exec(captured);
  await fixture.exec(`insert into lead_routing.recorded_report_facts values
    (1603,'alislah','160',now()-interval '1 hour',null),
    (99901,'srp','160',now()-interval '4 hours',now()),
    (99902,'alislah','other',now()-interval '3 hours',now()),
    (99903,'alislah','160',now()-interval '2 hours',now())`);
  await signInMarketing(fixture);
  const available = await page();
  assert.deepEqual([metric(available,'responseMinutes').state,metric(available,'responseMinutes').value],['available',5]);
  assert.deepEqual(available.metrics.filter(item=>item.key!=='responseMinutes'),unavailable.metrics.filter(item=>item.key!=='responseMinutes'));
  await assert.rejects(page('srp'),error=>error.code==='42501');
  await fixture.exec('reset role; update lead_routing.recorded_report_facts set first_staff_reply_at=assigned_at-interval \'1 second\' where id=1602');
  await signInMarketing(fixture);
  assert.equal(metric(await page(),'responseMinutes').value,null);
  await fixture.exec("reset role; update lead_routing.recorded_report_facts set first_staff_reply_at=now()+interval '1 hour' where id=1602");
  await signInMarketing(fixture);
  assert.equal(metric(await page(),'responseMinutes').value,null);
  await signInMarketing(fixture,masterId);
  await fixture.query("select public.s11_set_agency_grant($1,'marketing_staff','alislah','active',$2,null,true)",[marketingId,marketingKeys.filter(key=>key!=='inquiry.view')]);
  await signInMarketing(fixture);
  assert.equal(metric(await page(),'responseMinutes').state,'denied');
  await fixture.exec('reset role');
  await fixture.exec(restored);
  assert.equal(await definition(fixture),historical);
});
