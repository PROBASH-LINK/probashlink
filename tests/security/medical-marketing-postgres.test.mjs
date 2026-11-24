import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

const sql = await readFile(
  new URL('../../docs/medical/marketing-communication-proposal.sql', import.meta.url),
  'utf8',
);
const ns = 'medical_marketing_review';
const src = 'medical_marketing_source';
const bootstrap = `
  create role anon; create role authenticated; create role service_role; create role medical_marketing_fixture_worker;
  create schema auth; create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create schema medical_finance_source;
  create table medical_finance_source.order_authority(
    order_id text primary key,org uuid not null,sector text not null,customer uuid not null,active_partner uuid,
    unique(order_id,org,sector));
  create schema medical_marketing_source;
  create table medical_marketing_source.authority(org uuid,sector text,subject uuid,purpose text,expires_at timestamptz not null,
    primary key(org,sector,subject,purpose));
  create table medical_marketing_source.inquiry(org uuid,sector text,id uuid,stream text not null,verified_subject uuid,
    district text not null,source text not null,attributed_campaign uuid,primary key(org,sector,id));
  create table medical_marketing_source.campaign_decision(org uuid,sector text,id uuid,campaign_id uuid not null,
    reviewer uuid not null,decision text not null,primary key(org,sector,id));
  create table medical_marketing_source.template(org uuid,sector text,id uuid,kind text not null,category text not null,
    version int not null,language text not null,active boolean not null,name text not null,local_approval text not null,
    provider_approval text not null,variables text[] not null,primary key(org,sector,id));
  create table medical_marketing_source.recipient_permission(org uuid,sector text,recipient uuid,
    service boolean not null,marketing boolean not null,opted_out boolean not null,primary key(org,sector,recipient));
  create table medical_marketing_source.business_event(org uuid,sector text,id uuid,kind text not null,audience text not null,
    recipient uuid not null,order_id text,record_ref text not null,occurrence_version text not null,
    synthetic boolean not null,verified boolean not null,primary key(org,sector,id),
    unique(org,sector,kind,record_ref,occurrence_version,recipient));
  create table medical_marketing_source.worker_policy(org uuid,sector text,max_attempts int not null check(max_attempts between 1 and 8),
    daily_limit int not null check(daily_limit between 1 and 100),primary key(org,sector));
  create table medical_marketing_source.delivery_receipt(org uuid,sector text,id uuid,event_id uuid not null,
    status text not null,synthetic boolean not null,verified boolean not null,primary key(org,sector,id));
`;

