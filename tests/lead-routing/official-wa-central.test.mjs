import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {centralDefaultDatabase, packageFile} from './central-default-fixture.mjs';
import {centralReleaseSql} from '../../scripts/lead-routing/official-wa-central-release.mjs';

const source = name => readFile(new URL('../../supabase/' + name, import.meta.url), 'utf8');
test('Central native receiver preserves one owner and limits historical recovery', async t => {
  const {db, close} = await centralDefaultDatabase();
  t.after(close);
  await db.exec(await packageFile('02-install'));
  for (const file of ['20261121204909_official_meta_inbox', '20261121205756_official_meta_triage']) {
    await db.exec(await source('migrations/' + file + '.sql'));
  }
  const peer = '15550178890';
  const event = key => JSON.stringify([{channel:'whatsapp',account:'1495328603655136',peer,kind:'message',key,
    payload:{id:key,from:peer,type:'text',text:{body:'Hello'},timestamp:String(Math.floor(Date.now()/1000))}}]);
  const first = event('wamid.native-one');
  await db.exec("alter table lead_routing.official_meta_event alter column id restart with 57; update lead_routing.agency set receiving=false; update lead_routing.marketplace_write_control set enabled=true; update lead_routing.ingress_control set new_peer_lane='central',allocation_paused=false");
  await db.query('select public.official_meta_accept($1)', [first]);
  const [historical] = JSON.parse(event('wamid.referral'));
  historical.peer = historical.payload.from = '15550178891';
  historical.payload.referral = {source_type:'ad',source_id:'999'};
  await db.query('select public.official_meta_accept($1)', [JSON.stringify([historical])]);
  await db.exec(await centralReleaseSql());
  await db.exec(await source('proposed/official-whatsapp-routing-prior-referral.sql'));
  await db.query('select public.official_meta_accept($1)', [event('wamid.native-two')]);
  await db.query('select public.official_meta_accept($1)', [first]);
  const {rows} = await db.query(`select e.thread,q.reason,c.agency,c.staff,q.duplicate_deliveries::int as repeats
    from lead_routing.official_meta_event e left join lead_routing.official_wa_quality q on q.event_id=e.id
    left join lead_routing.conversation c on c.id=q.inquiry where e.peer='15550178890' order by e.id`);
  assert.equal(rows.length,2);
  assert.equal(rows[0].agency,'alislah',JSON.stringify(rows));
  assert.ok(rows[0].staff && rows[0].thread);
  assert.equal(rows[0].repeats,1);
  assert.equal(rows[1].thread,rows[0].thread);
  assert.equal(rows[1].staff,rows[0].staff);
  assert.equal(rows[1].reason,'existing_conversation');
  const [follow] = JSON.parse(event('wamid.referral-follow'));
  follow.peer = follow.payload.from = historical.peer;
  await db.query('select public.official_meta_accept($1)', [JSON.stringify([follow])]);
  assert.deepEqual((await db.query("select q.reason,e.thread from lead_routing.official_wa_quality q join lead_routing.official_meta_event e on q.event_id=e.id where e.event_key='wamid.referral-follow'")).rows,[{reason:'unresolved_campaign_history',thread:null}]);
  await db.exec(await source('proposed/official-whatsapp-routing-rollback.sql'));
  const restored = (await db.query("select md5(pg_get_functiondef('public.official_meta_accept(jsonb)'::regprocedure)) as receiver, md5(pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure)) as allocator, (select count(*)::int from cron.job where jobname='official-wa-eligible-retry') as jobs")).rows[0];
  assert.deepEqual(restored,{receiver:'7267da3fffd74cf49c0143cbb54e0a11',allocator:'a26f4d58909dc5e510c536e108e1b1da',jobs:0});
});
