import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { earlyNativeDatabase } from '../lead-routing/early-native-database.mjs';
import { centralDefaultDatabase } from '../lead-routing/central-default-fixture.mjs';
import { centralActorId } from '../fixtures/sprint13-central.mjs';
import { agencyAdminId, masterId, seedSprint14, signInAgency } from '../fixtures/sprint14-agency.mjs';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
const forward = await read('scripts/sprint19-native-roster/forward.sql');
const rollback = await read('scripts/sprint19-native-roster/rollback.sql');
const original = await read('supabase/migrations/20261121006000_phase4_inquiry_facts.sql');
const historical = original.match(/create view lead_routing\.phase4_staff_roster[\s\S]*?;/)[0];
const source = historical.replace('phase4_staff_roster', 'recorded_report_staff_roster');
const target = 'lead_routing.phase4_staff_roster';
const recorded = 'lead_routing.recorded_report_staff_roster';
const value = async (db, sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
async function refused(db, sql, code = '55000') {
  await assert.rejects(db.exec(sql), (e) => e.code === code);
  await db.exec('rollback');
}

test('native PG17 roster has the Central fingerprint, preserves source and labels, and refuses grants, drift and unknown dependencies', async (t) => {
  const { db, close, subjects } = await centralDefaultDatabase();
  t.after(close);
  await refused(db, forward);
  await db.exec(source);
  assert.equal(
    await value(db, `select md5(pg_get_viewdef($1::regclass))`, [recorded]),
    'da0fceeb8742df4559f1f80c06975c67',
  );
  for (const [agency, label] of [
    ['srp', 'Synthetic SRP'],
    ['ayman', 'Synthetic Ayman'],
  ]) {
    await db.query(`update ${agency}.staff_list set name=$1 where id=107`, [label]);
    await db.query(
      `insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,central_directory_member)
      values($1,'107',107,$2,'Staff',true,true) on conflict (agency,id) do update
      set auth_user_id=excluded.auth_user_id,staff_role='Staff',active=true,central_directory_member=true`,
      [agency, subjects[agency]],
    );
  }
  const directory = (relation) =>
    db.query(`select agency,staff,staff_name from ${relation} order by agency,staff`);
  const originalRows = (await directory(recorded)).rows;
  for (const [agency, label] of [
    ['srp', 'Synthetic SRP'],
    ['ayman', 'Synthetic Ayman'],
  ]) {
    assert.deepEqual(
      originalRows.find((row) => row.agency === agency && row.staff === '107'),
      { agency, staff: '107', staff_name: label },
    );
  }
  await db.exec(`create view ${target} with(security_invoker=true) as select * from ${recorded}`);
  await refused(db, forward);
  await refused(db, rollback);
  await db.exec(`drop view ${target}`);
  await db.exec(`grant select(staff_name) on ${recorded} to authenticated`);
  await refused(db, forward);
  await db.exec(`revoke select(staff_name) on ${recorded} from authenticated`);
  await db.exec(`alter view ${recorded} set(security_invoker=false)`);
  await refused(db, forward);
  await db.exec(`alter view ${recorded} set(security_invoker=true)`);
  await db.exec(`create or replace view ${recorded} with(security_invoker=true) as
    select 'changed'::text as agency,'changed'::text as staff,'changed'::text as staff_name`);
  await refused(db, forward);
  await db.exec(source.replace('create view', 'create or replace view'));
  await db.exec(
    'create role roster_default_grantee; alter default privileges in schema lead_routing grant select on tables to roster_default_grantee',
  );
  await refused(db, forward);
  assert.equal(await value(db, 'select to_regclass($1) is null', [target]), true);
  await db.exec(
    'alter default privileges in schema lead_routing revoke select on tables from roster_default_grantee',
  );
  await db.exec(forward);
  const originalId = await value(db, 'select $1::regclass::oid', [target]);
  assert.deepEqual((await directory(target)).rows, originalRows);
  await db.exec(forward);
  assert.equal(await value(db, 'select $1::regclass::oid', [target]), originalId);
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.equal(
      await value(
        db,
        "select has_any_column_privilege($1,$2,'SELECT,INSERT,UPDATE,REFERENCES') or has_table_privilege($1,$2,'DELETE')",
        [role, target],
      ),
      false,
    );
    await db.exec(`set role ${role}`);
    await assert.rejects(directory(target), (e) => e.code === '42501');
    await db.exec('reset role');
  }
  await db.exec(`create view lead_routing.test_roster_dep as select staff from ${target}`);
  await refused(db, rollback, '2BP01');
  await db.exec('drop view lead_routing.test_roster_dep');
  await db.exec(
    `create function public.fixture_requires_roster() returns int language plpgsql as $$begin return (select count(*) from ${target}); end$$`,
  );
  await refused(db, rollback);
  await db.exec('drop function public.fixture_requires_roster()');
  await db.exec(`grant select on ${target} to service_role`);
  await refused(db, forward);
  await refused(db, rollback);
  await db.exec(`revoke select on ${target} from service_role`);
  await db.exec(rollback);
  await db.exec(rollback);
  assert.equal(await value(db, 'select to_regclass($1) is null', [target]), true);
  assert.deepEqual((await directory(recorded)).rows, originalRows);
});

