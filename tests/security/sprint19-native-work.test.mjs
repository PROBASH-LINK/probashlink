import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {nativeWorkFixture} from './sprint19-native-fixture.mjs';

const read = file => readFile(new URL('../../' + file, import.meta.url), 'utf8');
const signature = 'public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint)';
const nativeView = 'lead_routing.marketplace_work_items';

test('native Sprint work preserves owners, fenced schedules, history and outbox through installation, signed edits and rollback', {
  skip:process.env.PROBASH_TEST_PG_BIN && process.env.PROBASH_TEST_PG_CLIENT ? false : 'Requires disposable native PostgreSQL 17 and pg client',
}, async t => {
  const {db, subjects, close, value, actor, assign, sessions} = await nativeWorkFixture();
  t.after(close);
  const forward = await read('scripts/sprint19-native/forward.sql');
  const snapshot = () => value(`select jsonb_build_object(
    'owners',(select jsonb_agg(to_jsonb(c) order by c.id) from lead_routing.conversation c),
    'outbox',(select jsonb_agg(to_jsonb(o) order by o.conversation,o.version,o.agency) from lead_routing.outbox o),
    'work',(select jsonb_agg(to_jsonb(w) order by w.conversation,w.version) from lead_routing.marketplace_inquiry_work w),
    'due',(select jsonb_agg(to_jsonb(d) order by d.conversation) from lead_routing.marketplace_followup d),
    'audit',(select jsonb_agg(to_jsonb(a) order by a.id) from lead_routing.audit a),
    'signed',(select jsonb_agg(to_jsonb(e) order by e.event_key) from lead_routing.marketplace_signed_event e),
    'jobs',(select jsonb_agg(to_jsonb(j) order by j.jobid) from cron.job j),
    'transport',(select jsonb_agg(to_jsonb(s) order by s.request_id) from lead_routing.send_attempt s),
    'inbox',md5(pg_get_functiondef('public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean)'::regprocedure)))`);
  const first = await assign('srp','sprint19-native-1','15550108031');
  const second = await assign('ayman','sprint19-native-2','15550108032');
  await actor(subjects.srp,'authenticated');
  await value("select public.app_official_whatsapp_take_over('srp',$1)",[first]);
  await actor();
  const initial = await snapshot();
  for (const [relation,column] of [['marketplace_inquiry_work','note'],['recorded_report_facts','agency']]) {
    const target='lead_routing.'+relation;
    await db.exec('grant select('+column+') on '+target+' to authenticated');
    assert.equal(await value("select has_table_privilege('authenticated',$1,'select')",[target]),false);
    await assert.rejects(db.exec(forward),e=>e.code==='55000' && e.message.includes('Unverified native work relation'));
    await db.exec('rollback');await db.exec('revoke select('+column+') on '+target+' from authenticated');
  }
  // Inject column-only drift immediately before the real postcheck; the whole candidate must unwind.
  const withColumnGrant=forward.replace('do $postcheck$','grant select(note) on '+nativeView+' to authenticated;\ndo $postcheck$');
  await assert.rejects(db.exec(withColumnGrant),e=>e.code==='55000' && e.message.includes('result differs'));
  await db.exec('rollback');
  assert.equal(await value('select to_regclass($1) is null and to_regprocedure($2) is null',[nativeView,signature]),true);
  await db.exec(forward);
  assert.deepEqual(await snapshot(),initial);
  await assert.rejects(db.exec(forward),e=>e.code==='55000'); await db.exec('rollback');
  const hashes=()=>value(`select jsonb_build_array(md5(pg_get_viewdef($1::regclass)),md5(pg_get_functiondef($2::regprocedure)))`,[nativeView,signature]);
  assert.deepEqual(await hashes(),['3eb744bb4dd70ac35941508c674a1934','fbe34f0a4923ae41b147268fbaf12a60']);
  const view = id => db.query('select * from lead_routing.marketplace_work_items where id=$1',[id]).then(r=>r.rows[0]);
  for(const role of ['anon','authenticated','service_role']) {
    assert.equal(await value("select has_function_privilege($1,$2,'execute') or has_table_privilege($1,$3,'select')",[role,signature,nativeView]),false);
  }
  // Simulate the trusted Sprint definer boundary; no new production API role is granted EXECUTE.
  await db.exec(`create function public.fixture_work(text,bigint,text,timestamptz,text,text,bigint) returns jsonb
    language sql security definer set search_path='' as 'select public.app_marketplace_save_work($1,$2,$3,$4,$5,$6,$7)';
    revoke all on function public.fixture_work(text,bigint,text,timestamptz,text,text,bigint) from public;
    grant execute on function public.fixture_work(text,bigint,text,timestamptz,text,text,bigint) to authenticated`);
  const edit = (w,status,note,due=null) => value('select public.fixture_work($1,$2,$3,$4,$5,$6,$7)',[w.agency,w.id,status,due,note,w.revision,w.version]);
  let work=await view(first);
  const foreign=await view(second);
  assert.ok(work); assert.ok(foreign);
  await actor(subjects.srp,'authenticated');
  const inbox=await value("select public.app_marketplace_work_inbox('srp','staff',null,'all',null,null,$1)",[first]);
  assert.equal(inbox.assignments.length,1);
  assert.equal(work.status,inbox.assignments[0].status);
  assert.equal(work.status,'in_progress');
  assert.equal(work.awaiting_reply,inbox.assignments[0].awaiting_reply);
  await assert.rejects(edit(foreign,'in_progress','Foreign'),e=>e.code==='42501');
  // Hold a pending revocation. Observe the writer waiting on its database lock before committing the revocation.
  await actor();
  const writer=await db.connect();
  try {
    await writer.query("select set_config('test.subject',$1,false),set_config('test.session',$2,false)",[subjects.srp,sessions[subjects.srp]]);
    await writer.query("set statement_timeout='4s'");await writer.query('set role authenticated');
    const pid=(await writer.query('select pg_backend_pid() id')).rows[0].id;
    await db.exec('begin');await db.query("update lead_routing.staff set suspended=true where agency='srp' and id='107'");
    const denied=assert.rejects(writer.query('select public.fixture_work($1,$2,$3,$4,$5,$6,$7)',
      [work.agency,work.id,'completed',null,'revocation wins',work.revision,work.version]),e=>e.code==='42501');
    let blocked=false;
    for(let i=0;i<50 && !blocked;i++) {
      blocked=await value('select pg_backend_pid()=any(pg_blocking_pids($1))',[pid]);
      if(!blocked) await new Promise(resolve=>setTimeout(resolve,15));
    }
    assert.equal(blocked,true);await db.exec('commit');await denied;
  } finally {
    await db.exec('rollback');await writer.end();
  }
  assert.equal((await view(first)).revision,work.revision);
  await db.query("update lead_routing.staff set suspended=false where agency='srp' and id='107'");
  await actor(subjects.srp,'authenticated');
  const due=new Date(Date.now()+86400000).toISOString();
  const edited=await edit(work,'waiting_customer','Synthetic staff note',due);
  assert.equal(edited.status,'waiting_customer');
  assert.equal(Date.parse(edited.followup),Date.parse(due));
  assert.deepEqual(await edit(work,'waiting_customer','Synthetic staff note',due),edited);
  await assert.rejects(edit(work,'completed','different'),e=>e.code==='40001');
  await actor();work=await view(first);
  assert.equal(work.followup_owned,true);
  await db.query("update lead_routing.marketplace_inquiry_work set note='Another native note' where conversation=$1",[first]);
  await actor(subjects.srp,'authenticated');
  await assert.rejects(edit(work,'completed','must not replace native note'),e=>e.code==='40001');
  await actor();work=await view(first);
  await actor(subjects.srp,'authenticated');const done=await edit(work,'completed','Synthetic complete');
  assert.equal(done.status,'completed');assert.equal(done.followup,null);
  await actor();
  assert.equal(await value("select count(*)::int from lead_routing.audit where conversation=$1 and decision='inquiry_completed'",[first]),1);
  const after=await snapshot();
  for(const k of ['owners','outbox','signed','jobs','transport','inbox']) assert.deepEqual(after[k],initial[k],k);
  work=await view(first);
  await actor(subjects.srp,'authenticated');
  await edit(work,'in_progress','Synthetic reopened',due);
  await actor();const former=await view(first);
  await assert.rejects(db.query("update lead_routing.conversation set agency='ayman' where id=$1",[first]),/Assigned ownership is permanent/);
  // A synthetic later epoch also exercises restored historical rows whose old schedule lacks a version column.
  await db.query("update lead_routing.conversation set version=version+1 where id=$1",[first]);
  const current=await view(first);
  assert.equal(current.note,'');assert.equal(current.followup,null);assert.equal(current.followup_owned,false);
  assert.notEqual(current.version,former.version);
  await actor(subjects.srp,'authenticated');
  await assert.rejects(edit(former,'completed','earlier assignment'),e=>e.code==='40001');
  await assert.rejects(edit(current,'completed','retain historical schedule'),e=>e.code==='55000');
  await actor(subjects.ayman,'authenticated');
  await assert.rejects(edit(current,'new','different agency'),e=>e.code==='42501');
  await actor();
  assert.equal(await value('select note from lead_routing.marketplace_inquiry_work where (conversation,version)=($1,$2)',[first,former.version]),'Synthetic reopened');
  assert.equal(await value('select agency from lead_routing.marketplace_followup where conversation=$1',[first]),'srp');
  await db.exec('drop function public.fixture_work(text,bigint,text,timestamptz,text,text,bigint)');
  const beforeRollback=await snapshot();
  const rollback=await read('scripts/sprint19-native/rollback.sql');
  await db.exec('grant select(note) on '+nativeView+' to authenticated');
  await assert.rejects(db.exec(rollback),e=>e.code==='55000' && e.message.includes('grant'));
  await db.exec('rollback');await db.exec('revoke select(note) on '+nativeView+' from authenticated');
  await db.exec('create view public.fixture_depends as select id from lead_routing.marketplace_work_items');
  await assert.rejects(db.exec(rollback),e=>e.code==='2BP01');await db.exec('rollback');
  assert.deepEqual(await hashes(),['3eb744bb4dd70ac35941508c674a1934','fbe34f0a4923ae41b147268fbaf12a60']);
  await db.exec('drop view public.fixture_depends');
  await db.exec("create function app_private.s13_fixture() returns boolean language sql as 'select true'");
  await assert.rejects(db.exec(rollback),e=>e.code==='55000');await db.exec('rollback');
  await db.exec('drop function app_private.s13_fixture()');
  await db.exec('grant execute on function '+signature+' to authenticated');
  await assert.rejects(db.exec(rollback),e=>e.code==='55000');await db.exec('rollback');
  await db.exec('revoke execute on function '+signature+' from authenticated');
  await db.exec(rollback);
  assert.deepEqual(await snapshot(),beforeRollback);
  assert.equal(await value('select to_regclass($1) is null and to_regprocedure($2) is null',[nativeView,signature]),true);
});
