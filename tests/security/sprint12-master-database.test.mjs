import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { agencyId, centralId, delegateId, masterId, outsiderId, seedSprint12, signIn } from '../fixtures/sprint12-master.mjs';

const call = async (db, name, ...args) => {
  const placeholders = args.map((_, i) => '$' + (i + 1)).join(',');
  return (await db.query(`select public.${name}(${placeholders}) as data`, args)).rows[0].data;
};
const user = (db, id = centralId) => call(db, 's12_master_user', id);
const assign = (db, version, agency = agencyId, permissions = ['agency.view'], extra = {}) => call(db, 's12_set_user_grant',
  extra.subject ?? centralId, extra.role ?? 'central_admin', agency, extra.state ?? 'active', permissions,
  extra.expiry ?? null, version, extra.confirmed ?? true);
const setAccess = (db, state, version, confirmed = true) => call(db, 's12_set_agency_access', agencyId, state, version, confirmed);
const denied = error => error.code === '42501';
const rollback = await readFile(new URL('../../supabase/rollbacks/20261123193546_sprint12_master_dashboard.sql', import.meta.url), 'utf8');

test('Master dashboard SQL contracts on an isolated database', async t => {
  const db = new PGlite();
  try {
    await seedSprint12(db);
    await t.test('caller-bound reads, spoof resistance, and denied direct API mutations', async () => {
      await signIn(db, outsiderId);
      await db.query("select set_config('request.jwt.claims',(auth.jwt() || '{\"user_role\":\"master_admin\"}'::jsonb)::text,false)");
      for (const [method, args] of [['s12_master_agencies', ['',0,5]], ['s12_master_users',['',0,5]],
        ['s12_master_user',[centralId]], ['s12_master_overview',[]], ['s12_master_activity',[0,5]]]) {
        await assert.rejects(call(db, method, ...args), denied);
      }
      assert.equal((await assign(db, 'a'.repeat(64))).code, 'FORBIDDEN');
      assert.equal((await setAccess(db, 'active', '0')).code, 'FORBIDDEN');
      await assert.rejects(db.query('select app_private.s11_access_context()'), denied);
      await assert.rejects(db.query('select * from app_private.s12_agency_history'), denied);
      await signIn(db, masterId);
      assert.equal((await setAccess(db, 'active', '0', false)).code, 'CONFIRMATION_REQUIRED');
      assert.equal((await assign(db, (await user(db)).version, agencyId, [], { confirmed:false })).code, 'CONFIRMATION_REQUIRED');
    });
    await t.test('bounded directory, safe identity search, and inherited versus confirmed status', async () => {
      const overview = await call(db, 's12_master_overview');
      assert.equal(overview.agencies, 5);
      assert.equal(overview.inheritedAgencies, 5);
      assert.equal(overview.activeAgencies, 0);
      const result = await call(db, 's12_master_agencies','fixture',1,2);
      assert.equal(result.items.length, 2); assert.equal(result.total, 5);
      assert.ok(result.items.every(row => row.configured === false && row.version === '0'));
      assert.equal((await call(db,'s12_master_users','central@',0,5)).items[0].id, centralId);
      await assert.rejects(call(db, 's12_master_users','',0,101), error => error.code === '22023');
      await db.exec('reset role');
      await db.query("update auth.users set email=null,phone='15550104321',phone_confirmed_at=now() where id=$1", [outsiderId]);
      await signIn(db, masterId);
      for (const phone of ['+15550104321','15550104321']) {
        const match = await call(db,'s12_master_users',phone,0,5);
        assert.equal(match.items[0].label,'••••4321'); assert.equal(match.items[0].id,outsiderId);
        assert.equal((await user(db,outsiderId)).user.label,'••••4321');
        assert.doesNotMatch(JSON.stringify(match), /1555010/);
      }
      assert.equal((await call(db,'s12_master_users','55501043',0,5)).total,0);
      await db.exec('reset role');
      await db.query('update auth.users set phone_confirmed_at=null where id=$1',[outsiderId]);
      await signIn(db, masterId);
      assert.equal((await call(db,'s12_master_users','15550104321',0,5)).total,0);
    });
    await t.test('reviewed user versions reject stale edit; exact replay is idempotent', async () => {
      const initial = await user(db);
      assert.equal(initial.canManagePlatformMaster,true);
      assert.equal((await assign(db, initial.version)).code,'OK');
      const updated = await user(db);
      assert.notEqual(initial.version,updated.version);
      assert.deepEqual(updated.grants[0].permissions,['agency.view']);
      assert.equal(updated.grants[0].effective,true);
      const evidence = await call(db,'s12_master_activity',0,30);
      assert.equal((await assign(db,initial.version)).code,'OK');
      assert.equal((await call(db,'s12_master_activity',0,30)).total,evidence.total);
      assert.equal((await assign(db,initial.version,agencyId,['passport.view'])).code,'STALE_VERSION');
      assert.equal((await assign(db,updated.version,agencyId,['passport.view'])).code,'OK');
      const events = (await call(db,'s12_master_activity',0,30)).items;
      const edit = events.find(row => row.action==='permission.changed' && row.permissionsAfter.includes('passport.view'));
      assert.deepEqual(edit.permissionsBefore,['agency.view']); assert.equal(edit.actorId,masterId);
      assert.equal((await assign(db,(await user(db)).version,'srp')).code,'OK');
      assert.equal((await assign(db,(await user(db)).version,'ayman')).code,'OK');
      assert.equal((await assign(db,(await user(db)).version,'mahmuda')).code,'AGENCY_LIMIT');
      assert.equal((await user(db)).grants.length,3);
    });
    await t.test('suspension blocks the scoped session and both grant entry points; reactivation uses audited revisions', async () => {
      const before = await user(db);
      assert.equal((await setAccess(db,'suspended','0')).code,'OK');
      assert.equal((await setAccess(db,'suspended','0')).code,'OK');
      assert.equal((await setAccess(db,'active','0')).code,'STALE_VERSION');
      assert.equal((await user(db)).grants.find(g => g.agencyId===agencyId).effective,false);
      assert.notEqual(before.version,(await user(db)).version);
      assert.equal((await assign(db,(await user(db)).version)).code,'AGENCY_SUSPENDED');
      await assert.rejects(call(db,'s11_set_agency_grant',centralId,'central_admin',agencyId,'active',['agency.view'],null,true),denied);
      await signIn(db,centralId);
      const shares=(await call(db,'s11_access_context')).grants.map(g=>g.agencyId);
      assert.ok(!shares.includes(agencyId)); assert.ok(shares.includes('ayman'));
      await signIn(db,masterId);
      await db.exec('reset role');
      await assert.rejects(db.exec(rollback),/SUSPENDED_AGENCIES/); await db.exec('rollback');
      await signIn(db,masterId);
      assert.equal((await setAccess(db,'active','1')).code,'OK');
      const agency=(await call(db,'s12_master_agencies',agencyId,0,5)).items[0];
      assert.equal(agency.version,'2'); assert.equal(agency.configured,true);
      assert.equal(agency.receiving,false); assert.equal(agency.routingApproved,false); assert.equal(agency.published,false);
      assert.equal((await user(db)).grants.find(g=>g.agencyId===agencyId).effective,true);
      const events=(await call(db,'s12_master_activity',0,50)).items.filter(row=>row.action.startsWith('agency_access.'));
      assert.deepEqual(events.map(row=>row.action),['agency_access.activated','agency_access.suspended']);
    });
    await t.test('all seven roles, original owner restriction, expiration and legacy protection', async () => {
      for(const role of ['agency_admin','finance_staff','operations_staff','team_leader','marketing_staff']) {
        const details=await user(db,outsiderId);
        assert.equal((await assign(db,details.version,'srp',['staff.task.view'],{subject:outsiderId,role})).code,'OK');
      }
      assert.equal((await user(db,outsiderId)).roles.length,5);
      assert.equal((await assign(db,(await user(db,delegateId)).version,null,[],{subject:delegateId,role:'master_admin'})).code,'OK');
      await signIn(db,delegateId);
      assert.equal((await user(db)).canManagePlatformMaster,false);
      assert.equal((await assign(db,(await user(db,outsiderId)).version,null,[],{subject:outsiderId,role:'master_admin'})).code,'FORBIDDEN');
      await signIn(db,masterId);
      assert.equal((await assign(db,(await user(db,masterId)).version,null,[],{subject:masterId,role:'master_admin',state:'revoked'})).code,'LEGACY_MASTER_MANAGED');
      assert.equal((await assign(db,(await user(db,outsiderId)).version,'srp',[],{subject:outsiderId,role:'team_leader',state:'revoked'})).code,'OK');
      assert.equal((await user(db,outsiderId)).grants.find(g=>g.role==='team_leader').effective,false);
      await signIn(db,outsiderId); await assert.rejects(call(db,'s12_master_user',masterId),denied);
      await db.exec('reset role');
      await db.query(`insert into public.app_memberships select $1,organization_id,true,null,null,
        'management',array['portal.management'],'staff_list','7' from lead_routing.master_read_control`,[outsiderId]);
      await signIn(db,masterId); await assert.rejects(call(db,'s12_master_overview'),denied);
      await db.exec('reset role'); await db.query('delete from public.app_memberships where user_id=$1',[outsiderId]);
      await signIn(db,masterId);
      await db.exec('reset role');
      await db.query("update auth.sessions set not_after=now()-interval '1 hour' where user_id=$1",[outsiderId]);
      await signIn(db,outsiderId); await assert.rejects(call(db,'s12_master_overview'),error=>error.code==='28000');
    });
    await t.test('appending history is isolated and downgrade preserves evidence and original scope', async () => {
      await db.exec('reset role');
      await assert.rejects(db.exec('truncate app_private.s12_agency_history'), /APPEND_ONLY_AUDIT/);
      await db.exec('set role service_role');
      await assert.rejects(db.exec('select * from app_private.s12_agency_history'),denied);
      await assert.rejects(db.exec('select public.s12_master_users(\'\',0,10)'),denied);
      await db.exec('reset role'); await db.exec(rollback);
      assert.equal((await db.query('select count(*)::int n from app_private.s12_agency_history')).rows[0].n,2);
      await signIn(db,centralId);
      assert.ok((await call(db,'s11_access_context')).grants.some(g=>g.agencyId===agencyId));
      await assert.rejects(call(db,'s12_master_overview'),denied);
    });
  } finally { await db.close(); }
});

