import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const base = new URL('../../supabase/destination-migrations/', import.meta.url);
const version = '20261118191200_company_row_helpers.sql';
const read = path => readFileSync(new URL(path, base), 'utf8');
const projects = JSON.parse(read('connection-install-manifest.json')).projects;
const present = 'paid_services_private.present(paid_services_private.requests)';
const expected = '44f4eac2d892f36739047990ac7bb4be';
const expectedLabel = '2fcc5a5266466021bdb3a41099c21a80';
// This October function was retained on SRP, with its owner-only ACL and original OID.
const priorSrpBody = read('thawabet/' + version)
  .match(/EXECUTE \$install\$(CREATE FUNCTION paid_services_private\.present[\s\S]*?)\$install\$;/)[1];

async function fails(db, sql, message) {
  await assert.rejects(db.exec(sql), error => error.message.includes(message));
  await db.exec('ROLLBACK');
}

for (const [company, {projectRef}] of Object.entries(projects)) {
  test(company + ' formats supplied receipt and service rows; verified functions stay owner-only', async () => {
    const db = new PGlite();
    try {
      const install = read(company + '/' + version);
      const verify = read(company + '/verify/' + version);
      await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);
        CREATE SCHEMA paid_services_private; CREATE SCHEMA receipt_accounts_private;
        CREATE TABLE paid_services_private.requests(id uuid, company text, service text, amount int,
          candidate_name text, passport_no text, passport_id bigint, document_path text,
          payment_state text, work_state text, created_at timestamptz, invoice_id text, payment_url text);
        CREATE TABLE receipt_accounts_private.accounts(bank_name text, account_name text, account_number text);
      `);
      await fails(db, install, 'DESTINATION_BINDING_MISMATCH');
      await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)', [company, projectRef]);
      const state = async () => (await db.query(
        'SELECT p.oid::text AS id,p.proacl::text AS acl,md5(pg_get_functiondef(p.oid)) AS hash FROM pg_proc p WHERE p.oid=to_regprocedure($1)', [present]
      )).rows[0];
      let prior;
      if (company === 'srp') {
        await fails(db, install, 'PREEXISTING_SRP_PRESENT_MISSING');
        await db.exec(priorSrpBody + '; REVOKE ALL ON FUNCTION ' + present + ' FROM PUBLIC,anon,authenticated,service_role');
        prior = await state();
        assert.equal(prior.hash, expected);
        assert.equal(prior.acl, '{postgres=X/postgres}');
      }
      await db.exec(install);
      const first = await state();
      await db.exec(install);
      assert.deepEqual(await state(), first);
      if (prior) assert.deepEqual(first, prior);
      const check = (await db.exec(verify)).flatMap(r => r.rows);
      assert.equal(check.length, 2);
      assert.deepEqual(check.map(r => r.actual_hash), [expected, expectedLabel]);
      assert.ok(check.every(r => r.company === company && r.project_ref === projectRef && r.verified_owner_only && Number(r.attached_triggers) === 0));
      const prepared = {company,service:'medical',document_path:'fictional-path',payment_url:'forbidden-field',passport_id:'123'};
      const record = (await db.query('SELECT paid_services_private.present(jsonb_populate_record(NULL::paid_services_private.requests,$1::jsonb)) AS r',
        [JSON.stringify(prepared)])).rows[0].r;
      assert.deepEqual(Object.keys(record).sort(), ['id','company','service','amount','candidate_name','passport_no','passport_id','has_document','payment_state','work_state','created_at','invoice_id'].sort());
      assert.equal(record.passport_id, '123');
      assert.equal(record.has_document, true);
      const display = await db.query("SELECT receipt_accounts_private.label(row('Fixture Bank','Fixture Account','TEST-001')::receipt_accounts_private.accounts) AS label");
      assert.equal(display.rows[0].label, 'Fixture Bank — Fixture Account — TEST-001');
      const rowCounts = (await db.query('SELECT (SELECT count(*) FROM receipt_accounts_private.accounts) AS accounts,(SELECT count(*) FROM paid_services_private.requests) AS requests')).rows[0];
      assert.equal(Number(rowCounts.accounts) + Number(rowCounts.requests), 0);
      await db.exec('GRANT EXECUTE ON FUNCTION ' + present + ' TO authenticated');
      await fails(db, install, 'ROW_HELPER_CONTRACT_CONFLICT');
      assert.equal((await state()).id, first.id);
    } finally {
      await db.close();
    }
  });
}
