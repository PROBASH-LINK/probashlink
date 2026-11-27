import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

const sql = await readFile(
  new URL('../../docs/medical/payment-settlement-proposal.sql', import.meta.url),
  'utf8',
);
const ns = 'medical_finance_review';
const src = 'medical_finance_source';

// Only disposable fixtures implement the unapproved Central Medical port. No
// remote connection strings or pre-existing registries are accepted by the harness.
const sourceFixture = `
  create role authenticated; create role medical_finance_evidence;
  create schema auth; create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  grant usage on schema auth to authenticated;
  create schema medical_finance_source;
  revoke all on schema medical_finance_source from public;
  create table public.money_receipts (id bigint primary key,amount numeric(14,2) not null,status text not null);
  create table medical_finance_source.order_authority (
    order_id text primary key,org uuid not null,sector text not null,customer uuid not null,active_partner uuid,
    unique(order_id,org,sector)
  );
  create table medical_finance_source.verified_payment (
    provider text not null,event_key text not null,transaction_key text not null,order_id text not null,org uuid not null,
    sector text not null,currency text not null,amount_minor bigint not null,verified boolean not null,
    central_id bigint not null references public.money_receipts,primary key(provider,event_key)
  );
  create table medical_finance_source.collection_payable (
    order_id text primary key,org uuid not null,sector text not null,currency text not null,
    purpose text not null,payable_ref text not null,task_id text not null,partner uuid not null,
    amount_minor bigint not null,eligible boolean not null,on_hold boolean not null
  );
  create table medical_finance_source.posted (
    id uuid primary key,org uuid not null,order_id text not null,kind text not null,source text not null,
    amount bigint not null,maker uuid not null,checker uuid not null,poster uuid not null,
    check(maker<>checker and maker<>poster and checker<>poster)
  );
  create function medical_finance_source.post_approved(uuid,uuid,text,text,text,bigint,uuid,uuid,uuid)
    returns text language sql set search_path='' as $$
      insert into medical_finance_source.posted values($1,$2,$3,$4,$5,$6,$7,$8,$9)
        returning 'synthetic-central-entry-'||id::text
    $$;
  revoke all on all functions in schema medical_finance_source from public;
`;