test(
  'S28 Medical marketing and communications on a fresh PostgreSQL cluster',
  {
    skip: !medicalPostgresConfigured && 'Requires local PostgreSQL binaries and pg client',
  },
  async (t) =>
    withMedicalPostgres(7, async ([db, author, reviewer, observer, other, workerA, workerB]) => {
      const org = uuid(),
        foreign = uuid(),
        maker = uuid(),
        checker = uuid(),
        customer = uuid(),
        partner = uuid(),
        outsider = uuid();
      const order = 'MED-' + uuid(),
        otherOrder = 'MED-' + uuid(),
        foreignOrder = 'MED-' + uuid(),
        recruitingOrder = 'MED-' + uuid();
      const field = async (c, query, args = []) => Object.values((await c.query(query, args)).rows[0])[0];
      const rows = async (c, query, args = []) => (await c.query(query, args)).rows;
      const as = async (c, id) => {
        await c.query('set role authenticated');
        await c.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
      };
      const fails = (promise, ...codes) => assert.rejects(promise, (error) => codes.includes(error.code));
      const grant = (subject, purpose, organization = org, sector = 'medical', live = true) =>
        db.query(`insert into ${src}.authority values ($1,$2,$3,$4,now()+$5::interval)`, [
          organization,
          sector,
          subject,
          purpose,
          live ? '1 hour' : '-1 hour',
        ]);
      const campaign = (c, stream, organization = org) =>
        field(c, `select ${ns}.draft_campaign($1,$2,180000)`, [organization, stream]);
      const act = (c, id, state, proof = null) =>
        field(c, `select ${ns}.campaign_action($1,$2,$3,$4)`, [org, id, state, proof]);
      const inquiry = async (
        subject,
        stream = 'customer',
        organization = org,
        sector = 'medical',
        attribution = null,
      ) => {
        const id = uuid();
        await db.query(`insert into ${src}.inquiry values($1,$2,$3,$4,$5,'Dhaka','website',$6)`, [
          organization,
          sector,
          id,
          stream,
          subject,
          attribution,
        ]);
        return id;
      };
      const lead = (c, id, draft = null) => field(c, `select ${ns}.record_lead($1,$2,$3)`, [org, id, draft]);
      const link = (id, orderId) => field(author, `select ${ns}.link_order($1,$2,$3)`, [org, id, orderId]);
      async function template(
        kind,
        { category = 'utility', approval = 'simulated_approved', organization = org } = {},
      ) {
        const id = uuid();
        await db.query(
          `insert into ${src}.template values($1,'medical',$2,$3,$4,1,'bn',true,$5,$6,'unverified',array['portalPath'])`,
          [organization, id, kind, category, 'fixture_medical_' + kind, approval],
        );
        return id;
      }
      async function event(
        kind,
        {
          recipient = customer,
          audience = 'customer',
          orderId = order,
          organization = org,
          sector = 'medical',
          verified = true,
          synthetic = true,
          recordRef = uuid(),
        } = {},
      ) {
        const id = uuid();
        await db.query(`insert into ${src}.business_event values($1,$2,$3,$4,$5,$6,$7,$8,'v1',$9,$10)`, [
          organization,
          sector,
          id,
          kind,
          audience,
          recipient,
          orderId,
          recordRef,
          synthetic,
          verified,
        ]);
        return id;
      }
      const enqueue = (c, id, tpl, organization = org) =>
        field(c, `select ${ns}.enqueue($1,$2,$3)`, [organization, id, tpl]);
      const attempt = (c, id, key, ok) =>
        field(c, `select ${ns}.simulate_attempt($1,$2,$3,$4)`, [org, id, key, ok]);
      const readState = (id) =>
        field(db, `select state from ${ns}.outbox where org=$1 and event_id=$2`, [org, id]);
      async function callback(id, status, verified = true) {
        const key = uuid();
        await db.query(`insert into ${src}.delivery_receipt values ($1,'medical',$2,$3,$4,true,$5)`, [
          org,
          key,
          id,
          status,
          verified,
        ]);
        return key;
      }
      const applyReceipt = (c, receipt) => field(c, `select ${ns}.apply_receipt($1,$2)`, [org, receipt]);

      await db.query(bootstrap);
      await db.query(sql);
      for (const [orderId, organization, sector, person, assigned] of [
        [order, org, 'medical', customer, partner],
        [otherOrder, org, 'medical', outsider, null],
        [foreignOrder, foreign, 'medical', customer, partner],
        [recruitingOrder, org, 'recruiting', customer, partner],
      ])
        await db.query('insert into medical_finance_source.order_authority values($1,$2,$3,$4,$5)', [
          orderId,
          organization,
          sector,
          person,
          assigned,
        ]);
      for (const purpose of ['plan', 'leads', 'approve']) await grant(maker, purpose);
      for (const purpose of ['approve', 'communications_review', 'audit']) await grant(checker, purpose);
      await grant(customer, 'customer');
      await grant(partner, 'partner');
      await grant(outsider, 'leads', org, 'recruiting');
      await grant(outsider, 'plan', org, 'medical', false);
      await grant(outsider, 'plan', foreign);
      for (const id of [customer, partner, checker]) {
        await db.query(`insert into ${src}.recipient_permission values($1,'medical',$2,true,false,false)`, [
          org,
          id,
        ]);
      }
      await db.query(`insert into ${src}.worker_policy values($1,'medical',2,10)`, [org]);
      await Promise.all([
        as(author, maker),
        as(reviewer, checker),
        as(observer, maker),
        as(other, outsider),
        workerA.query('set role medical_marketing_fixture_worker'),
        workerB.query('set role medical_marketing_fixture_worker'),
      ]);
      let demandCampaign, recruitCampaign, customerLead, notice, noticeTemplate, noticeRow;

      await t.test(
        'organization and purpose guard draft and independent Central workflow evidence; all decisions audited',
        async () => {
          demandCampaign = await campaign(author, 'customer');
          recruitCampaign = await campaign(author, 'partner');
          await fails(campaign(author, 'customer', foreign), '42501');
          await fails(campaign(other, 'customer'), '42501');
          assert.equal(await act(author, demandCampaign, 'submitted'), 'submitted');
          await fails(act(author, demandCampaign, 'approved', uuid()), '42501');
          await fails(act(reviewer, demandCampaign, 'approved', uuid()), '42501');
          const proof = uuid();
          await db.query(`insert into ${src}.campaign_decision values($1,'medical',$2,$3,$4,'approved')`, [
            org,
            proof,
            demandCampaign,
            checker,
          ]);
          assert.equal(await act(reviewer, demandCampaign, 'approved', proof), 'approved');
          await fails(act(reviewer, demandCampaign, 'rejected', proof), '42501');
          assert.deepEqual(
            await rows(reviewer, `select action,actor from ${ns}.audit where entity=$1 order by id`, [
              demandCampaign,
            ]),
            [
              { action: 'draft', actor: maker },
              { action: 'submitted', actor: maker },
              { action: 'approved', actor: checker },
            ],
          );
          assert.equal(await field(other, `select count(*)::int from ${ns}.campaign`), 0);
          await campaign(other, 'customer', foreign);
          assert.equal(await field(author, `select count(*)::int from ${ns}.campaign`), 2);
          for (const c of [author, reviewer])
            await fails(c.query(`update ${ns}.campaign set proposed_minor=0`), '42501');
          await fails(
            author.query(`insert into ${ns}.audit(org,entity,action,actor) values($1,$2,'approved',$3)`, [
              org,
              demandCampaign,
              maker,
            ]),
            '42501',
          );
          await fails(db.query(`update ${ns}.audit set action='altered'`), '23514');
        },
      );

      await t.test(
        'reliable contact deduplication serializes two independent connections, preserving source attribution and stream',
        async () => {
          const a = await inquiry(customer, 'customer', org, 'medical', demandCampaign);
          const b = await inquiry(customer, 'customer', org, 'medical', demandCampaign);
          const result = await Promise.all([
            lead(author, a, demandCampaign),
            lead(observer, b, demandCampaign),
          ]);
          assert.equal(result[0], result[1]);
          customerLead = result[0];
          assert.equal(await lead(author, a, demandCampaign), customerLead);
          await fails(lead(author, a, recruitCampaign), '22023');
          assert.equal(
            await field(author, `select count(*)::int from ${ns}.attribution where lead_id=$1`, [
              customerLead,
            ]),
            2,
          );
          const unboundA = await inquiry(null),
            unboundB = await inquiry(null);
          assert.notEqual(await lead(author, unboundA), await lead(author, unboundB));
          const partnerInquiry = await inquiry(customer, 'partner', org, 'medical', recruitCampaign);
          await fails(lead(author, partnerInquiry, demandCampaign), '22023');
          const wrongStream = await inquiry(customer, 'partner', org, 'medical', demandCampaign);
          await fails(lead(author, wrongStream), '42501');
          const recruitmentLead = await lead(author, partnerInquiry, recruitCampaign);
          assert.notEqual(customerLead, recruitmentLead);
          await fails(link(recruitmentLead, order), '42501');
          await fails(link(customerLead, otherOrder), '42501');
          await fails(link(customerLead, foreignOrder), '42501');
          await fails(link(customerLead, recruitingOrder), '42501');
          await link(customerLead, order);
          await link(customerLead, order);
          assert.equal(
            await field(
              reviewer,
              `select count(*)::int from ${ns}.audit where entity=$1 and action='order_linked'`,
              [customerLead],
            ),
            1,
          );
          await fails(lead(author, await inquiry(customer, 'customer', org, 'recruiting')), 'P0002');
          await fails(lead(author, await inquiry(customer, 'customer', foreign)), 'P0002');
        },
      );

      await t.test(
        'only an attested synthetic Medical occurrence can enqueue; no deferred result event or public functions',
        async () => {
          noticeTemplate = await template('order_confirmed');
          notice = await event('order_confirmed');
          const result = await Promise.all([
            enqueue(workerA, notice, noticeTemplate),
            enqueue(workerB, notice, noticeTemplate),
          ]);
          noticeRow = result[0];
          assert.equal(result[0], result[1]);
          assert.equal(await readState(notice), 'queued');
          await fails(enqueue(workerA, notice, await template('order_confirmed')), '22023');
          await fails(enqueue(author, notice, noticeTemplate), '42501');
          for (const options of [
            { synthetic: false },
            { verified: false },
            { sector: 'recruiting' },
            { organization: foreign },
          ]) {
            await fails(enqueue(workerA, await event('order_confirmed', options), noticeTemplate), 'P0002');
          }
          for (const kind of ['medical_processing', 'result_available']) {
            await fails(enqueue(workerA, await event(kind), await template(kind)), '22023');
          }
          const held = await event('order_confirmed', { orderId: foreignOrder });
          await enqueue(workerA, held, noticeTemplate);
          assert.equal(await readState(held), 'held');
          assert.equal(
            await field(
              reviewer,
              `select count(*)::int from ${ns}.audit where entity=$1 and action='queued'`,
              [noticeRow],
            ),
            1,
          );
        },
      );

      await t.test(
        'consent is purpose-specific; promotional misclassification, missing eligibility and draft templates fail closed',
        async () => {
          async function state(kind, tpl, opts) {
            const id = await event(kind, opts);
            await enqueue(workerA, id, tpl);
            return readState(id);
          }
          assert.equal(
            await state('customer_followup', await template('customer_followup', { category: 'marketing' })),
            'held',
          );
          await db.query(
            `update ${src}.recipient_permission set marketing=true where org=$1 and recipient=$2`,
            [org, customer],
          );
          assert.equal(await state('customer_followup', await template('customer_followup')), 'held');
          assert.equal(
            await state('customer_followup', await template('customer_followup', { category: 'marketing' })),
            'queued',
          );
          assert.equal(await state('order_confirmed', noticeTemplate, { recipient: outsider }), 'held');
          assert.equal(await state('order_confirmed', noticeTemplate, { orderId: null }), 'held');
          assert.equal(await state('order_confirmed', noticeTemplate, { orderId: recruitingOrder }), 'held');
          await db.query(
            `update ${src}.recipient_permission set marketing=true where org=$1 and recipient=$2`,
            [org, partner],
          );
          assert.equal(
            await state(
              'partner_recruitment',
              await template('partner_recruitment', { category: 'marketing', approval: 'draft' }),
              { recipient: partner, audience: 'partner', orderId: null },
            ),
            'held',
          );
          assert.equal(
            await state('manager_escalation', await template('manager_escalation'), {
              recipient: checker,
              audience: 'manager',
              orderId: null,
            }),
            'queued',
          );
          assert.equal(
            await state('manager_escalation', await template('manager_escalation'), {
              recipient: partner,
              audience: 'manager',
              orderId: null,
            }),
            'held',
          );
        },
      );

      await t.test(
        'retries and callbacks preserve one outcome across concurrent clients and out-of-order verified receipts',
        async () => {
          const failKey = uuid();
          assert.deepEqual(
            await Promise.all([
              attempt(workerA, notice, failKey, false),
              attempt(workerB, notice, failKey, false),
            ]),
            ['retry', 'retry'],
          );
          await fails(attempt(workerB, notice, failKey, true), '22023');
          const acceptedKey = uuid();
          assert.deepEqual(
            await Promise.all([
              attempt(workerA, notice, acceptedKey, true),
              attempt(workerB, notice, acceptedKey, true),
            ]),
            ['accepted', 'accepted'],
          );
          assert.equal(await field(db, `select attempts from ${ns}.outbox where id=$1`, [noticeRow]), 2);
          const read = await callback(notice, 'read'),
            delivered = await callback(notice, 'delivered');
          assert.deepEqual(await Promise.all([applyReceipt(workerA, read), applyReceipt(workerB, read)]), [
            'read',
            'read',
          ]);
          assert.equal(await applyReceipt(workerB, delivered), 'read');
          assert.equal(
            await field(db, `select count(*)::int from ${ns}.callback_link where event_id=$1`, [notice]),
            2,
          );
          await fails(applyReceipt(workerB, await callback(notice, 'read', false)), 'P0002');
          const failsEvent = await event('order_confirmed');
          await enqueue(workerA, failsEvent, noticeTemplate);
          await fails(applyReceipt(workerB, await callback(failsEvent, 'delivered')), '22023');
          assert.equal(await attempt(workerA, failsEvent, uuid(), false), 'retry');
          assert.equal(await attempt(workerA, failsEvent, uuid(), false), 'failed');
          assert.equal(await attempt(workerB, failsEvent, uuid(), true), 'failed');
        },
      );

      await t.test(
        'current opt-out and partner reassignment win before processing; a single daily slot cannot be consumed twice',
        async () => {
          const unsubscribed = await event('order_confirmed');
          await enqueue(workerA, unsubscribed, noticeTemplate);
          await db.query('begin');
          try {
            await db.query(
              `update ${src}.recipient_permission set opted_out=true where org=$1 and recipient=$2`,
              [org, customer],
            );
            const blocked = attempt(workerB, unsubscribed, uuid(), true);
            await db.query('commit');
            assert.equal(await blocked, 'held');
          } catch (error) {
            await db.query('rollback');
            throw error;
          }
          const assignedTpl = await template('assignment_confirmed'),
            opts = { recipient: partner, audience: 'partner' };
          const assigned = await event('assignment_confirmed', opts);
          await enqueue(workerA, assigned, assignedTpl);
          assert.equal(await readState(assigned), 'queued');
          await db.query(
            'update medical_finance_source.order_authority set active_partner=null where order_id=$1',
            [order],
          );
          assert.equal(await attempt(workerA, assigned, uuid(), true), 'held');
          await db.query(
            'update medical_finance_source.order_authority set active_partner=$1 where order_id=$2',
            [partner, order],
          );
          await db.query(`update ${src}.worker_policy set daily_limit=1 where org=$1`, [org]);
          const a = await event('assignment_confirmed', opts),
            b = await event('assignment_confirmed', opts);
          await Promise.all([enqueue(workerA, a, assignedTpl), enqueue(workerB, b, assignedTpl)]);
          const results = await Promise.all([
            attempt(workerA, a, uuid(), true),
            attempt(workerB, b, uuid(), true),
          ]);
          assert.deepEqual(results.sort(), ['accepted', 'retry']);
        },
      );

      await t.test(
        'customers, assigned partners and foreign or expired agency/sector grants cannot inspect private leads, outbox or audit',
        async () => {
          for (const subject of [customer, partner, outsider]) {
            await as(other, subject);
            for (const table of ['lead', 'attribution', 'outbox', 'audit']) {
              assert.equal(await field(other, `select count(*)::int from ${ns}.${table}`), 0);
            }
            await fails(lead(other, uuid()), '42501');
            await fails(enqueue(other, notice, noticeTemplate), '42501');
            await fails(other.query(`select * from ${src}.recipient_permission`), '42501');
            await fails(
              other.query(`insert into ${src}.authority values ($1,'medical',$2,'plan',now())`, [
                org,
                subject,
              ]),
              '42501',
            );
            await fails(other.query(`delete from ${ns}.callback_link`), '42501');
          }
          assert.equal(await field(author, `select count(*)::int from ${ns}.outbox`), 0);
          assert.equal(await field(reviewer, `select count(*)::int from ${ns}.lead`), 0);
          for (const pgRole of ['anon', 'service_role']) {
            await other.query('set role ' + pgRole);
            await fails(other.query(`select * from ${ns}.campaign`), '42501');
            await fails(enqueue(other, notice, noticeTemplate), '42501');
          }
        },
      );
    }),
);
