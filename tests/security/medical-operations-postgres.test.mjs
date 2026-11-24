import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

const sql = await readFile(new URL('../../docs/medical/operations-proposal.sql', import.meta.url), 'utf8');
const ns = 'medical_ops_review',
  src = 'medical_ops_source';
const adapters = `
  create role anon; create role authenticated; create role service_role; create role medical_ops_fixture_worker;
  create schema auth; create function auth.uid() returns uuid language sql stable as
    $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create schema medical_ops_source; create schema medical_finance_source;
  create table medical_finance_source.order_authority(order_id text primary key,org uuid not null,sector text not null,
    customer uuid not null,active_partner uuid, unique(order_id,org,sector));
  create table medical_ops_source.actor(org uuid,sector text,subject uuid,role text not null,primary_manager boolean not null,
    expires_at timestamptz not null,primary key(org,sector,subject));
  create unique index medical_primary on medical_ops_source.actor(org,sector) where role='manager' and primary_manager;
  create table medical_ops_source.backup_decision(org uuid,sector text,id uuid,issuer uuid not null,subject uuid not null,scope text not null,
    starts_at timestamptz not null,ends_at timestamptz not null,verified boolean not null,primary key(org,sector,id));
  create table medical_ops_source.signal(org uuid,sector text,id uuid,occurrence uuid not null,record_ref uuid not null,order_id text,
    domain text not null,category text not null,level smallint not null,observed_at timestamptz not null,due_at timestamptz,
    complainant uuid,confirmation_required boolean not null,verified boolean not null,primary key(org,sector,id),unique(org,sector,occurrence));
  create table medical_ops_source.resolution(org uuid,sector text,id uuid,source_id uuid not null,observed_at timestamptz not null,
    verified boolean not null,proves_recovery boolean not null,primary key(org,sector,id));
  create table medical_ops_source.confirmation(org uuid,sector text,id uuid,source_id uuid not null,resolution_id uuid not null,
    subject uuid not null,confirmed_at timestamptz not null,verified boolean not null,primary key(org,sector,id));
`;

