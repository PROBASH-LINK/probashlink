import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');
async function load(path, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(await read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    exports, require: key => { assert.ok(key in dependencies, key); return dependencies[key]; },
    URLSearchParams, AbortSignal, fetch, Request, Response, process: { env: {} },
  });
  return exports;
}

const { sendUltraMessage } = await load('src/lib/operations/ultramsg-provider.ts');
const { dispatchRemoteStaffNotification } = await load('src/lib/remote-staff/notifications.ts', {
  'server-only': {}, '@/lib/operations/ultramsg-provider': { sendUltraMessage },
});
const config = { instance: 'instance1234', token: 'synthetic-provider-fixture' };

test('all three flows use the existing adapter with durable claim and sanitized audit', async () => {
  for (const [action, expected] of [['approve', 'টিম লিডার'], ['medical-fit', 'মেডিকেল ফিট'], ['clear-commission', 'Payment Received']]) {
    const settled = [];
    let calls = 0;
    let claimed = false;
    const deps = {
      async claim() {
        if (claimed) return null;
        claimed = true;
        return { action, phone: '01700-000000', staffName: 'Fixture Staff', candidateName: 'Fixture Applicant', leader: 'Fixture Leader' };
      },
      async settle(...args) { settled.push(args); },
      async transport(_url, init) {
        calls++;
        assert.equal(init.body.get('to'), '8801700000000');
        assert.ok(init.body.get('body').includes(expected));
        return Response.json({ sent: true, id: 821 });
      },
    };
    assert.equal(await dispatchRemoteStaffNotification('event', null, deps), 'pending');
    const outcomes = await Promise.all([
      dispatchRemoteStaffNotification('event', config, deps),
      dispatchRemoteStaffNotification('event', config, deps),
    ]);
    assert.deepEqual(outcomes.sort(), ['accepted', 'in-progress']);
    assert.equal(calls, 1);
    assert.deepEqual(settled, [['event', 'accepted', 'PROVIDER_ACCEPTED', 'ultramsg:821']]);
  }
});

test('ambiguous provider timeout is audited and never automatically retried', async () => {
  let sends = 0;
  let claimed = false;
  const deps = {
    async claim() {
      if (claimed) return null;
      claimed = true;
      return { action: 'approve', phone: '01700000000', staffName: 'Fixture', leader: 'Fixture Lead' };
    },
    async settle(...args) { assert.deepEqual(args, ['event', 'unknown', 'PROVIDER_OUTCOME_UNKNOWN']); },
    async transport() { sends++; throw new DOMException('fixture timeout', 'TimeoutError'); },
  };
  assert.equal(await dispatchRemoteStaffNotification('event', config, deps), 'unknown');
  assert.equal(await dispatchRemoteStaffNotification('event', config, deps), 'in-progress');
  assert.equal(sends, 1);
});

const actor = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const org = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const other = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const proof = 'sec01/alislah/interview/21/00000000-0000-4000-8000-000000000001.png';

