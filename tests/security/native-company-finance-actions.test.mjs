import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {projects, read} from '../fixtures/native-operations-project.mjs';

const version = '20261119041000_native_finance_actions.sql';
const actor = '00000000-0000-4000-8000-000000000011';
const service = '00000000-0000-4000-8000-000000000022';
const document = '00000000-0000-4000-8000-000000000033';
const bytes = Buffer.from('synthetic offline payment slip');
const sha = createHash('sha256').update(bytes).digest('hex');
for (const company of ['mahmuda','ayman']) {
  test(company+' closed finance RPCs preserve exact native document, actor, retry and checkout rules', async () => {
    const db = new PGlite();
    const ns = company+'_private';
    const sql = name => read(company+'/'+name);
    const rpc = 'public.app_'+company+'_finance_';
    const migration = sql(version);
    try {
      await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);
        CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
        CREATE SCHEMA app_private; CREATE SCHEMA paid_services_private; CREATE SCHEMA company_binding_private;
        CREATE SCHEMA ${company}; CREATE SCHEMA ${ns};`);
      await assert.rejects(db.exec(migration),/FINANCE_PROJECT_MISMATCH/);
      await db.exec('ROLLBACK');
      await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[company,projects[company].projectRef ?? projects[company]]);
      for (const match of sql('20261118184959_company_business_tables.sql').matchAll(/CREATE TABLE "([^"]+)"\."([^"]+)" \([\s\S]*?\n\);/g)) {
        if ([company, ns].includes(match[1]) && (match[2].startsWith('finance_') ||
          ['operations_details','memberships','money_receipts','passport_list','passport_costs','staff_list'].includes(match[2]))) {
          await db.exec(match[0]+' ALTER TABLE '+match[1]+'.'+match[2]+' ENABLE ROW LEVEL SECURITY');
        }
      }
      for (const match of sql('20261118185000_company_module_structures.sql')
        .matchAll(/CREATE TABLE paid_services_private\.(payments|requests) \([\s\S]*?\n  \);/g)) {
        await db.exec(match[0]+' ALTER TABLE paid_services_private.'+match[1]+' ENABLE ROW LEVEL SECURITY');
      }
      const foreignKeys = sql('20261118184959_company_business_tables.sql').split('\n')
        .filter(line=>line.startsWith('ALTER TABLE "'+ns+'"."finance_') && line.includes(' REFERENCES auth.users(id);'));
      assert.ok(foreignKeys.length>=12);
      for (const constraint of foreignKeys) await db.exec(constraint);
      for (const match of sql('20261118191145_finance_effective_views.sql').matchAll(/CREATE VIEW [\s\S]*?;/g)) await db.exec(match[0]);
      await db.exec(sql('20261118184958_company_scalar_helpers.sql'));
      await db.exec(sql('20261119034000_native_finance_core.sql'));
      await db.exec(sql('20261119022000_company_merchant_origin.sql'));
      await assert.rejects(db.exec(migration),/FINANCE_ACTION_DEPENDENCIES_MISSING/);
      await db.exec('ROLLBACK');
      // Isolated synthetic identity fixtures. Only the verified fixture actor owns passport 101.
      await db.exec(`CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT current_setting('fixture.actor')::uuid$$;
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('role',current_setting('fixture.role'))$$;
        CREATE FUNCTION app_private.staff_edit_aliases(text,bigint) RETURNS text[] LANGUAGE sql AS $$SELECT ARRAY[]::text[]$$;
        CREATE FUNCTION ${ns}.staff_role(uuid) RETURNS text LANGUAGE sql AS $$
          SELECT CASE WHEN $1='${actor}' AND current_setting('fixture.active')='yes' THEN 'staff' END$$;
        CREATE FUNCTION ${ns}.finance_actor() RETURNS uuid LANGUAGE plpgsql AS $$BEGIN
          IF ${ns}.staff_role(auth.uid()) IS NULL THEN RAISE EXCEPTION 'COMPANY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
          RETURN auth.uid(); END$$;
        CREATE FUNCTION ${ns}.finance_can_view(uuid,bigint) RETURNS boolean LANGUAGE sql AS $$SELECT ${ns}.staff_role($1) IS NOT NULL AND $2=101$$;
        CREATE FUNCTION ${ns}.finance_can_operate(uuid,bigint) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
        CREATE FUNCTION ${ns}.finance_is_master(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
        ALTER TABLE ${ns}.finance_documents ADD PRIMARY KEY(id);
        ALTER TABLE ${ns}.finance_events ADD PRIMARY KEY(event_key);
        ALTER TABLE ${ns}.finance_payments ADD PRIMARY KEY(service_id);
        SET fixture.role='service_role'; SET fixture.active='yes'; SET fixture.actor='${actor}';`);
      await db.exec(migration);
      await db.exec(migration);
      const actual = (await db.query(sql('verify/'+version))).rows;
      assert.equal(actual.length,15);
      assert.ok(actual.every(row=>row.closed_grants && row.owner_matches && row.project_matches && row.definition_matches));
      await db.exec(`INSERT INTO ${ns}.finance_settings(singleton,enabled) VALUES(true,true)`);
      const seedService = `INSERT INTO ${ns}.finance_services(id,passport_id,service,cycle,amount,created_by,max_bookings,policy_id)
          VALUES('${service}',101,'training',1,200,'${actor}',1,gen_random_uuid())`;
      await assert.rejects(db.exec(seedService),error=>error.code==='23503');
      await db.query('INSERT INTO auth.users(id) VALUES($1)',[actor]);
      await db.exec(seedService);
      const reserve = (hash=sha) => db.query('SELECT '+rpc+'document_reserve($1,$2,$3,$4,$5,$6) AS file',
        [actor,service,document,'application/pdf',bytes.length,hash]);
      for (const role of ['anon','authenticated','service_role']) {
        await db.exec('SET ROLE '+role);
        await assert.rejects(reserve(),/permission denied/);
        await db.exec('RESET ROLE');
      }
      const expectedPath = [company,service,document+'.pdf'].join('/');
      const first = (await reserve()).rows[0].file;
      assert.equal(first.path, expectedPath);
      assert.equal(first.bucket,company+'-finance-documents');
      assert.deepEqual((await reserve()).rows[0].file,first);
      await assert.rejects(reserve('f'.repeat(64)),/DOCUMENT_REQUEST_CONFLICT/);
      const readDoc = id => db.query('SELECT '+rpc+'document_read($1,$2,$3) AS file',[id,service,document]);
      await assert.rejects(readDoc(actor),/DOCUMENT_ACCESS_DENIED/);
      await assert.rejects(db.query('SELECT '+rpc+'document_commit($1,$2,$3,$4)',[actor,service,document,'f'.repeat(64)]),/DOCUMENT_BINDING_MISMATCH/);
      await db.query('SELECT '+rpc+'document_commit($1,$2,$3,$4)',[actor,service,document,sha]);
      assert.equal((await readDoc(actor)).rows[0].file.sha256,sha);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM '+ns+'.finance_documents')).rows[0].n,1);
      await db.exec(`INSERT INTO ${company}.passport_list(id,name,passport_no) OVERRIDING SYSTEM VALUE VALUES(101,'Synthetic','TEST101');
        INSERT INTO ${ns}.finance_passports(passport_id,policy_version,staff_id,staff_label,entered_by)
        VALUES(101,'fixture',11,'fixture','${actor}')`);
      const readFinance = id => db.query('SELECT '+rpc+'read($1) AS value',[id]);
      assert.deepEqual((await readFinance(101)).rows[0].value.passports.map(row=>row.id),[101]);
      await assert.rejects(readFinance(102),/PASSPORT_ACCESS_DENIED/);
      const request = '00000000-0000-4000-8000-000000000044';
      const input = {passportId:101,serviceId:service,documentRef:document,reference:'SYNTHETIC-MANUAL-01'};
      const manual = (payload,revision) => db.query('SELECT '+rpc+"command($1,'submit_manual_payment',$2,$3) AS value",[request,payload,revision]);
      await db.exec('BEGIN');
      await assert.rejects(manual(input,9),/RECORD_CHANGED/);
      await db.exec('ROLLBACK');
      await db.exec('BEGIN');
      const saved = (await manual(input,1)).rows[0].value;
      assert.equal(saved.saved,true);
      assert.equal(saved.service.paymentState,'manual_submitted');
      assert.deepEqual((await manual(input,1)).rows[0].value,saved);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM '+ns+'.finance_requests')).rows[0].n,1);
      assert.equal((await readFinance(101)).rows[0].value.services[0].paymentState,'manual_submitted');
      await assert.rejects(manual({...input,reference:'OTHER-SYNTHETIC'},1),/REQUEST_CONFLICT/);
      await db.exec('ROLLBACK');
      await assert.rejects(readDoc(document),/SERVER_ACTOR_REQUIRED/);
      await db.exec("SET fixture.active='no'");
      await assert.rejects(readDoc(actor),/SERVER_ACTOR_REQUIRED/);
      await assert.rejects(readFinance(101),/COMPANY_ACCESS_DENIED/);
      await db.exec("SET fixture.active='yes'");
      await assert.rejects(db.query('SELECT '+rpc+'checkout_pending($1,$2,$3)',[actor,service,'?']),/INVALID_INVOICE/);
      const claim = (await db.query('SELECT '+rpc+'checkout_claim($1,$2,$3) AS value',[actor,service,document])).rows[0].value;
      assert.equal(claim.state,'claimed');
      const ready = url => db.query('SELECT '+rpc+'checkout_ready_bound($1,$2,$3,$4) AS ok',[actor,service,claim.nonce,url]);
      const origin = 'https://'+company+'.example.invalid';
      const link = origin+'/payment/SYNTHETIC0001';
      await assert.rejects(ready(link),/INVALID_CHECKOUT_URL/);
      await db.query("INSERT INTO company_binding_private.payment_merchant(module,origin) VALUES('finance',$1)",[origin]);
      await assert.rejects(ready(link.replace(company,'unbound')),/INVALID_CHECKOUT_URL/);
      assert.equal((await ready(link)).rows[0].ok,true);
      const payment = {amount:200,status:'COMPLETED',invoice_id:'SYNTHETIC0001',transaction_id:'FIXTURE-01',payment_method:'test',fee_minor:0,charged_minor:20000};
      const post = data => db.query('SELECT '+rpc+'checkout_settle($1,$2,$3,$4) AS receipt',[actor,service,claim.nonce,data]);
      await assert.rejects(post({...payment,amount:199}),/INVALID_COMPLETED_PAYMENT/);
      const settled = (await post(payment)).rows[0].receipt;
      assert.equal(settled.paymentState,'paid');
      assert.deepEqual((await post(payment)).rows[0].receipt,settled);
      await assert.rejects(post({...payment,transaction_id:'FIXTURE-02'}),/PAYMENT_CONFLICT/);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM '+ns+'.finance_payments')).rows[0].n,1);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM '+ns+'.finance_events')).rows[0].n,1);
      await db.exec('GRANT EXECUTE ON FUNCTION '+rpc+'document_read(uuid,uuid,uuid) TO service_role');
      await assert.rejects(db.exec(migration),/NATIVE_FINANCE_ACTION_DRIFT/);
      await db.exec('ROLLBACK');
    } finally { await db.close(); }
  });
}