test(
  'Sprint 26 Medical Finance through disposable PostgreSQL',
  {
    skip: !medicalPostgresConfigured && 'Requires local PostgreSQL binaries and pg client',
  },
  async (t) =>
    withMedicalPostgres(8, async ([admin, maker, checker, poster1, poster2, other, evidence1, evidence2]) => {
      const org = randomUUID(),
        foreignOrg = randomUUID(),
        customer = randomUUID(),
        partner = randomUUID();
      const makerId = randomUUID(),
        checkerId = randomUUID(),
        posterId = randomUUID(),
        outsider = randomUUID();
      const reportId = randomUUID(),
        inactive = randomUUID(),
        newPartner = randomUUID();
      const [order, foreignOrder, unpaid, otherOrder, recruiting] = Array.from(
        { length: 5 },
        () => 'MED-' + randomUUID(),
      );
      const grant = (orgId, subject, purpose) =>
        admin.query(`insert into ${ns}.purpose_grant values ($1,$2,'medical',$3,now()+interval '1 hour')`, [
          orgId,
          subject,
          purpose,
        ]);
      const q = async (client, text, params = []) => (await client.query(text, params)).rows;
      const one = async (client, text, params = []) => Object.values((await q(client, text, params))[0])[0];
      const rejects = (fn, ...codes) => assert.rejects(fn, (e) => codes.includes(e.code));
      async function as(client, subject) {
        await client.query('set role authenticated');
        await client.query("select set_config('request.jwt.claim.sub',$1,false)", [subject]);
      }
      const admit = (client, event) => one(client, `select ${ns}.admit_payment('fixture',$1)`, [event]);
      const bindPayable = (client, id = order) => one(client, `select ${ns}.bind_payable($1)`, [id]);
      const submit = (client, id, orderId, kind, ref, amount, orgId = org) =>
        one(client, `select ${ns}.submit($1,$2,$3,$4,$5,$6,'fixture_checked')`, [
          id,
          orgId,
          orderId,
          kind,
          ref,
          amount,
        ]);
      const decide = (client, id, approve = true) => one(client, `select ${ns}.decide($1,$2)`, [id, approve]);
      const post = (client, id) => one(client, `select ${ns}.post($1)`, [id]);
      async function approved(orderId, kind, ref, amount) {
        const id = randomUUID();
        await submit(maker, id, orderId, kind, ref, amount);
        assert.equal(await decide(checker, id), 'approved');
        return id;
      }
      async function event(key, tx, centralId, orderId, amount, options = {}) {
        await admin.query(
          `insert into ${src}.verified_payment values('fixture',$1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            key,
            tx,
            orderId,
            options.org || org,
            options.sector || 'medical',
            options.currency || 'BDT',
            amount,
            options.verified ?? true,
            centralId,
          ],
        );
      }
      await admin.query(sourceFixture);
      await admin.query(sql);
      for (const id of [org, foreignOrg]) {
        await admin.query(`insert into ${ns}.price_version values($1,'v1','BDT',2000000,850000,150000)`, [
          id,
        ]);
      }
      for (const [orderId, orgId, sector, owner, assigned] of [
        [order, org, 'medical', customer, partner],
        [foreignOrder, foreignOrg, 'medical', customer, partner],
        [unpaid, org, 'medical', customer, newPartner],
        [otherOrder, org, 'medical', outsider, null],
        [recruiting, org, 'recruiting', customer, partner],
      ]) {
        await admin.query(`insert into ${src}.order_authority values($1,$2,$3,$4,$5)`, [
          orderId,
          orgId,
          sector,
          owner,
          assigned,
        ]);
        if (sector === 'medical')
          await admin.query(`insert into ${ns}.order_terms values($1,$2,'medical','v1')`, [orderId, orgId]);
      }
      for (const [subject, purposes] of [
        [makerId, ['make', 'check', 'post']],
        [checkerId, ['check', 'post']],
        [posterId, ['post']],
        [reportId, ['report']],
        [customer, ['customer']],
        [outsider, ['customer']],
        [partner, ['partner']],
        [newPartner, ['partner']],
      ])
        for (const purpose of purposes) await grant(org, subject, purpose);
      await grant(foreignOrg, inactive, 'report');
      await admin.query(
        `update ${ns}.purpose_grant set expires_at=now()-interval '1 minute' where principal=$1`,
        [inactive],
      );
      await Promise.all(
        [
          [maker, makerId],
          [checker, checkerId],
          [poster1, posterId],
          [poster2, posterId],
        ].map(([client, id]) => as(client, id)),
      );
      await Promise.all([evidence1, evidence2].map((c) => c.query('set role medical_finance_evidence')));

      await t.test(
        'versioned terms and source organization/sector are immutable and default deny holds',
        async () => {
          await rejects(
            admin.query(`insert into ${ns}.order_terms values($1,$2,'medical','v1')`, [recruiting, org]),
            '23503',
          );
          await rejects(
            admin.query(`insert into ${ns}.order_terms values($1,$2,'recruiting','v1')`, [recruiting, org]),
            '23514',
          );
          await rejects(
            admin.query(`update ${ns}.price_version set package_minor=1900000 where org=$1`, [org]),
            '23514',
          );
          await rejects(admin.query(`delete from ${ns}.order_terms where order_id=$1`, [order]), '23514');
          await rejects(maker.query(`select * from ${ns}.provider_event`), '42501');
          await rejects(maker.query(`update ${ns}.request set state='posted'`), '42501');
          await rejects(
            maker.query(`insert into ${ns}.purpose_grant values($1,$2,'medical','report',now())`, [
              org,
              makerId,
            ]),
            '42501',
          );
          await rejects(admit(maker, 'unknown'), '42501');
          await rejects(bindPayable(maker), '42501');
          await rejects(
            submit(maker, randomUUID(), foreignOrder, 'medical_expense', 'fixture', 2, foreignOrg),
            '42501',
          );
          await rejects(submit(maker, randomUUID(), foreignOrder, 'medical_expense', 'fixture', 2), '42501');
          await rejects(submit(maker, randomUUID(), recruiting, 'medical_expense', 'fixture', 2), '42501');
          await admin.query(`insert into ${ns}.price_version values($1,'v2','BDT',2200000,850000,150000)`, [
            org,
          ]);
          assert.equal(
            await one(
              admin,
              `select p.package_minor from ${ns}.order_terms t join ${ns}.price_version p using(org,version) where order_id=$1`,
              [order],
            ),
            '2000000',
          );
        },
      );

      await t.test(
        'trusted verification evidence, Central receipt status, numeric scale, concurrent replay and collision',
        async () => {
          await admin.query(
            "insert into public.money_receipts values(701,20000,'Approved'),(702,20000,'Pending'),(703,19000,'Approved'),(704,20000,'Approved'),(705,19999,'Approved')",
          );
          await event('wrong-status', 'tx-pending', 702, order, 2000000);
          await event('wrong-unit', 'tx-unit', 703, order, 2000000);
          await event('short', 'tx-short', 703, order, 1900000);
          await event('unsigned', 'tx-unsigned', 701, order, 2000000, { verified: false });
          await event('wrong-sector', 'tx-sector', 701, order, 2000000, { sector: 'recruiting' });
          await event('wrong-org', 'tx-org', 701, order, 2000000, { org: foreignOrg });
          await event('foreign-currency', 'tx-fx', 701, order, 2000000, { currency: 'SAR' });
          for (const evt of ['wrong-status', 'wrong-unit', 'short'])
            await rejects(admit(evidence1, evt), '23514');
          for (const evt of ['unsigned', 'wrong-sector', 'wrong-org', 'foreign-currency'])
            await rejects(admit(evidence1, evt), '42501');
          await event('event-1', 'tx-1', 701, order, 2000000);
          await event('event-2', 'tx-1', 701, order, 2000000);
          assert.deepEqual(await Promise.all([admit(evidence1, 'event-1'), admit(evidence2, 'event-1')]), [
            '701',
            '701',
          ]);
          assert.equal(await admit(evidence2, 'event-2'), '701');
          await event('conflicted', 'tx-1', 704, otherOrder, 2000000);
          await rejects(admit(evidence1, 'conflicted'), '23514');
          // A corrupt projection trying to rebind an old event must roll back the new linkage.
          await admin.query(
            `update ${src}.verified_payment set transaction_key='different',central_id=704,order_id=$1 where event_key='event-2'`,
            [otherOrder],
          );
          await rejects(admit(evidence1, 'event-2'), '23514');
          await event('double-capture', 'tx-2', 704, order, 2000000);
          await rejects(admit(evidence2, 'double-capture'), '23505');
          assert.equal(await one(admin, `select count(*)::int from ${ns}.receipt_link`), 1);
          assert.equal(await one(admin, `select count(*)::int from ${ns}.provider_event`), 2);
        },
      );

      await t.test(
        'one verified collection payable per original order and task with a BDT 500 ceiling',
        async () => {
          await admin.query(
            `insert into ${src}.collection_payable values($1,$2,'medical','BDT','medical_document_collection','PAY-1','DOC-'||$1,$3,50001,true,false)`,
            [order, org, partner],
          );
          await rejects(bindPayable(evidence1), '42501');
          await admin.query(`update ${src}.collection_payable set amount_minor=42500,eligible=false`);
          await rejects(bindPayable(evidence1), '42501');
          await admin.query(`update ${src}.collection_payable set eligible=true,on_hold=true`);
          await rejects(bindPayable(evidence1), '42501');
          await admin.query(`update ${src}.collection_payable set on_hold=false`);
          assert.deepEqual(await Promise.all([bindPayable(evidence1), bindPayable(evidence2)]), [
            'PAY-1',
            'PAY-1',
          ]);
          await admin.query(`update ${src}.collection_payable set amount_minor=42501`);
          await rejects(bindPayable(evidence1), '23514');
          await admin.query(`update ${src}.collection_payable set amount_minor=42500`);
          assert.equal(await one(admin, `select count(*)::int from ${ns}.payable_link`), 1);
          // A zero-fee task retains its original payable reference but cannot settle a positive amount.
          await admin.query(
            `insert into ${src}.collection_payable values($1,$2,'medical','BDT','medical_document_collection','PAY-0','DOC-'||$1,$3,0,true,false)`,
            [otherOrder, org, newPartner],
          );
          assert.equal(await bindPayable(evidence1, otherOrder), 'PAY-0');
          await rejects(submit(maker, randomUUID(), otherOrder, 'settlement', 'PAY-0', 1), '23514');
        },
      );

      await t.test(
        'customer only reads own receipt, assigned partner only own payable, reporting is organization-bound',
        async () => {
          // Same customer and partner IDs occur in both organizations. Only one
          // organization granted each principal a current Medical purpose.
          await admin.query("insert into public.money_receipts values(707,20000,'Approved')");
          await event('foreign-order', 'tx-foreign', 707, foreignOrder, 2000000, { org: foreignOrg });
          await admit(evidence1, 'foreign-order');
          const receipts = () => one(other, `select count(central_id)::int from ${ns}.receipt_link`);
          const payables = () => one(other, `select count(payable_ref)::int from ${ns}.payable_link`);
          for (const [subject, rs, ps] of [
            [customer, 1, 0],
            [outsider, 0, 0],
            [partner, 0, 1],
            [newPartner, 0, 0],
            [reportId, 1, 2],
            [inactive, 0, 0],
          ]) {
            await as(other, subject);
            assert.deepEqual([await receipts(), await payables()], [rs, ps]);
          }
          await as(other, customer);
          await rejects(other.query(`select provider,transaction_key from ${ns}.receipt_link`), '42501');
          await admin.query(`update ${src}.order_authority set active_partner=$1 where order_id=$2`, [
            newPartner,
            order,
          ]);
          await as(other, partner);
          assert.equal(await payables(), 0);
          await as(other, newPartner);
          assert.equal(await payables(), 0);
          await admin.query(`update ${src}.order_authority set active_partner=$1 where order_id=$2`, [
            partner,
            order,
          ]);
        },
      );

      await t.test(
        'separate maker, checker and poster; approval does not post, and rejection or revoked authority prevents execution',
        async () => {
          const id = randomUUID();
          await submit(maker, id, order, 'medical_expense', 'EXP-1', 10000);
          assert.equal(await submit(maker, id, order, 'medical_expense', 'EXP-1', 10000), id);
          await rejects(submit(maker, id, order, 'medical_expense', 'EXP-1', 10001), '42501');
          await rejects(decide(maker, id), '42501');
          await rejects(post(poster1, id), '42501');
          await decide(checker, id);
          assert.equal(await one(admin, `select count(*)::int from ${src}.posted`), 0);
          await rejects(post(checker, id), '42501');
          await rejects(post(maker, id), '42501');
          await admin.query(
            `update ${ns}.purpose_grant set expires_at=now() where principal=$1 and purpose='check'`,
            [checkerId],
          );
          await rejects(post(poster1, id), '42501');
          await admin.query(
            `update ${ns}.purpose_grant set expires_at=now()+interval '1 hour' where principal=$1 and purpose='check'`,
            [checkerId],
          );
          assert.deepEqual(
            await Promise.all([post(poster1, id), post(poster2, id)]),
            Array(2).fill('synthetic-central-entry-' + id),
          );
          assert.equal(
            await one(admin, `select count(*)::int from ${ns}.audit where request_id=$1`, [id]),
            3,
          );
          await rejects(submit(maker, randomUUID(), order, 'medical_expense', 'EXP-1', 10000), '23505');
          const rejectId = randomUUID();
          await submit(maker, rejectId, order, 'medical_expense', 'EXP-2', 1);
          assert.equal(await decide(checker, rejectId, false), 'rejected');
          await rejects(decide(checker, rejectId, true), '23514');
          await rejects(post(poster1, rejectId), '42501');
          const replacement = await approved(order, 'medical_expense', 'EXP-2', 1);
          assert.equal(await decide(checker, replacement), 'approved');
          const appointment = await approved(order, 'appointment_expense', 'EXP-APPT', 500);
          assert.equal(await one(admin, `select count(*)::int from ${src}.posted`), 1);
          await post(poster1, appointment);
          await as(other, reportId);
          assert.equal(await one(other, `select count(id)::int from ${ns}.request where org=$1`, [org]), 4);
          await rejects(other.query(`select maker,checker,poster from ${ns}.request`), '42501');
          await as(other, customer);
          assert.equal(await one(other, `select count(id)::int from ${ns}.request`), 0);
        },
      );

      await t.test(
        'refund binds immutable original receipt; settlement respects source correction holds; failed posting rolls back',
        async () => {
          await rejects(submit(maker, randomUUID(), otherOrder, 'refund', '701', 1000), '23514');
          await rejects(submit(maker, randomUUID(), order, 'refund', '701', 2000001), '23514');
          const refund = await approved(order, 'refund', '701', 1000);
          await post(poster1, refund);
          await rejects(submit(maker, randomUUID(), order, 'refund', '701', 1000), '23505');
          assert.equal(
            await one(admin, `select amount_minor from ${ns}.receipt_link where central_id=701`),
            '2000000',
          );
          await rejects(submit(maker, randomUUID(), order, 'adjustment', 'ADJ-0', 1), '23514'); // A refund does not reopen due.
          await rejects(submit(maker, randomUUID(), order, 'settlement', 'PAY-1', 42499), '23514');
          const settlement = await approved(order, 'settlement', 'PAY-1', 42500);
          await admin.query(`update ${src}.collection_payable set on_hold=true`);
          await rejects(post(poster1, settlement), '42501');
          assert.equal(
            await one(admin, `select state from ${ns}.request where id=$1`, [settlement]),
            'approved',
          );
          await admin.query(`update ${src}.collection_payable set on_hold=false`);
          await post(poster1, settlement);
          await rejects(submit(maker, randomUUID(), order, 'settlement', 'PAY-1', 42500), '23505');
          const adapterFailure = await approved(order, 'medical_expense', 'EXP-ADAPTER', 102);
          // Inject a failure AFTER the synthetic Central adapter has written its row.
          await admin.query(`create function ${ns}.test_abort() returns trigger language plpgsql as $$begin raise exception 'synthetic failure';end$$;
      create trigger test_abort before insert on ${ns}.journal_link for each row execute function ${ns}.test_abort()`);
          await rejects(post(poster1, adapterFailure), 'P0001');
          assert.equal(
            await one(admin, `select count(*)::int from ${src}.posted where id=$1`, [adapterFailure]),
            0,
          );
          assert.equal(
            await one(admin, `select state from ${ns}.request where id=$1`, [adapterFailure]),
            'approved',
          );
          await admin.query(`drop trigger test_abort on ${ns}.journal_link`);
          await post(poster1, adapterFailure);
        },
      );

      await t.test(
        'simultaneous credits cannot exceed unpaid balance; full remaining due capture is unique',
        async () => {
          const [first, second] = await Promise.all([
            approved(unpaid, 'adjustment', 'C-1', 1500000),
            approved(unpaid, 'adjustment', 'C-2', 1500000),
          ]);
          const results = await Promise.allSettled([post(poster1, first), post(poster2, second)]);
          assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
          assert.equal(results.find((r) => r.status === 'rejected').reason.code, '23514');
          await admin.query("insert into public.money_receipts values(706,5000,'Approved')");
          await event('balance', 'tx-balance', 706, unpaid, 500000);
          assert.equal(await admit(evidence1, 'balance'), '706');
          await rejects(submit(maker, randomUUID(), unpaid, 'adjustment', 'C-3', 1), '23514');
          assert.equal(
            await one(
              admin,
              `select sum(amount) from ${src}.posted where order_id=$1 and kind='adjustment'`,
              [unpaid],
            ),
            '1500000',
          );
        },
      );
    }),
);
