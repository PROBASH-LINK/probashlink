import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';

const source = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');
const migration = 'supabase/migrations/20261123190837_sprint11_access_control.sql';
const master = randomUUID();
const central = randomUUID();
const outsider = randomUUID();
const other = randomUUID();
const managerOrg = randomUUID();
const globalMaster = randomUUID();
const legacyDelegate = randomUUID();
const users = [master, central, outsider, other, globalMaster, legacyDelegate];
const sessions = new Map(users.map(user => [user, randomUUID()]));
const permissionDenied = error => error.code === '42501';

async function seed(db) {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema app_private; create schema lead_routing;
    grant usage on schema auth, app_private to anon, authenticated, service_role;
    create table lead_routing.agency(id text primary key, approved boolean not null default true);
    create table lead_routing.master_read_control(organization_id uuid primary key);
    insert into lead_routing.agency(id) select 'fixture-' || i from generate_series(1,120) i;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz default now(),
      confirmed_at timestamptz default now(), banned_until timestamptz, deleted_at timestamptz,
      is_anonymous boolean not null default false);
    create table app_private.fixture_employee_hold(user_id uuid primary key);
    create function app_private.employee_account_ready(subject uuid) returns boolean language sql stable as $$
      select not exists(select from app_private.fixture_employee_hold where user_id=subject)
    $$;
    create table auth.sessions(id uuid primary key, user_id uuid references auth.users, not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims',true),'')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create function public.app_employee_onboarding_status() returns text language sql stable as $$
      select case when app_private.employee_account_ready(auth.uid()) then 'ready' else 'blocked' end
    $$;
    create table public.app_organizations(id uuid primary key, active boolean not null);
    create table public.staff_list(id bigint primary key, role text, username text);
    create table public.app_memberships(user_id uuid, organization_id uuid, active boolean, verified_at timestamptz,
      verified_by uuid, portal text, permissions text[], legacy_table text, legacy_id text);
    create table app_private.employee_deletions(company text, staff_id bigint);
    create table app_private.employee_transfers(company text, staff_id bigint);
    create table app_private.master_grants(user_id uuid, organization_id uuid, staff_id bigint,
      active boolean, revoked_at timestamptz, expires_at timestamptz, capability text);
  `);
  // Exercise the reviewed Master identity SQL, including its verified legacy membership.
  const original = await source('supabase/migrations/202611180001_master_delegation.sql');
  const identity = original.match(/CREATE FUNCTION app_private\.master_identity\([\s\S]*?\$master_identity\$;/);
  assert.ok(identity, 'reviewed Master authority source');
  await db.exec(identity[0]);
  await db.exec(await source('supabase/reviewed-auth/official-meta-inbox/staging/session-fixture.sql'));

  for (const user of users) {
    await db.query('insert into auth.users(id) values ($1)', [user]);
    await db.query('insert into auth.sessions(id,user_id) values ($1,$2)', [sessions.get(user), user]);
  }
  await db.query('insert into public.app_organizations values ($1,true)', [managerOrg]);
  await db.query('insert into lead_routing.master_read_control values ($1)', [managerOrg]);
  await db.exec("insert into public.staff_list values (7,'Admin','fixture-owner'),(8,'Admin','fixture-legacy-admin')");
  await db.query(`insert into public.app_memberships values
    ($1,$3,true,now(),null,'management',array['portal.management'],'staff_list','7'),
    ($2,$3,true,now(),null,'management',array['portal.management'],'staff_list','8')`, [master, outsider, managerOrg]);
  const unrelatedOrg = randomUUID();
  await db.query('insert into public.app_organizations values ($1,true)', [unrelatedOrg]);
  await db.query(`insert into public.app_memberships values
    ($1,$2,true,now(),null,'management',array['portal.management'],'staff_list','7')`, [other, unrelatedOrg]);
  await db.exec("insert into public.staff_list values (9,'Admin','fixture-legacy-master')");
  await db.query(`insert into public.app_memberships values
    ($1,$2,true,now(),$3,'management',array['portal.management'],'staff_list','9')`, [legacyDelegate, managerOrg, master]);
  await db.query(`insert into app_private.master_grants values
    ($1,$2,9,true,null,null,'full_master')`, [legacyDelegate, managerOrg]);
  await db.exec(await source(migration));
}

async function authenticate(db, user, extra = {}) {
  await db.query('set role authenticated');
  const claims = { sub: user, session_id: sessions.get(user), aal: 'aal2', role: 'authenticated', ...extra };
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify(claims)]);
}

async function context(db) {
  return (await db.query('select public.s11_access_context() as data')).rows[0].data;
}

async function assign(db, user, agency, options = {}) {
  const { role = 'central_admin', state = 'active', permissions = ['agency.view'], expires = null, confirmed = true } = options;
  const result = await db.query('select public.s11_set_agency_grant($1,$2,$3,$4,$5,$6,$7) as data',
    [user, role, agency, state, permissions, expires, confirmed]);
  return result.rows[0].data;
}

const agency = number => 'fixture-' + number;
const agencies = context => context.grants.map(grant => grant.agencyId).sort();
async function count(db, sql, args = []) {
  return (await db.query('select count(*)::int as n ' + sql, args)).rows[0].n;
}

test('Sprint 11 authorization database contracts', async t => {
  const db = new PGlite();
  try {
    await seed(db);

    await t.test('120 agencies, verified platform Master and unmapped legacy administrator', async () => {
      assert.equal(await count(db, 'from lead_routing.agency'), 120);
      await authenticate(db, master);
      assert.equal((await context(db)).master, true);
      await authenticate(db, outsider, { user_role: 'master_admin', agency_id: agency(120) });
      assert.equal((await context(db)).master, false);
      assert.deepEqual(agencies(await context(db)), []);
      assert.equal((await assign(db, central, agency(120))).code, 'FORBIDDEN');
      await authenticate(db, other);
      assert.equal((await context(db)).master, false, 'same legacy staff ID in a different organization');
    });

    await t.test('explicit platform Master is independent of agency memberships and cannot mint another Master', async () => {
      const setMaster = (target, state, expires = state === 'active' ? new Date(Date.now()+86400000) : null, confirmed = true) => db.query(
        'select public.s11_set_platform_master($1,$2,$3,$4) as data', [target, state, expires, confirmed]
      ).then(result => result.rows[0].data);
      await db.query('reset role');
      assert.equal(await count(db, 'from public.app_memberships where user_id=$1', [globalMaster]), 0);
      await authenticate(db, master);
      assert.equal((await setMaster(globalMaster, 'active', null, false)).ok, false);
      assert.equal((await setMaster(globalMaster, 'active')).code, 'OK');
      await authenticate(db, globalMaster);
      assert.equal((await context(db)).master, true);
      assert.deepEqual(agencies(await context(db)), []);
      assert.equal((await setMaster(other, 'active')).code, 'FORBIDDEN');
      await authenticate(db, master);
      assert.equal((await setMaster(globalMaster, 'revoked')).code, 'OK');
      await authenticate(db, globalMaster);
      assert.equal((await context(db)).master, false);
      await db.query('reset role');
      assert.ok(await count(db, "from app_private.s11_audit where target_user_id=$1 and actor_id=$2 and outcome='allowed'", [globalMaster, master]) >= 2);
    });

    await t.test('legacy Master authority cannot be removed through the separate platform grant', async () => {
      for (const target of [master, legacyDelegate]) {
        await authenticate(db, master);
        const [{ result }] = (await db.query(
          "select public.s11_set_platform_master($1,'revoked',null,true) as result", [target]
        )).rows;
        assert.deepEqual(result, { ok: false, code: 'LEGACY_MASTER_MANAGED' });
        await authenticate(db, target);
        assert.equal((await context(db)).master, true);
        await db.query('reset role');
        assert.equal(await count(db, "from app_private.s11_audit where target_user_id=$1 and action='platform_master.revoked'", [target]), 0);
      }
    });

    await t.test('an unverified second active mapping of canonical staff 7 blocks legacy owner authority', async () => {
      await db.query('reset role');
      await db.query('begin');
      try {
        await db.query(`insert into public.app_memberships values
          ($1,$2,true,null,null,'management',array['portal.management'],'staff_list','7')`, [outsider, managerOrg]);
        for (const actor of [master, outsider]) {
          await authenticate(db, actor);
          assert.equal((await context(db)).master, false);
          assert.equal((await assign(db, central, agency(1))).code, 'FORBIDDEN');
          const [{ result }] = (await db.query(
            "select public.s11_set_platform_master($1,'active',null,true) as result", [globalMaster]
          )).rows;
          assert.equal(result.code, 'FORBIDDEN');
        }
        await db.query('reset role');
        await db.query(`update public.app_memberships set active=false
          where organization_id=$1 and user_id=$2 and legacy_table='staff_list' and legacy_id='7'`, [managerOrg, outsider]);
        await authenticate(db, master);
        assert.equal((await context(db)).master, true);
        await authenticate(db, outsider);
        assert.equal((await context(db)).master, false);
      } finally {
        await db.query('rollback');
      }
    });

    await t.test('zero through three agencies, duplicate idempotence, independent permissions and rejection of a fourth', async () => {
      await authenticate(db, master);
      assert.equal((await assign(db, central, null, { permissions: [] })).code, 'OK');
      for (let number = 0; number <= 3; number++) {
        await authenticate(db, central);
        const view = await context(db);
        assert.deepEqual(agencies(view), Array.from({ length: number }, (_, i) => agency(i + 1)));
        assert.ok(view.roles.includes('central_admin'));
        if (number < 3) {
          await authenticate(db, master);
          const permissions = number === 1 ? ['passport.view'] : ['agency.view'];
          assert.equal((await assign(db, central, agency(number + 1), { permissions })).code, 'OK');
          assert.equal((await assign(db, central, agency(number + 1), { permissions })).code, 'OK');
        }
      }
      const grants = (await context(db)).grants;
      assert.deepEqual(grants.find(grant => grant.agencyId === agency(2)).permissions, ['passport.view']);
      await authenticate(db, master);
      assert.equal((await assign(db, central, agency(4))).code, 'AGENCY_LIMIT');
    });

    await t.test('permission updates, suspension, expiry, revocation and retry are reflected at the next check', async () => {
      await authenticate(db, master);
      assert.equal((await assign(db, central, agency(1), { permissions: ['passport.view'] })).code, 'OK');
      assert.equal((await assign(db, central, agency(2), { state: 'suspended', permissions: [] })).code, 'OK');
      assert.equal((await assign(db, central, agency(3), { state: 'revoked', permissions: [] })).code, 'OK');
      assert.equal((await assign(db, central, agency(3), { state: 'revoked', permissions: [] })).code, 'OK');
      const [{ deadline }] = (await db.query("select now()+interval '0.5 seconds' as deadline")).rows;
      assert.equal((await assign(db, central, agency(120), { expires: deadline })).code, 'OK');
      await new Promise(resolve => setTimeout(resolve, 600));
      await authenticate(db, central);
      const view = await context(db);
      assert.deepEqual(agencies(view), [agency(1)]);
      assert.deepEqual(view.grants[0].permissions, ['passport.view']);
      assert.equal((await assign(db, other, agency(9))).code, 'FORBIDDEN');
      await authenticate(db, master);
      assert.equal((await assign(db, central, agency(1), { state: 'revoked', confirmed: false })).code, 'CONFIRMATION_REQUIRED');
      assert.equal((await assign(db, central, null, { state: 'revoked', permissions: [] })).code, 'OK');
      await authenticate(db, central);
      assert.deepEqual(agencies(await context(db)), []);
    });

    await t.test('role ceilings, single-agency scope, and explicitly independent grants', async () => {
      await authenticate(db, master);
      for (const [role, allowed, denied] of [
        ['finance_staff','finance.receipt.view','passport.edit'],
        ['operations_staff','passport.view','finance.payment.approve'],
        ['team_leader','staff.task.assign','passport.edit'],
        ['marketing_staff','lead.view','document.view'],
        ['agency_admin','report.view','platform.configure'],
      ]) {
        assert.equal((await assign(db, outsider, agency(1), { role, permissions: [allowed] })).code, 'OK');
        assert.equal((await assign(db, outsider, agency(1), { role, permissions: [denied] })).code, 'INVALID_GRANT');
      }
      assert.equal((await assign(db, outsider, agency(2), { role: 'agency_admin', permissions: ['agency.view'] })).code, 'AGENCY_LIMIT');
      await authenticate(db, outsider);
      const view = await context(db);
      assert.equal(view.grants.length, 5);
      assert.ok(view.grants.every(grant => grant.agencyId === agency(1) && grant.permissions.length === 1));
      assert.equal(view.master, false);
      await db.query('reset role');
      await db.query('update lead_routing.agency set approved=false where id=$1', [agency(1)]);
      await authenticate(db, outsider);
      assert.deepEqual((await context(db)).grants, view.grants, 'routing paused for new leads');
      await authenticate(db, master);
      const finance = { role: 'finance_staff', permissions: ['finance.receipt.view'] };
      assert.equal((await assign(db, central, agency(1), finance)).code, 'OK');
      await authenticate(db, central);
      assert.deepEqual((await context(db)).grants, [{ role: 'finance_staff', agencyId: agency(1), permissions: finance.permissions }]);
      await authenticate(db, master);
      assert.equal((await assign(db, central, agency(1), { ...finance, state: 'revoked' })).code, 'OK');
      await authenticate(db, central);
      assert.deepEqual(agencies(await context(db)), [], 'finance grant explicitly revoked');
      await db.query('reset role');
      await db.query('update lead_routing.agency set approved=true where id=$1', [agency(1)]);
      await authenticate(db, central);
      assert.deepEqual(agencies(await context(db)), [], 'resuming lead routing cannot restore access');
    });

    await t.test('sensitive decisions must be emitted by a trusted writer and share its transaction', async () => {
      const target = '517';
      const decision = (action, key) => db.query('select app_private.s11_record_decision($1,$2,$3,$4)',
        [action, key, agency(1), target]);
      await authenticate(db, master);
      await assert.rejects(decision('approval.approved', 'finance.payment.approve'), permissionDenied);
      await db.query('reset role');
      await db.query('begin');
      await decision('approval.approved', 'finance.payment.approve');
      await db.query('rollback');
      assert.equal(await count(db, 'from app_private.s11_audit where target_id=$1', [target]), 0);
      await decision('approval.rejected', 'finance.payment.reject');
      await decision('access.denied', 'document.view');
      await assert.rejects(decision('approval.approved', 'document.view'), permissionDenied);
      const rows = (await db.query(`select actor_id,agency_id,action,permission_key,outcome
        from app_private.s11_audit where target_id=$1 order by id`, [target])).rows;
      assert.deepEqual(rows, [
        { actor_id: master, agency_id: agency(1), action: 'approval.rejected', permission_key: 'finance.payment.reject', outcome: 'allowed' },
        { actor_id: master, agency_id: agency(1), action: 'access.denied', permission_key: 'document.view', outcome: 'denied' },
      ]);
    });

    await t.test('revoked and expired Auth sessions and a suspended identity lose access on their next request', async () => {
      const expectClosed = async () => {
        await assert.rejects(context(db), error => error.code === '28000' && error.message === 'AUTH_REQUIRED');
        assert.equal((await assign(db, other, agency(99))).code, 'AUTH_REQUIRED');
      };
      await db.query('reset role');
      await db.query('insert into app_private.fixture_employee_hold values ($1)', [master]);
      await authenticate(db, master);
      await expectClosed();
      await db.query('reset role');
      await db.query('delete from app_private.fixture_employee_hold where user_id=$1', [master]);
      await authenticate(db, master, { session_id: sessions.get(outsider) });
      await expectClosed();
      await db.query('reset role');
      await db.query("update auth.sessions set not_after=now()-interval '1 day' where id=$1", [sessions.get(master)]);
      await authenticate(db, master);
      await expectClosed();
      await db.query('reset role');
      await db.query('update auth.sessions set not_after=null where id=$1', [sessions.get(master)]);
      await db.query("update auth.users set banned_until=now()+interval '1 day' where id=$1", [master]);
      await authenticate(db, master);
      await expectClosed();
      await db.query('reset role');
      await db.query('update auth.users set banned_until=null where id=$1', [master]);
      await db.query('delete from auth.sessions where id=$1', [sessions.get(master)]);
      await authenticate(db, master);
      await expectClosed();
    });

    await t.test('audit attribution, permission and outcome evidence are private and immutable to application roles', async () => {
      await db.query('reset role');
      const history = (await db.query(`select actor_id, action, target_user_id, agency_id, target_role, occurred_at,
        permissions_before, permissions_after, outcome from app_private.s11_audit`)).rows;
      assert.ok(history.some(row => row.actor_id === outsider && row.outcome === 'denied'));
      const changes = history.filter(row => row.target_user_id === central && row.actor_id === master && row.outcome === 'allowed');
      assert.ok(changes.some(row => row.agency_id === agency(1) && row.target_role === 'central_admin'
        && row.permissions_before?.includes('agency.view') && row.permissions_after?.includes('passport.view')));
      assert.ok(changes.every(row => row.occurred_at && row.action));
      for (const role of ['anon', 'authenticated', 'service_role']) {
        await db.query('set role ' + role);
        for (const sql of ['select * from app_private.s11_platform_masters', 'delete from app_private.s11_platform_masters',
          'select * from app_private.s11_agency_grants', 'delete from app_private.s11_agency_grants',
          'select * from app_private.s11_audit', 'delete from app_private.s11_audit', 'truncate app_private.s11_audit',
          "update app_private.s11_audit set outcome='allowed'", "insert into app_private.s11_audit(action) values ('fabricated')"]) {
          await assert.rejects(db.query(sql), permissionDenied);
        }
        if (role !== 'authenticated') await assert.rejects(db.query('select public.s11_access_context()'), permissionDenied);
        await db.query('reset role');
      }
      assert.equal(await count(db, 'from app_private.s11_audit'), history.length);
      // Isolate the row policies from the grants by allowing SELECT only for this rolled-back fixture check.
      await db.query('begin');
      await db.query('grant select on app_private.s11_platform_masters,app_private.s11_role_grants,app_private.s11_agency_grants,app_private.s11_audit to authenticated');
      await authenticate(db, outsider);
      for (const table of ['s11_platform_masters', 's11_role_grants', 's11_agency_grants', 's11_audit']) {
        assert.equal(await count(db, 'from app_private.' + table), 0);
      }
      await db.query('rollback');
    });
  } finally {
    await db.close();
  }
});

const pgBin = process.env.PROBASH_TEST_PG_BIN;
const pgClient = process.env.PROBASH_TEST_PG_CLIENT;
test('independent PostgreSQL sessions cannot race a fourth agency into the same Central role', {
  skip: !pgBin || !pgClient ? 'requires local PostgreSQL binaries and pg client' : false,
}, async () => {
  const { default: { Client } } = await import(pathToFileURL(pgClient).href);
  const directory = await mkdtemp('/tmp/s11-pg-');
  const data = join(directory, 'data');
  const socket = join(directory, 's');
  const pwFile = join(directory, 'password');
  const password = randomBytes(24).toString('hex');
  const clients = [];
  const run = (name, args) => promisify(execFile)(join(pgBin, name), args, {
    env: { PATH: '/usr/bin:/bin', LC_ALL: 'C', TZ: 'UTC' }, timeout: 60000,
  });
  const connect = async () => {
    const client = new Client({ host: socket, port: 34561, user: 'fixture', database: 'postgres', password });
    await client.connect();
    clients.push(client);
    return client;
  };
  let started = false;
  try {
    await mkdir(socket, { mode: 0o700 });
    await writeFile(pwFile, password + '\n', { mode: 0o600 });
    await run('initdb', ['-D', data, '-U', 'fixture', '--no-locale', '--encoding=UTF8',
      '--auth-host=reject', '--auth-local=scram-sha-256', '--pwfile=' + pwFile]);
    await rm(pwFile);
    await writeFile(join(data, 'postgresql.auto.conf'),
      `listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34561\nstatement_timeout='10s'\n`);
    await run('pg_ctl', ['-D', data, '-l', join(directory, 'server.log'), '-w', 'start']);
    started = true;
    const admin = await connect();
    await seed({ exec: sql => admin.query(sql), query: (...args) => admin.query(...args) });
    const workers = await Promise.all(Array.from({ length: 6 }, connect));
    await Promise.all(workers.map(client => authenticate(client, master)));
    const outcomes = await Promise.all(workers.map((client, i) => assign(client, central, agency(i + 1))));
    assert.equal(outcomes.filter(result => result.code === 'OK').length, 3);
    assert.equal(outcomes.filter(result => result.code === 'AGENCY_LIMIT').length, 3);
    const state = (await admin.query(`select count(*)::int as assignments, count(distinct central_slot)::int as slots
      from app_private.s11_agency_grants where user_id=$1 and role='central_admin' and state='active'`, [central])).rows;
    assert.deepEqual(state, [{ assignments: 3, slots: 3 }]);

    const duplicates = await Promise.all(workers.map(client => assign(client, other, agency(1))));
    assert.ok(duplicates.every(result => result.code === 'OK'));
    assert.equal(await count(admin, 'from app_private.s11_agency_grants where user_id=$1', [other]), 1);
    assert.equal(await count(admin, "from app_private.s11_audit where target_user_id=$1 and action='agency.assigned'", [other]), 1);
    assert.equal((await assign(workers[0], other, agency(2))).code, 'OK');

    const [writer, stale] = workers;
    await stale.query('begin isolation level repeatable read');
    await stale.query('select txid_current_snapshot()');
    assert.equal((await assign(writer, other, agency(3))).code, 'OK');
    try {
      const fourth = await assign(stale, other, agency(4));
      assert.equal(fourth.code, 'AGENCY_LIMIT');
    } catch (error) {
      assert.equal(error.code, '40001', 'stale snapshot must either refuse the write or serialize for retry');
    } finally {
      await stale.query('rollback');
    }
    assert.equal(await count(admin, 'from app_private.s11_agency_grants where user_id=$1', [other]), 3);
  } finally {
    try {
      await Promise.all(clients.map(client => client.end()));
      if (started) await run('pg_ctl', ['-D', data, '-w', '-m', 'fast', 'stop']);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});
