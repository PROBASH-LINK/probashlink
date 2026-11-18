import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {read, projects} from '../fixtures/native-operations-project.mjs';

const migration = '20261119034000_native_finance_core.sql';
for (const c of ['mahmuda', 'ayman']) {
  test(c + ' local pricing, restricted ledger, receipt allocation, replay and drift', async () => {
    const db = new PGlite();
    try {
      const ns = c + '_private';
      const setup = read(c + '/20261118184959_company_business_tables.sql');
      const key = projects[c].projectRef ?? projects[c];
      await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text); CREATE SCHEMA ' + c + '; CREATE SCHEMA ' + ns);
      const needed = new Set(['finance_events','finance_settings','finance_policy_versions','finance_passports','finance_payments','finance_services','finance_costs','finance_adjustments','finance_office_costs','finance_service_refunds','passport_list','money_receipts']);
      for (const m of setup.matchAll(/CREATE TABLE "([^"]+)"\."([^"]+)" \([\s\S]*?\n\);/g)) {
        if (needed.has(m[2]) && [ns,c].includes(m[1])) {
          await db.exec(m[0] + ' ALTER TABLE ' + m[1] + '.' + m[2] + ' ENABLE ROW LEVEL SECURITY');
        }
      }
      const install = read(c + '/' + migration);
      await assert.rejects(db.exec(install), /FINANCE_PROJECT_MISMATCH/);
      await db.exec('ROLLBACK');
      await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[c,key]);
      // The hosting database supplies the verified effective views and ledger key.
      for (const m of read(c + '/20261118191145_finance_effective_views.sql').matchAll(/CREATE VIEW [\s\S]*?;/g)) await db.exec(m[0]);
      await db.exec('ALTER TABLE ' + ns + '.finance_events ADD PRIMARY KEY(event_key)');
      await db.exec(install);
      await db.exec(install);
      const checks = (await db.query(read(c + '/verify/' + migration))).rows;
      assert.equal(checks.length,13);
      assert.ok(checks.every(r=>r.project_matches && r.definition_matches && r.owner_matches && r.grants_match));
      const rates = {baseAmount:431,medicalFee:32,takamulNormalFee:43,takamulPremiumFee:54,trainingFee:65,manpowerFee:76,medicalCost:300};
      const price = 'SELECT public.app_' + c + '_public_pricing() AS price';
      assert.equal((await db.query(price)).rows[0].price,null);
      await db.query('INSERT INTO ' + ns + ".finance_policy_versions(id,version,terms,effective_at,reason) VALUES(gen_random_uuid(),'fixture',$1,now(),'fixture')",[JSON.stringify(rates)]);
      await db.exec('INSERT INTO ' + ns + '.finance_settings(singleton,enabled) VALUES(true,false)');
      assert.equal((await db.query(price)).rows[0].price,null);
      await db.exec('UPDATE ' + ns + '.finance_settings SET enabled=true');
      await db.exec('SET ROLE anon');
      assert.deepEqual((await db.query(price)).rows[0].price,{policyVersion:'fixture',baseFee:431,medicalFee:32,takamulNormalFee:43,takamulPremiumFee:54,trainingFee:65,manpowerFee:76});
      await assert.rejects(db.query('SELECT ' + ns + '.finance_private_summary(NULL)'), /permission denied/);
      await db.exec('RESET ROLE');
      await db.exec('INSERT INTO ' + ns + ".finance_passports(passport_id,policy_version,staff_id,staff_label,entered_by,opening_base_paid) VALUES(1,'fixture',2,'test',gen_random_uuid(),30)");
      await db.exec('INSERT INTO ' + c + ".money_receipts(id,voucher_no,date,passport_id,status,purpose,amount) OVERRIDING SYSTEM VALUE VALUES(1,'SYN1',current_date,1,'Approved','Visa Payment',100),(2,'SYN2',current_date,1,'Pending','Visa Payment',85),(3,'SYN3',current_date,1,'Approved','Medical Fee',90)");
      const event = 'SELECT ' + ns + ".finance_event('refund:fixture',1,NULL,'base_refund','fixture',12,NULL,'fixture')";
      await db.exec(event); await db.exec(event);
      assert.equal(Number((await db.query('SELECT ' + ns + '.finance_base_paid(1) AS paid')).rows[0].paid),118);
      assert.equal((await db.query('SELECT count(*)::int n FROM ' + ns + '.finance_events')).rows[0].n,1);
      await db.exec('GRANT EXECUTE ON FUNCTION ' + ns + '.finance_base_paid(bigint) TO authenticated');
      await assert.rejects(db.exec(install), /NATIVE_FINANCE_CORE_DRIFT/);
      await db.exec('ROLLBACK');
    } finally { await db.close(); }
  });
}
