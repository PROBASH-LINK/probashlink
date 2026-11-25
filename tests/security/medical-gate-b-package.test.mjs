import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {buildGateBPackage} from '../../scripts/medical/gate-b-package.mjs';
import {medicalPostgresConfigured,withMedicalPostgres} from './medical-postgres-fixture.mjs';

const fixture = name => readFile(new URL('../fixtures/medical-gate-b-'+name+'.sql',import.meta.url),'utf8');
const schemas = ['medical_authority','medical_documents_review','medical_storage','medical_finance_source','medical_finance_review'];
test('the exact Gate B SQL bundle rolls back on receipt contention, then installs once with grants closed',
  {skip: !medicalPostgresConfigured && 'Requires native disposable PostgreSQL'},async () => {
    const {sql,manifest,sha256} = await buildGateBPackage();
    const recorded = await readFile(new URL('../../docs/medical/gate-b-migration-manifest.md',import.meta.url),'utf8');
    for (const hash of [sha256,...manifest.map(file=>file.sha256)]) assert.ok(recorded.includes(hash),'review manifest omits '+hash);
    await withMedicalPostgres(2,async ([operator,legacy])=>{
      await operator.query(await fixture('authority'));
      await operator.query(await fixture('finance'));
      // The two captured legacy definitions reference other unmodified report schemas.
      await operator.query('set check_function_bodies=off');
      await operator.query(await fixture('legacy-receipt-readers'));
      await operator.query('reset check_function_bodies');
      const originalReceipts = async () => (await legacy.query("select to_jsonb(r)-'medical_payment_intent' as row from public.money_receipts r order by id")).rows;
      const before = await originalReceipts();
      assert.ok(before.length>0,'seeded historical receipt required');
      await legacy.query('begin; lock table public.money_receipts in row exclusive mode');
      try {
        await assert.rejects(operator.query(sql),{code:'55P03'});
        await operator.query('rollback');
        const partial = await operator.query("select (select count(*) from pg_namespace where nspname=any($1))::int as schemas, exists(select from pg_roles where rolname='medical_finance_evidence') as worker, exists(select from storage.buckets where id='medical-collection-private') as bucket",[schemas]);
        assert.deepEqual(partial.rows[0],{schemas:0,worker:false,bucket:false});
      } finally {
        await legacy.query('rollback');
      }
      const start = performance.now();
      await operator.query(sql);
      const installMs = Math.round(performance.now()-start);
      assert.equal((await operator.query('select medical_finance_source.readers_ready() as ready')).rows[0].ready,true);
      assert.deepEqual(await originalReceipts(),before);
      assert.equal((await legacy.query('select count(*)::int n from public.money_receipts where medical_payment_intent is not null')).rows[0].n,0);
      const catalog = (await operator.query(`select n.nspname as schema,count(*)::int as tables,
        count(*) filter(where c.relrowsecurity)::int as rls,
        (select count(*)::int from pg_indexes where schemaname=n.nspname) as indexes
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where c.relkind='r' and n.nspname=any($1) group by n.nspname order by 1`,[schemas])).rows;
      assert.equal(catalog.length,schemas.length);
      assert.ok(catalog.every(row=>row.tables===row.rls));
      const unsafe = await operator.query(`select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace
        cross join (values('anon'),('authenticated'),('service_role')) r(role)
        where n.nspname=any($1) and c.relkind='r' and
        (has_table_privilege(r.role,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE') or
        has_any_column_privilege(r.role,c.oid,'INSERT,UPDATE'))`,[schemas]);
      assert.equal(unsafe.rowCount,0);
      const securityDefiners = (await operator.query(`select n.nspname,p.proname,p.proconfig from pg_proc p
        join pg_namespace n on n.oid=p.pronamespace where p.prosecdef and
        (n.nspname=any($1) or (n.nspname='public' and p.proname like 'medical_%'))`,[schemas])).rows;
      assert.ok(securityDefiners.length>0);
      assert.ok(securityDefiners.every(p=>p.proconfig?.includes('search_path=""')));
      const unsafePublic = await operator.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname like 'medical_%' and has_function_privilege('anon',p.oid,'EXECUTE')`);
      assert.equal(unsafePublic.rowCount,0);
      assert.equal((await operator.query("select count(*)::int n from medical_authority.tenant")).rows[0].n,5);
      assert.equal((await operator.query("select count(*)::int n from pg_roles where rolname='medical_finance_evidence' and not rolcanlogin and not rolbypassrls and not rolsuper and not rolinherit")).rows[0].n,1);
      console.log(JSON.stringify({sha256,manifest,catalog,installMs,definers:securityDefiners.length,originalReceipts:before.length}));
    });
  });