test(
  'Sprint 29 scoped Medical operations on an isolated PostgreSQL cluster',
  {
    skip: !medicalPostgresConfigured && 'Requires local PostgreSQL binaries and pg client',
  },
  async (t) =>
    withMedicalPostgres(8, async ([db, m, m2, master, b, alt, worker, worker2]) => {
      const org = uuid(),
        otherOrg = uuid(),
        manager = uuid(),
        owner = uuid(),
        backup = uuid(),
        customer = uuid(),
        partner = uuid();
      const foreignManager = uuid(),
        supplemental = uuid(),
        order = 'MED-' + uuid(),
        foreignOrder = 'MED-' + uuid();
      const one = async (c, q, p = []) => Object.values((await c.query(q, p)).rows[0])[0];
      const rejects = (query, ...codes) => assert.rejects(query, (e) => codes.includes(e.code));
      async function as(c, sub) {
        await c.query('set role authenticated');
        await c.query("select set_config('request.jwt.claim.sub',$1,false)", [sub]);
      }
      async function identity(sub, role, organization = org, sector = 'medical', primary = false) {
        await db.query(
          `insert into ${src}.actor values($1,$2,$3,$4,$5,clock_timestamp()+interval '3 hours')`,
          [organization, sector, sub, role, primary],
        );
      }
      async function signal(
        category,
        level,
        {
          organization = org,
          sector = 'medical',
          verified = true,
          orderId = null,
          complainant = null,
          requires = false,
        } = {},
      ) {
        const id = uuid();
        await db.query(
          `insert into ${src}.signal values($1,$2,$3,$4,$5,$6,$7,$8,$9,clock_timestamp()-interval '1 minute',null,$10,$11,$12)`,
          [
            organization,
            sector,
            id,
            uuid(),
            uuid(),
            orderId,
            level === 1 ? 'work' : 'exceptions',
            category,
            level,
            complainant,
            requires,
            verified,
          ],
        );
        return id;
      }
      async function proof(
        source,
        {
          organization = org,
          sector = 'medical',
          same = false,
          good = true,
          verified = true,
          old = false,
        } = {},
      ) {
        const id = same ? source : uuid();
        await db.query(
          `insert into ${src}.resolution values($1,$2,$3,$4,clock_timestamp()+$5::interval,$6,$7)`,
          [organization, sector, id, source, old ? '-1 day' : '0 seconds', verified, good],
        );
        return id;
      }
      async function consent(source, resolution, subject = customer, verified = true) {
        const id = uuid();
        await db.query(
          `insert into ${src}.confirmation values($1,'medical',$2,$3,$4,$5,clock_timestamp(),$6)`,
          [org, id, source, resolution, subject, verified],
        );
        return id;
      }
      async function backupProof(
        scope,
        { actor = backup, until = '1 hour', from = '-1 minute', verified = true } = {},
      ) {
        const id = uuid();
        await db.query(
          `insert into ${src}.backup_decision values($1,'medical',$2,$3,$4,$5,clock_timestamp()+$6::interval,clock_timestamp()+$7::interval,$8)`,
          [org, id, owner, actor, scope, from, until, verified],
        );
        return id;
      }
      const delegate = (c, id) => one(c, `select ${ns}.delegate($1,$2)`, [org, id]);
      const revoke = (c, id) => one(c, `select ${ns}.revoke_delegation($1,$2)`, [org, id]);
      const admit = (c, id, organization = org) => one(c, `select ${ns}.admit($1,$2)`, [organization, id]);
      const cmd = (c, id, act, { k = uuid(), e = null, confirmation = null, organization = org } = {}) =>
        one(c, `select ${ns}.action($1,$2,$3,$4,$5,$6)`, [organization, id, k, act, e, confirmation]);
      const auto = (c, id, e) => one(c, `select ${ns}.routine($1,$2,$3)`, [org, id, e]);
      const count = (c, table) => one(c, `select count(*)::int from ${ns}.${table}`);
      const history = (id, what) =>
        one(db, `select count(*)::int from ${ns}.audit where entity=$1 and action=$2`, [id, what]);
      const propose = (c, value, base = 0, family = 'deadline_minutes') =>
        one(c, `select ${ns}.propose($1,$2,$3,$4,'operational_review')`, [org, family, value, base]);

      await db.query(adapters);
      await db.query(sql);
      await db.query(
        "insert into medical_finance_source.order_authority values($1,$2,'medical',$3,$4),($5,$6,'medical',$3,$4)",
        [order, org, customer, partner, foreignOrder, otherOrg],
      );
      await identity(manager, 'manager', org, 'medical', true);
      await identity(owner, 'master');
      await identity(backup, 'backup');
      await identity(supplemental, 'manager');
      await identity(customer, 'customer');
      await identity(partner, 'partner');
      await identity(foreignManager, 'manager', otherOrg, 'medical', true);
      await identity(foreignManager, 'master', org, 'recruiting');
      await Promise.all([
        as(m, manager),
        as(m2, manager),
        as(master, owner),
        as(b, backup),
        as(alt, foreignManager),
        worker.query('set role medical_ops_fixture_worker'),
        worker2.query('set role medical_ops_fixture_worker'),
      ]);
      let l2, source2, critical, routineSource;
      await t.test(
        'one canonical occurrence opens once across connections and creates one redacted level-specific notice',
        async () => {
          source2 = await signal('assignment', 2, { orderId: order });
          const ids = await Promise.all([admit(worker, source2), admit(worker2, source2)]);
          assert.equal(ids[0], ids[1]);
          l2 = ids[0];
          assert.equal(await history(l2, 'opened'), 1);
          assert.equal(
            await one(master, `select destination from ${ns}.notice where issue_id=$1`, [l2]),
            '/medical/operations',
          );
          const csignal = await signal('security', 3);
          critical = await admit(worker, csignal);
          assert.equal(
            await one(master, `select destination from ${ns}.notice where issue_id=$1`, [critical]),
            '/admin/medical',
          );
          assert.equal(await count(m, 'notice'), 1);
          assert.equal(await one(m, `select count(*)::int from ${ns}.issue where id=$1`, [critical]), 0);
          assert.equal(await one(m, `select count(*)::int from ${ns}.audit where entity=$1`, [critical]), 0);
          assert.equal(
            await one(master, `select count(*)::int from ${ns}.audit where entity=$1`, [critical]),
            1,
          );
          assert.equal(await one(m, `select ${ns}.critical_count($1)::int`, [org]), 1);
          await rejects(one(b, `select ${ns}.critical_count($1)`, [org]), '42501');
          for (const opts of [{ sector: 'recruiting' }, { organization: otherOrg }, { verified: false }]) {
            await rejects(admit(worker, await signal('assignment', 2, opts)), 'P0002');
          }
          await rejects(admit(worker, await signal('assignment', 2, { orderId: foreignOrder })), '23503');
          await rejects(admit(worker, await signal('medical_result', 2)), '23514');
          await rejects(admit(worker, await signal('security', 1)), '23514');
          await rejects(admit(m, source2), '42501');
        },
      );
      await t.test(
        'level 1 recovery requires separate verified later evidence for this exact issue and records one automatic closure',
        async () => {
          routineSource = await signal('routine', 1);
          const id = await admit(worker, routineSource);
          await rejects(auto(worker, id, routineSource), '23514');
          await rejects(auto(worker, id, await proof(routineSource, { same: true })), '23514');
          await rejects(auto(worker, id, await proof(source2)), '23514');
          for (const opts of [
            { good: false },
            { verified: false },
            { old: true },
            { organization: otherOrg },
            { sector: 'recruiting' },
          ]) {
            await rejects(auto(worker, id, await proof(routineSource, opts)), '23514');
          }
          const valid = await proof(routineSource);
          assert.deepEqual(await Promise.all([auto(worker, id, valid), auto(worker2, id, valid)]), [
            'auto_resolved',
            'auto_resolved',
          ]);
          assert.equal(await history(id, 'routine_resolved'), 1);
          await rejects(auto(worker, l2, valid), '42501');
          assert.equal(await one(db, `select count(*)::int from ${ns}.notice where issue_id=$1`, [id]), 0);
        },
      );
      await t.test(
        'a manager claims and resolves only with verified evidence, and a level 3 escalation stays with Master',
        async () => {
          const key = uuid();
          assert.deepEqual(
            await Promise.all([cmd(m, l2, 'claim', { k: key }), cmd(m2, l2, 'claim', { k: key })]),
            ['claimed', 'claimed'],
          );
          await rejects(cmd(m2, l2, 'escalate', { k: key }), '22023');
          assert.equal(await history(l2, 'claim'), 1);
          await rejects(cmd(m, l2, 'resolve', { e: source2 }), '23514');
          await rejects(cmd(master, l2, 'resolve', { e: await proof(source2) }), '42501');
          const evidence = await proof(source2),
            resolveKey = uuid();
          for (const c of [m, m2])
            assert.equal(await cmd(c, l2, 'resolve', { k: resolveKey, e: evidence }), 'resolved');
          assert.equal(await history(l2, 'resolve'), 1);
          const source = await signal('payment', 2),
            id = await admit(worker, source);
          await rejects(cmd(m, id, 'escalate'), '42501');
          await cmd(m, id, 'claim');
          assert.equal(await cmd(m, id, 'escalate'), 'escalated');
          await rejects(cmd(m, id, 'claim'), '42501');
          assert.equal(await cmd(master, id, 'claim'), 'claimed');
          assert.equal(await cmd(master, id, 'resolve', { e: await proof(source) }), 'resolved');
          assert.equal(await one(db, `select count(*)::int from ${ns}.notice where issue_id=$1`, [id]), 2);
          await rejects(cmd(m, critical, 'claim'), '42501');
          await rejects(cmd(master, id, 'post_payment'), '22023');
          await rejects(cmd(master, id, 'clinical_result'), '22023');
        },
      );
      await t.test(
        'customer complaint needs the genuine complainant confirmation bound to the exact verified resolution',
        async () => {
          const source = await signal('complaint', 2, {
              requires: true,
              complainant: customer,
              orderId: order,
            }),
            id = await admit(worker, source);
          const evidence = await proof(source);
          await cmd(m, id, 'claim');
          for (const confirmation of [
            null,
            await consent(source, evidence, partner),
            await consent(source, evidence, customer, false),
            await consent(source, await proof(source)),
            await consent(source2, evidence),
          ]) {
            await rejects(cmd(m, id, 'resolve', { e: evidence, confirmation }), '23514');
          }
          assert.equal(await one(m, `select state from ${ns}.issue where id=$1`, [id]), 'claimed');
          assert.equal(
            await cmd(m, id, 'resolve', { e: evidence, confirmation: await consent(source, evidence) }),
            'resolved',
          );
        },
      );
      await t.test(
        'time- and purpose-bound backup coverage fails closed on expiry, withdrawal and revocation',
        async () => {
          const source = await signal('documents', 2),
            id = await admit(worker, source);
          const work = await backupProof('work'),
            future = await backupProof('exceptions', { from: '1 hour', until: '2 hours' });
          await rejects(delegate(m, work), '42501');
          await rejects(delegate(master, await backupProof('exceptions', { actor: partner })), '42501');
          for (const proofId of [work, future]) await delegate(master, proofId);
          assert.equal(await one(b, `select ${ns}.actor_role($1,'work')`, [org]), 'backup');
          assert.equal(await count(b, 'issue'), 0);
          await rejects(cmd(b, id, 'claim'), '42501');
          await rejects(delegate(master, await backupProof('exceptions', { until: '-1 second' })), 'P0002');
          const permit = await backupProof('exceptions');
          await delegate(master, permit);
          await delegate(master, permit);
          assert.equal(await history(permit, 'delegated'), 1);
          assert.equal(await count(b, 'issue'), 1);
          for (const t of ['audit', 'delegation', 'notice', 'policy_proposal'])
            assert.equal(await count(b, t), 0);
          await rejects(cmd(b, critical, 'claim'), '42501');
          await rejects(cmd(b, id, 'escalate'), '42501');
          assert.equal(await cmd(b, id, 'claim'), 'claimed');
          const observed = await proof(source);
          await db.query(`update ${src}.backup_decision set verified=false where id=$1`, [permit]);
          assert.equal(await count(b, 'issue'), 0);
          await rejects(cmd(b, id, 'resolve', { e: observed }), '42501');
          const replacement = await backupProof('exceptions');
          await delegate(master, replacement);
          await rejects(cmd(b, id, 'resolve', { e: observed }), '42501');
          assert.equal(await cmd(m, id, 'claim'), 'claimed');
          assert.equal(await cmd(m, id, 'resolve', { e: observed }), 'resolved');
          const orphanSource = await signal('capacity', 2),
            orphan = await admit(worker, orphanSource);
          await cmd(b, orphan, 'claim');
          await rejects(cmd(m, orphan, 'claim'), '22023');
          await revoke(master, replacement);
          assert.equal(await cmd(m, orphan, 'claim'), 'claimed');
          assert.equal(await history(orphan, 'expired_backup_claim_recovered'), 1);
          assert.equal(await cmd(m, orphan, 'resolve', { e: await proof(orphanSource) }), 'resolved');
          await delegate(master, replacement);
          assert.equal(await count(b, 'issue'), 0);
          assert.equal(await one(b, `select ${ns}.actor_role($1,'exceptions')`, [org]), null);
          const short = await backupProof('exceptions', { until: '300 milliseconds' });
          await delegate(master, short);
          await db.query('select pg_sleep(0.35)');
          assert.equal(await one(b, `select ${ns}.actor_role($1,'exceptions')`, [org]), null);
          await rejects(revoke(b, work), '42501');
        },
      );
      await t.test(
        'concurrent Master policy proposals are sequentially versioned, local-only and immutable',
        async () => {
          await rejects(propose(m, 12), '42501');
          await rejects(propose(b, 12), '42501');
          await as(alt, owner);
          const settled = await Promise.allSettled([propose(master, 12), propose(alt, 25)]);
          assert.equal(settled.filter((x) => x.status === 'fulfilled').length, 1);
          assert.equal(settled.find((x) => x.status === 'rejected').reason.code, '22023');
          await propose(master, 15, 1);
          const policy = await master.query(
            `select version,state from ${ns}.policy_proposal order by version`,
          );
          assert.deepEqual(policy.rows, [
            { version: 1, state: 'proposed' },
            { version: 2, state: 'proposed' },
          ]);
          await rejects(propose(master, 50001, 0, 'compensation_limit_minor'), '23514');
          await rejects(propose(master, 20, 0, 'enable_clinical_override'), '23514');
          await rejects(db.query(`update ${ns}.policy_proposal set value=999`), '23514');
          assert.equal(await count(m, 'policy_proposal'), 0);
        },
      );
      await t.test(
        'isolates tenant and sector even for genuine order owners, assigned partners, backup, non-primary and service roles',
        async () => {
          const foreignSource = await signal('documents', 2, {
            organization: otherOrg,
            orderId: foreignOrder,
          });
          const foreignId = await admit(worker, foreignSource, otherOrg);
          assert.equal(
            await one(master, `select count(*)::int from ${ns}.issue where id=$1`, [foreignId]),
            0,
          );
          await rejects(cmd(master, foreignId, 'claim', { organization: otherOrg }), '42501');
          for (const sub of [customer, partner, supplemental, foreignManager]) {
            await as(alt, sub);
            assert.equal(await one(alt, `select count(*)::int from ${ns}.issue where org=$1`, [org]), 0);
            await rejects(cmd(alt, l2, 'claim'), '42501');
            await rejects(alt.query(`select * from ${src}.signal`), '42501');
            await rejects(
              alt.query(`insert into ${src}.actor values($1,'medical',$2,'master',false,now())`, [org, sub]),
              '42501',
            );
          }
          for (const c of [m, master, worker]) {
            await rejects(c.query(`update ${ns}.issue set level=1`), '42501');
            await rejects(c.query(`delete from ${ns}.audit`), '42501');
            await rejects(
              c.query(`insert into ${ns}.notice values($1,$2,3,'/admin/medical',now())`, [org, l2]),
              '42501',
            );
          }
          await rejects(db.query(`delete from ${ns}.notice`), '23514');
          await rejects(db.query(`truncate ${ns}.audit`), '23514');
          for (const role of ['anon', 'service_role']) {
            await alt.query('set role ' + role);
            await rejects(alt.query(`select * from ${ns}.issue`), '42501');
          }
        },
      );
    }),
);