test('business changes and outbox commit together with tenant, role, proof and duplicate checks', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth; CREATE SCHEMA app_private; CREATE SCHEMA storage; CREATE SCHEMA legacy_documents_private;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
        'SELECT nullif(current_setting(''fixture.actor'', true), '''')::uuid';
      CREATE FUNCTION app_private.session_is_active() RETURNS boolean LANGUAGE sql AS
        'SELECT current_setting(''fixture.active'',true) = ''true''';
      CREATE FUNCTION app_private.employee_account_ready(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true';
      CREATE FUNCTION app_private.workspace_actor() RETURNS jsonb LANGUAGE sql AS
        'SELECT jsonb_build_object(''role'',current_setting(''fixture.role'',true),''organization_id'',current_setting(''fixture.org'',true))';
      CREATE TABLE public.staff_list(id bigint PRIMARY KEY, name text);
      CREATE TABLE public.remote_staff_list(id integer PRIMARY KEY, full_name text, status text, team_leader text, whatsapp_number text, mobile_number text);
      CREATE TABLE public.interview_list(id bigint PRIMARY KEY, result text, staff_ref text, name text, passport text, mobile text, country text, job text, payment_proof_url text);
      CREATE TABLE public.passport_list(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, country text, passport_scan text, unique_id text, name text CHECK (name <> 'Rejected Fixture'), passport_no text, mobile text, category text, staff text, date date, amount numeric, paid numeric, due numeric, status text, medical_status text);
      CREATE TABLE public.work_categories(country text, trade text, rate text);
      CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean);
      CREATE TABLE storage.objects(bucket_id text, name text);
      CREATE TABLE legacy_documents_private.bindings(bucket text, object_name text, company text, record_type text, record_id bigint, purpose text, source text, created_by uuid, created_at timestamptz DEFAULT now());
      INSERT INTO staff_list VALUES (1,'Fixture Lead');
      INSERT INTO remote_staff_list VALUES (11,'Fixture Staff','Pending',NULL,'01700000000',NULL);
      INSERT INTO interview_list VALUES (21,'Sent to HQ','Fixture Staff','Fixture Candidate','FIXTURE21',NULL,'Fixture Country','Fixture Trade',NULL),
       (22,'Sent to HQ','Fixture Staff','Rejected Fixture','FIXTURE22',NULL,'Fixture Country','Fixture Trade',NULL);
      INSERT INTO work_categories VALUES ('Fixture Country','Fixture Trade','120');
      INSERT INTO storage.buckets VALUES ('payment_proofs',false), ('tickets',false);
      CREATE TABLE app_organizations(id uuid PRIMARY KEY, active boolean);
      CREATE TABLE app_private.legacy_workspace_scope(organization_id uuid);
      CREATE TABLE app_memberships(user_id uuid, organization_id uuid, legacy_id text, portal text, legacy_table text, active boolean, verified_at timestamptz, permissions text[]);
      CREATE TABLE agent_list(id bigint PRIMARY KEY, full_name text, status text);
      INSERT INTO app_organizations VALUES ('${org}', true), ('${other}', true);
      INSERT INTO app_private.legacy_workspace_scope VALUES ('${org}');
      INSERT INTO agent_list VALUES (31, 'Fixture Agent', 'Approved'), (32, 'Other Fixture Agent', 'Approved');
      INSERT INTO app_memberships VALUES
        ('${actor}','${org}','31','agent','agent_list',true,now(),ARRAY['portal.agent']),
        ('${other}','${org}','32','agent','agent_list',true,now(),ARRAY['portal.agent']);
      INSERT INTO storage.objects VALUES ('payment_proofs','${proof}');
      INSERT INTO legacy_documents_private.bindings VALUES ('payment_proofs','${proof}','alislah','interview',21,'commission-proof','reserved','${actor}');
      SET fixture.actor = '${actor}'; SET fixture.active = 'true'; SET fixture.role = 'Admin'; SET fixture.org = '${org}';
    `);
    await db.exec(await read('supabase/reviewed-auth/security-sprint-01/remote-staff.sql'));
    const action = async (kind, id, leader = null, path = null, organization = org) =>
      (await db.query('SELECT public.app_remote_staff_action($1,$2,$3,$4,$5) AS event', [organization,kind,id,leader,path])).rows[0].event;
    await db.exec(await read('supabase/reviewed-auth/security-sprint-01/storage-compatibility.sql'));
    await db.exec('SET ROLE authenticated');
    await assert.rejects(action('approve', 11, 'Fixture Lead', null, other), /RESOURCE_ACCESS_DENIED/);
    await db.exec("SET fixture.role = 'HR'");
    await assert.rejects(action('approve', 11, 'Fixture Lead'), /RESOURCE_ACCESS_DENIED/);
    await db.exec("SET fixture.role = 'Admin'; SET fixture.active = 'false'");
    await assert.rejects(action('approve', 11, 'Fixture Lead'), /RESOURCE_ACCESS_DENIED/);
    await db.exec("SET fixture.active = 'true'");
    const approval = await action('approve', 11, 'Fixture Lead');
    assert.deepEqual(await action('approve', 11, 'Fixture Lead'), approval);
    await assert.rejects(action('medical-fit', 22), /check constraint/);
    const fit = await action('medical-fit', 21);
    await assert.rejects(action('clear-commission', 21, null, 'other-proof.png'), /DOCUMENT_ACCESS_DENIED/);
    await assert.rejects(db.query("SELECT public.app_withdrawal_proof_reserve($1,21,'png')",[other]), /RESOURCE_ACCESS_DENIED/);
    const reserved = (await db.query("SELECT public.app_withdrawal_proof_reserve($1,21,'png') AS proof",[org])).rows[0].proof;
    assert.match(reserved.name,/^sec01\/alislah\/interview\/21\//);
    const payment = await action('clear-commission', 21, null, proof);
    await assert.rejects(db.query('SELECT public.app_remote_staff_claim_notification($1)', [payment.eventId]), /permission denied/);
    await db.exec('RESET ROLE; SET ROLE service_role');
    for (const event of [approval, fit, payment]) {
      const result = await db.query('SELECT public.app_remote_staff_claim_notification($1) AS claim', [event.eventId]);
      assert.equal(result.rows[0].claim.phone, '01700000000');
      assert.equal((await db.query('SELECT public.app_remote_staff_claim_notification($1) AS claim', [event.eventId])).rows[0].claim, null);
      await db.query("SELECT public.app_remote_staff_settle_notification($1,'unknown','PROVIDER_OUTCOME_UNKNOWN',NULL)", [event.eventId]);
      assert.equal((await db.query('SELECT public.app_remote_staff_claim_notification($1) AS claim', [event.eventId])).rows[0].claim, null);
    }
    await db.exec('RESET ROLE');
    assert.deepEqual((await db.query('SELECT result FROM interview_list ORDER BY id')).rows, [{result:'Commission Cleared'},{result:'Sent to HQ'}]);
    const passports = (await db.query('SELECT passport_no,amount,medical_status FROM passport_list')).rows;
    assert.deepEqual(passports, [{passport_no:'FIXTURE21',amount:'120',medical_status:'FIT'}]);
    assert.equal((await db.query('SELECT count(*)::int n FROM app_private.remote_staff_notifications')).rows[0].n, 3);
    assert.equal((await db.query("SELECT source FROM legacy_documents_private.bindings WHERE object_name=$1",[proof])).rows[0].source,'linked');

    await db.exec('SET ROLE authenticated');
    const reserveDraft = id => db.query("SELECT public.app_agent_passport_draft_reserve($1,'png') AS draft",[id]);
    await assert.rejects(reserveDraft(other), /DOCUMENT_ACCESS_DENIED/);
    const draft = (await reserveDraft(org)).rows[0].draft;
    const commitDraft = () => db.query("SELECT public.app_agent_passport_draft_commit($1,$2,'Test Passport','FIXTURE31','Fixture Country','Fixture Trade') AS saved",[org,draft.id]);
    const readDraft = () => db.query('SELECT public.app_agent_passport_document_access($1,$2) AS document',[org,draft.objectName]);
    await assert.rejects(commitDraft(), /DOCUMENT_ACCESS_DENIED/);
    await assert.rejects(readDraft(), /DOCUMENT_ACCESS_DENIED/);
    await db.exec('RESET ROLE');
    await db.query("INSERT INTO storage.objects VALUES ('tickets',$1)",[draft.objectName]);
    await db.exec(`SET ROLE authenticated; SET fixture.actor = '${other}'`);
    await assert.rejects(commitDraft(), /DOCUMENT_ACCESS_DENIED/);
    await db.exec(`SET fixture.actor = '${actor}'`);
    const saved = (await commitDraft()).rows[0].saved;
    assert.deepEqual((await commitDraft()).rows[0].saved,saved);
    assert.equal((await readDraft()).rows[0].document.name,draft.objectName);
    await db.exec(`SET fixture.actor = '${other}'`);
    await assert.rejects(readDraft(), /DOCUMENT_ACCESS_DENIED/);
    await db.exec('RESET ROLE');
    const inserted = await db.query('SELECT staff, amount, due, status FROM passport_list WHERE id=$1',[saved.recordId]);
    assert.deepEqual(inserted.rows,[{staff:'Fixture Agent',amount:'120',due:'120',status:'Pending'}]);
  } finally { await db.close(); }
});