const bin = process.env.PROBASH_TEST_PG_BIN;
const driver = process.env.PROBASH_TEST_PG_CLIENT;
test('real concurrent Master writes protect the reviewed version, replay, and the legacy RPC boundary', {
  skip: !bin || !driver ? 'requires local PostgreSQL binaries and pg client' : false,
}, async () => {
  const { execFile } = await import('node:child_process');
  const { randomBytes } = await import('node:crypto');
  const { mkdtemp, mkdir, rm, writeFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { promisify } = await import('node:util');
  const { pathToFileURL } = await import('node:url');
  const { default: { Client } } = await import(pathToFileURL(driver).href);
  const dir = await mkdtemp('/tmp/s12-test-pg-');
  const data = join(dir,'data'), socket = join(dir,'s'), passwordFile = join(dir,'pw');
  const password = randomBytes(24).toString('hex');
  const run = (name,args) => promisify(execFile)(join(bin,name),args,{ env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'}, timeout:60000 });
  const clients=[];
  let started=false;
  try {
    await mkdir(socket,{mode:0o700}); await writeFile(passwordFile,password+'\n',{mode:0o600});
    await run('initdb',['-D',data,'-U','fixture','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+passwordFile]);
    await rm(passwordFile);
    await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34562\nstatement_timeout='10s'\n`);
    await run('pg_ctl',['-D',data,'-l',join(dir,'log'),'-w','start']); started=true;
    for(let i=0;i<3;i++) {
      const client=new Client({host:socket,port:34562,user:'fixture',database:'postgres',password});
      await client.connect(); clients.push(client);
    }
    const [admin,a,b]=clients;
    await seedSprint12({exec:sql=>admin.query(sql),query:(...args)=>admin.query(...args)});
    await Promise.all([signIn(a,masterId),signIn(b,masterId)]);
    const initial=(await user(a)).version;
    const results=await Promise.all([assign(a,initial,agencyId),assign(b,initial,'srp')]);
    assert.deepEqual(results.map(r=>r.code).sort(),['OK','STALE_VERSION']);
    const before=(await user(a)).version;
    const duplicates=await Promise.all([a,b].map(c=>assign(c,before,'mahmuda')));
    assert.ok(duplicates.every(r=>r.code==='OK'));
    const actual=(await user(a)).grants.map(g=>g.agencyId);
    assert.equal(actual.length,2); assert.ok(actual.includes('mahmuda'));
    const awaiting=(await user(a)).version;
    await b.query('begin isolation level repeatable read'); await b.query('select txid_current_snapshot()');
    await call(a,'s11_set_agency_grant',centralId,'central_admin','ayman','active',['agency.view'],null,true);
    try {
      await assert.rejects(assign(b,awaiting,'mahmuda',['passport.view']),error=>error.code==='40001');
    } finally { await b.query('rollback'); }
    assert.deepEqual((await user(a)).grants.find(g=>g.agencyId==='mahmuda').permissions,['agency.view']);
  } finally {
    try { await Promise.all(clients.map(c=>c.end())); if(started) await run('pg_ctl',['-D',data,'-w','-m','fast','stop']); }
    finally { await rm(dir,{recursive:true,force:true}); }
  }
});
