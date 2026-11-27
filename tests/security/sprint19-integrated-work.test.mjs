import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {nativeWorkFixture} from './sprint19-native-fixture.mjs';

const read = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');
const migration = file => read('supabase/migrations/' + file + '.sql');
const denied = error => error.code === '42501';

test('signed Sprint 13 Central and Sprint 15 Operations task changes use the native adapter and agency boundaries', {
  skip: !(process.env.PROBASH_TEST_PG_BIN && process.env.PROBASH_TEST_PG_CLIENT) && 'Requires disposable PostgreSQL 17 and pg client',
}, async t => {
  const {db, subjects, value, actor, assign, close} = await nativeWorkFixture();
  t.after(close);

  // The routing fixture has minimal Auth columns and no onboarding provider. Mark synthetic
  // accounts ready only when confirmed, enabled and present in this isolated database.
  await db.exec(`
    alter table auth.users add column email text, add column phone text, add column phone_confirmed_at timestamptz;
    create function app_private.employee_account_ready(subject uuid) returns boolean language sql stable set search_path='' as $$
      select exists(select from auth.users u where u.id=subject and u.confirmed_at is not null and not u.is_anonymous
        and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())) $$;
    create function public.app_employee_onboarding_status() returns text language sql stable set search_path='' as $$
      select case when app_private.employee_account_ready(auth.uid()) then 'ready' else 'pending' end $$;
  `);
  await db.exec((await read('supabase/reviewed-auth/official-meta-inbox/staging/session-fixture.sql'))
    .replace('create function', 'create or replace function'));
  await db.exec(await read('scripts/sprint19/provider-defaults.fixture.sql'));
  await db.exec(await migration('20261123190837_sprint11_access_control'));
  // Bootstrap only the synthetic granting Master. Every tested permission and change uses the actual public RPC.
  await db.query("insert into app_private.s11_platform_masters(user_id,state) values ($1,'active')", [subjects.alislah]);
  await db.exec(await migration('20261123193546_sprint12_master_dashboard'));
  await db.exec(await read('scripts/sprint19-native/forward.sql'));
  await db.exec(await migration('20261123202357_sprint13_central_dashboard'));

  const own = await assign('srp','sprint19-integrated-1','15550108131');
  const foreign = await assign('ayman','sprint19-integrated-2','15550108132');
  const schedule = async (agency, id) => {
    await actor(subjects[agency], 'authenticated');
    await value('select public.app_official_whatsapp_take_over($1,$2)', [agency,id]);
    await value("select public.app_marketplace_set_followup($1,$2,null,now()+interval '1 day')", [agency,id]);
  };
  await schedule('srp',own);
  await schedule('ayman',foreign);
  const grant = (agency, keys) => value(
    "select public.s11_set_agency_grant($1,'central_admin',$2,'active',$3::text[],null,true)",
    [subjects.srp,agency,keys]);
  await actor(subjects.alislah, 'authenticated');
  assert.equal((await grant(null,[])).ok,true);
  assert.equal((await grant('srp',['staff.task.view','staff.task.edit'])).ok,true);

  const page = agency => value("select public.s13_central_section($1,'tasks','','',0,20)", [agency]);
  const save = (agency,row,status) => value('select public.s13_central_task_status($1,$2,$3,$4,$5,true)',
    [agency,row.id,status,row.revision,row.version]);
  await actor(subjects.srp,'authenticated');
  const original = await page('srp');
  assert.equal(original.state,'available');
  assert.deepEqual(original.rows.map(row=>row.id),[String(own)]);
  const [row] = original.rows;
  assert.equal(row.canEdit,true);
  assert.match(row.revision,/^[a-f0-9]{64}$/);
  assert.ok(row.dueAt);
  await assert.rejects(page('ayman'),denied);
  await assert.rejects(save('srp',{...row,id:foreign},'completed'),denied);
  assert.equal((await save('srp',row,'waiting_customer')).ok,true);
  const [updated] = (await page('srp')).rows;
  assert.equal(updated.status,'waiting_customer');
  assert.notEqual(updated.revision,row.revision);
  assert.equal(updated.dueAt,row.dueAt);
  await assert.rejects(save('srp',row,'completed'), error => error.code === '40001');
  assert.equal(await value(`select has_function_privilege(current_user,
    'public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint)','execute')`),false);
  await actor(subjects.ayman,'authenticated');
  await assert.rejects(page('srp'),denied);
  await actor();
  assert.deepEqual((await db.query(`select conversation::text,status,changed_by from lead_routing.marketplace_inquiry_work
    where conversation=any($1::bigint[]) order by conversation`, [[own,foreign]])).rows,
  [{conversation:String(own),status:'waiting_customer',changed_by:subjects.srp}]);
  assert.equal(await value(`select count(*)::int from lead_routing.audit where conversation=$1 and agency='srp'
    and actor=$2 and decision='inquiry_work_updated'`,[own,subjects.srp]),1);

  await db.exec(await migration('20261123205412_sprint14_agency_dashboard'));
  await db.exec(await migration('20261123211408_sprint15_staff_dashboard'));
  await db.exec(await migration('20261123212403_sprint15_operations_transitions'));
  await actor(subjects.alislah, 'authenticated');
  const opsGrant = (agency,keys) => value(
    "select public.s11_set_agency_grant($1,'operations_staff',$2,'active',$3::text[],null,true)",
    [subjects.ayman,agency,keys]);
  assert.equal((await opsGrant(null,[])).ok,true);
  assert.equal((await opsGrant('ayman',['staff.task.view','staff.task.edit'])).ok,true);
  const opsPage = agency => value("select public.s15_staff_workspace('operations_staff',$1,'tasks','','',0,20)",[agency]);
  const opsStatus = (agency,task,status) => value(
    "select public.s15_staff_task_status('operations_staff',$1,$2,$3,$4,$5,true)",
    [agency,task.id,status,task.revision,task.version]);
  await actor(subjects.ayman,'authenticated');
  const assigned = await opsPage('ayman');
  assert.equal(assigned.state,'available');
  assert.deepEqual(assigned.rows.map(task=>task.id),[String(foreign)]);
  const [task] = assigned.rows;
  assert.equal(task.canEdit,true);
  await assert.rejects(opsPage('srp'),denied);
  await assert.rejects(opsStatus('ayman',{...task,id:own},'completed'),denied);
  const due = new Date(Date.now()+2*86400000).toISOString();
  const rescheduled = await value(
    "select public.s15_staff_task_followup('operations_staff','ayman',$1,$2,$3,$4,true)",
    [task.id,due,task.revision,task.version]);
  assert.equal(Date.parse(rescheduled.due),Date.parse(due));
  const [rescheduledTask] = (await opsPage('ayman')).rows;
  assert.notEqual(rescheduledTask.revision,task.revision);
  assert.equal(Date.parse(rescheduledTask.followUpAt),Date.parse(due));
  await assert.rejects(opsStatus('ayman',task,'completed'), error=>error.code==='40001');
  assert.equal((await opsStatus('ayman',rescheduledTask,'completed')).status,'completed');
  const [completed] = (await opsPage('ayman')).rows;
  assert.equal(completed.status,'completed');
  assert.equal(completed.followUpAt??null,null);
  await actor(subjects.alislah,'authenticated');
  assert.equal((await opsGrant('srp',['staff.task.view','staff.task.edit'])).ok,true);
  await actor(subjects.ayman,'authenticated');
  assert.equal((await opsPage('srp')).state,'unavailable');
  await assert.rejects(opsStatus('srp',updated,'completed'),denied);
  await actor();
  assert.equal(await value(`select count(*)::int from lead_routing.audit where conversation=$1 and agency='ayman'
    and actor=$2 and decision='inquiry_completed'`,[foreign,subjects.ayman]),1);
  assert.equal(await value('select status from lead_routing.marketplace_inquiry_work where conversation=$1',[own]),'waiting_customer');
  const reverse = await read('scripts/sprint19-native/rollback.sql');
  await assert.rejects(db.exec(reverse), error => error.code === '55000' && error.message.includes('dependent Sprint'));
  await db.exec('rollback');
  await actor(subjects.srp,'authenticated');
  assert.equal((await page('srp')).rows[0].status,'waiting_customer');
});
