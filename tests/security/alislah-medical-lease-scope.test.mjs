import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

// Use the committed LF form when PostgreSQL hashes the fixture definitions.
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const previous = read('../../supabase/migrations/20261119022002_company_medical_delivery_candidates.sql');
const marker = previous.split('EXECUTE $ddl$')[1].split('$ddl$;')[0];
const migration = read('../../supabase/migrations/20261119022003_alislah_medical_lease_scope.sql');
const captured = read('../fixtures/alislah-medical-claim-catalog.sql');
const kinds = ['receipt', 'slip'];

async function prepare(db) {
  await db.exec(`CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA lead_inbox;
    CREATE TABLE lead_inbox.installation(singleton bool, agency text);
    CREATE SCHEMA medical_payments_private;
    CREATE TABLE medical_payments_private.payments(id uuid);
    CREATE TABLE public.passport_reader_files(id uuid);`);
  for (const kind of kinds) {
    await db.exec(`CREATE TABLE medical_payments_private.${kind}_deliveries(
      payment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company text, state text, attempts int,
      lease_token uuid, lease_until timestamptz, error_code text, created_at timestamptz DEFAULT now());
      CREATE TABLE medical_payments_private.${kind}_delivery_settings(company text, enabled boolean);
      INSERT INTO medical_payments_private.${kind}_delivery_settings VALUES('alislah',true);`);
  }
  await db.exec(marker);
  await db.exec(captured);
}
const catalog = `SELECT p.oid, p.proname, p.proowner::regrole::text AS owner, p.proacl::text AS acl, md5(pg_get_functiondef(p.oid)) AS hash
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN('app_medical_receipt_claim','app_medical_slip_claim') ORDER BY p.proname`;

test('repair keeps role, OID and job selection while expiring only AL receipt and slip leases', async () => {
  const db = new PGlite();
  try {
    await prepare(db);
    const original = (await db.query(catalog)).rows;
    for (const kind of kinds) {
      await db.exec(`INSERT INTO medical_payments_private.${kind}_deliveries(company,state,attempts,lease_until)
        SELECT company,state,6,now()-interval '1 hour' FROM unnest(ARRAY['alislah','srp','mahmuda']) company
        CROSS JOIN unnest(ARRAY['claimed','sending']) state;`);
    }
    await db.exec(migration);
    await db.exec(migration);
    const after = (await db.query(catalog)).rows;
    for (let i = 0; i < kinds.length; i++) {
      const {hash, ...details} = after[i];
      assert.deepEqual({...details,hash:original[i].hash},original[i]);
      assert.equal(hash, ['28fad8e7b7527b86a729ddde27f3c285','33743a15b6b757bc88874e8d25367beb'][i]);
    }
    for (const kind of kinds) {
      const rows = () => db.query(`SELECT company, array_agg(state ORDER BY state) states
        FROM medical_payments_private.${kind}_deliveries GROUP BY company ORDER BY company`);
      assert.deepEqual((await rows()).rows.map(r => r.states), [['claimed','sending'],['claimed','sending'],['claimed','sending']]);
      await db.exec('SET ROLE authenticated');
      await assert.rejects(db.query(`SELECT public.app_medical_${kind}_claim();`),/permission denied/);
      await db.exec('RESET ROLE; SET ROLE service_role');
      assert.equal((await db.query(`SELECT public.app_medical_${kind}_claim() AS job`)).rows[0].job,null);
      await db.exec('RESET ROLE');
      assert.deepEqual((await rows()).rows, [
        {company:'alislah',states:['failed','uncertain']},
        {company:'mahmuda',states:['claimed','sending']},
        {company:'srp',states:['claimed','sending']}
      ]);
    }
  } finally { await db.close(); }
});

test('wrong project and unexpected grant stop repair and roll both definitions back',async()=>{
  const db = new PGlite();
  try {
    await prepare(db);
    const originals = (await db.query(catalog)).rows;
    await db.exec("INSERT INTO lead_inbox.installation VALUES(true,'srp')");
    await assert.rejects(db.exec(migration),/WRONG_AL_MEDICAL_PROJECT/);
    await db.exec('ROLLBACK; DELETE FROM lead_inbox.installation; GRANT EXECUTE ON FUNCTION public.app_medical_slip_claim() TO authenticated;');
    await assert.rejects(db.exec(migration),/AL_MEDICAL_CLAIM_AUTHORIZATION_CHANGED/);
    await db.exec('ROLLBACK');
    assert.deepEqual((await db.query(catalog)).rows.map(r => r.hash), originals.map(r => r.hash));
  } finally { await db.close(); }
});
