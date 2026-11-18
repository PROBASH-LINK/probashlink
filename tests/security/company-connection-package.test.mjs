import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const base = new URL('../../supabase/destination-migrations/', import.meta.url);
const read = path => readFileSync(new URL(path, base), 'utf8');
const manifest = JSON.parse(read('connection-install-manifest.json'));
const classify = read('verify/company-business-connection-compatibility.sql');
const legacy = read('20261118174325_company_business_binding.sql');
const hash = sql => createHash('sha256').update(sql).digest('hex');

async function fixture(db) {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT '{}'::jsonb$$;
    CREATE SCHEMA lead_inbox;
    CREATE TABLE lead_inbox.installation(singleton boolean PRIMARY KEY,agency text,project_ref text);
    INSERT INTO lead_inbox.installation VALUES(true,'unverified','unverified');`);
}

async function state(db) {
  const result = await db.exec(classify);
  return result.flatMap(q => q.rows).find(row => row.contract_state).contract_state;
}

async function refuses(db, sql, check) {
  await assert.rejects(db.exec(sql), check);
  await db.exec('ROLLBACK');
}

for (const [company, project] of Object.entries(manifest.projects)) {
  test(company + ' preserves the project-bound connection and keeps historical contracts separate', async () => {
    const sql = read(company + '/' + project.install);
    const verify = read(company + '/' + project.verification);
    assert.equal(hash(sql), project.installSha256);
    assert.equal(hash(verify), project.verificationSha256);
    for (const original of ['scoped', 'legacy']) {
      const db = new PGlite();
      try {
        await fixture(db);
        assert.equal(await state(db), 'unverified_project');
        await refuses(db, sql, e => e.message === 'WRONG_DESTINATION_PROJECT');
        await db.query('UPDATE lead_inbox.installation SET agency=$1,project_ref=$2', [company, project.projectRef]);
        assert.equal(await state(db), 'absent');
        await db.exec(original === 'scoped' ? sql : legacy);
        const expected = original === 'scoped' ? 'scoped_base' : 'legacy_broad_review';
        assert.equal(await state(db), expected);
        const results = (await db.exec(verify)).flatMap(q => q.rows);
        const mapping = results.find(r => r.company === company);
        assert.equal(mapping.project_ref, project.projectRef);
        assert.equal(mapping.binding_rls, true);
        assert.equal(Number(mapping.enabled_mappings), 0);
        assert.equal(Number(mapping.foreign_mappings), 0);
        const rpc = results.find(r => r.proname === 'company_business_binding');
        assert.equal(rpc.fingerprint, '4ac63de1ee17ffd1d32fc30ebcf8c174');
        assert.equal(rpc.security_definer, false);
        assert.equal(rpc.anon_execute, false);
        assert.equal(rpc.authenticated_execute, true);

        const actor = '00000000-0000-4000-8000-000000000001';
        await db.query(`INSERT INTO company_binding_private.member(company,project_ref,subject,
          identity_scope,company_role,central_staff,target_staff) VALUES($1,$2,$3,'company','staff','fixture','fixture')`,
        [company, project.projectRef, actor]);
        await refuses(db, sql, e => e.message === 'EXISTING_CONNECTION_CONTRACT_VERIFY_FIRST');
        if (original === 'scoped') await refuses(db, legacy, e => e.code === '42P06');
        assert.equal(await state(db), expected);
        assert.deepEqual((await db.query(
          'SELECT subject::text,enabled FROM company_binding_private.member'
        )).rows, [{subject: actor, enabled: false}]);
        if (original === 'scoped') {
          await db.exec('REVOKE SELECT ON company_binding_private.member FROM authenticated');
          assert.equal(await state(db), 'existing_contract_review');
          await db.exec('GRANT SELECT ON company_binding_private.member TO authenticated');
          await db.exec('DROP POLICY own_verified_binding ON company_binding_private.member');
          assert.equal(await state(db), 'existing_contract_review');
        }
      } finally {
        await db.close();
      }
    }
  });
}