test('Sprint 13 Central and Sprint 14 Agency RPCs keep existing signed scopes and numeric fallback', async (t) => {
  const fixture = await earlyNativeDatabase({ baseOnly: true, encoding: 'UTF8' });
  let dbClient;
  t.after(async () => {
    try {
      await dbClient?.end();
    } finally {
      await fixture.close();
    }
  });
  await fixture.db.exec('create database roster_dashboard');
  const templateClient = await fixture.db.connect();
  const { user, host, port, password } = templateClient.connectionParameters;
  dbClient = new templateClient.constructor({
    user,
    host,
    port,
    password,
    database: 'roster_dashboard',
  });
  await templateClient.end();
  await dbClient.connect();
  // Roles belong to the fixture cluster, while all Sprint schemas and objects belong to this fresh database.
  const db = { exec: (sql) => dbClient.query(sql), query: (sql, args) => dbClient.query(sql, args) };
  await seedSprint14({
    ...db,
    exec: (sql) =>
      db.exec(
        sql.replace(
          'create role anon; create role authenticated; create role service_role bypassrls;',
          '',
        ),
      ),
  });
  // Preserve the exact native roster expression. This second fixture supplies only the verified directory input shape.
  await db.exec(`reset role; alter table ${target} rename to fixture_roster_names;
    insert into lead_routing.fixture_roster_names values ('mahmuda','1','Synthetic other tenant');
    alter table lead_routing.staff add column staff_role text default 'Staff';
    create function lead_routing.marketplace_directory_staff() returns table(agency text, staff text, subject uuid) language sql as
      'select s.agency,s.id,s.auth_user_id from lead_routing.staff s';
    create view lead_routing.staff_identity_duty_setup as select agency,staff as id,jsonb_build_object('name',staff_name) as config
      from lead_routing.fixture_roster_names; ${source}`);
  await db.exec(forward);
  const check = async (expected) => {
    await signInAgency(db, centralActorId);
    const section = (agency) =>
      value(db, "select public.s13_central_section($1,'staff','','',0,20)", [agency]);
    const rows = (await section('alislah')).rows;
    assert.equal(rows.find((row) => row.id === '1').label, expected);
    assert.equal(rows.find((row) => row.id === '2').label, 'রাউটিং কর্মী #2');
    await assert.rejects(section('mahmuda'), (e) => e.code === '42501');
    await signInAgency(db, agencyAdminId);
    const member = (agency) => value(db, 'select public.s14_agency_staff_member($1,1)', [agency]);
    assert.equal((await member('alislah')).label, expected);
    await assert.rejects(member('mahmuda'), (e) => e.code === '42501');
    await db.exec('reset role');
  };
  await signInAgency(db, masterId);
  for (const [subject, role] of [
    [centralActorId, 'central_admin'],
    [agencyAdminId, 'agency_admin'],
  ]) {
    assert.equal(
      (
        await value(
          db,
          "select public.s11_set_agency_grant($1,$2,'alislah','active',array['staff.view'],null,true)",
          [subject, role],
        )
      ).ok,
      true,
    );
  }
  await check('Fixture Staff One');
  await db.exec(rollback);
  await check('রাউটিং কর্মী #1');
});
