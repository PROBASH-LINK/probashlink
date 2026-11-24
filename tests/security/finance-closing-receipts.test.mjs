import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const forwardUrl = new URL('../../supabase/migrations/20261124040545_master_company_finance_receipts.sql', import.meta.url);
const pin = value => createHash('sha256').update(value).digest('hex');
const sources = [
  ['public.master_company_finance_read(text,text,text)', '276901880ca2166cf917567e62ad797d80cbe7e326a7293115b0ff8db5d71e09'],
  ['finance_workspace_private.actor(text)', '92129f04e50ec3e43f9ccb19916c2b64d1b4bf1a6b558b65519263f17a897be8'],
  ['public.app_alislah_daily_operations(uuid,date,date,text)', '913551094972ba654d9f6427d3ebdca172811db4135a3d61dc2890a14a6c35f5'],
  ['public.company_workspace_report(uuid)', '1ba9fbe61ec1073a19f30da1a0ff825f4e38a20aa7cd056aabd5a00d09b56495'],
  ['public.srp_company_workspace_report(uuid)', '792ba24d0b88e5476d08597181def41be468577be54deabfc3ddf14790397872'],
  ['public.mahmuda_company_workspace_report(uuid)', 'fcd77d6005a9b3c040e508bd23a7de1bbadb4204a459cc47853f51a53130b706'],
  ['public.ayman_company_workspace_report(uuid)', '63374f956de48d9ce9c37efefba75db38fabae55e234bfa11da9765c1b2d11f9'],
];
const agencies = ['alislah','thawabet','srp','mahmuda','ayman'];
const sqlSchema = company => company === 'alislah' ? 'public' : company;
const countries = ['Saudi Arabia','Malaysia','Europe Country','Italy','Romania','Kuwait','Poland','Qatar','Maldives','Dubai (UAE)','Singapore','MAURITIUS','Oman','South Korea','UAE','Laos','Brunei','CROATIA','Bahrain'];
const organization = '10000000-0000-4000-8000-000000000001';
const otherOrganization = '10000000-0000-4000-8000-000000000002';

test('signed receipt aggregate proves 95 scopes, exact BDT cents, ambiguous links, native authority, ACL and catalog drift', async () => {
  const db = new PGlite();
  const value = async (sql, args=[]) => Object.values((await db.query(sql,args)).rows[0])[0];
  const read = (company='alislah',country='Saudi Arabia') => value('select public.master_company_finance_receipts($1,$2)',[company,country]);
  const signature = async name => pin(await value('select pg_get_functiondef($1::regprocedure)',[name]));
  const ddl = await readFile(forwardUrl,'utf8');
  let candidate = ddl;
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA app_private; CREATE SCHEMA finance_workspace_private; CREATE SCHEMA ai_private; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.subject',true),'')::uuid $$;
      CREATE FUNCTION ai_private.is_owner() RETURNS bool LANGUAGE sql STABLE AS $$ SELECT current_setting('test.master',true)='yes' $$;
      CREATE FUNCTION app_private.session_is_active() RETURNS bool LANGUAGE sql STABLE AS $$ SELECT current_setting('test.active',true)='yes' $$;
      CREATE TABLE app_private.legacy_workspace_scope(singleton bool primary key,organization_id uuid);
      INSERT INTO app_private.legacy_workspace_scope VALUES (true,'${organization}');
      CREATE TABLE public.app_record_ownership(table_name text,record_id text,organization_id uuid,verified_at timestamptz,PRIMARY KEY(table_name,record_id));
      SET check_function_bodies = off;`);
    for (const company of agencies) {
      const schema = sqlSchema(company);
      if (company !== 'alislah') await db.exec(`
        CREATE SCHEMA ${schema}; CREATE SCHEMA ${schema}_private;
        CREATE FUNCTION ${schema}_private.require_owner(who uuid) RETURNS void LANGUAGE plpgsql AS $$
          BEGIN IF current_setting('test.denied_agency',true)= '${company}' THEN RAISE insufficient_privilege; END IF; END $$;`);
      await db.exec(`
        CREATE TABLE ${schema}.passport_list(id bigint primary key,target_country text${company === 'alislah' ? ',country text' : ''});
        CREATE TABLE ${schema}.money_receipts(id bigint primary key,passport_id bigint REFERENCES ${schema}.passport_list(id),
          status text,amount numeric${company === 'alislah' ? ',country text' : ''});
        ALTER TABLE ${schema}.passport_list ENABLE ROW LEVEL SECURITY;
        ALTER TABLE ${schema}.money_receipts ENABLE ROW LEVEL SECURITY;`);
    }
    // An optional metadata-only fixture runs the exact seven released definitions. CI substitutes only their fingerprints.
    if (process.env.FINANCE_CLOSING_DEFINITIONS) {
      const definitions = JSON.parse(await readFile(process.env.FINANCE_CLOSING_DEFINITIONS,'utf8'));
      assert.equal(definitions.length,sources.length);
      for (const [,digest] of sources) {
        const entry = definitions.find(row => row.digest === digest);
        assert.ok(entry); assert.equal(pin(entry.ddl),digest);
        await db.exec(entry.ddl);
      }
    } else {
      await db.exec(`CREATE FUNCTION finance_workspace_private.actor(p_company text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
        BEGIN IF p_company <> 'alislah' THEN EXECUTE format('select %I.require_owner($1)',p_company||'_private') USING auth.uid(); END IF; RETURN auth.uid(); END $$;`);
      for (const [source] of sources.filter(x => !x[0].includes('_private.actor'))) {
        await db.exec(`CREATE FUNCTION ${source} RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT '{}'::jsonb $$;`);
      }
      for (const [source,digest] of sources) candidate=candidate.replace(digest,await signature(source));
    }
    await db.exec(candidate);
    await db.exec(`SET test.subject='00000000-0000-4000-8000-000000000001';SET test.active='yes';SET test.master='yes';SET ROLE authenticated;`);
    for (const company of agencies) for (const country of countries) {
      assert.deepEqual(await read(company,country),{company,country,approvedCount:0,unknownCurrencyCount:0,
        unknownAmountCount:0,unresolvedCountryCount:0,unresolvedStatusCount:0,buckets:[{currency:'BDT',count:0,amount:'0.00'}]});
    }
    await db.exec('reset role');
    await db.exec(`INSERT INTO public.passport_list VALUES (1,'Saudi Arabia','Saudi Arabia'),(2,'Malaysia','Malaysia'),
      (3,'Saudi Arabia','Saudi Arabia'),(4,'Italy','Italy');
      INSERT INTO public.money_receipts VALUES (1,1,'Approved',9007199254740992.01,'Saudi Arabia'),
      (2,1,'Approved',0.02,'Saudi Arabia'),(3,2,'Approved',100.00,'Malaysia'),
      (4,1,'Pending',11,'Saudi Arabia'),(5,1,'Reversed',44,'Saudi Arabia'),(6,1,'Cancelled',88,'Saudi Arabia'),
      (7,3,'Approved',50,'Malaysia'),(8,1,'unexpected',88,'Saudi Arabia'),
      (9,1,'Approved',1.011,'Saudi Arabia'),(10,1,'Approved','NaN','Saudi Arabia'),(11,4,'Approved',713,'Italy');
      INSERT INTO public.app_record_ownership SELECT 'money_receipts',id::text,CASE WHEN id=11 THEN '${otherOrganization}' ELSE '${organization}' END::uuid,now() FROM public.money_receipts;
      INSERT INTO public.app_record_ownership SELECT 'passport_list',id::text,CASE WHEN id=4 THEN '${otherOrganization}' ELSE '${organization}' END::uuid,now() FROM public.passport_list;
      INSERT INTO srp.passport_list VALUES(1,'Saudi Arabia'); INSERT INTO srp.money_receipts VALUES(1,1,'Approved',18.07);
      SET ROLE authenticated;`);
    const receipt = await read();
    assert.deepEqual(receipt.buckets,[{currency:'BDT',count:2,amount:'9007199254740992.03'}]);
    assert.equal(receipt.approvedCount,4); assert.equal(receipt.unknownAmountCount,2);
    assert.equal(receipt.unresolvedStatusCount,1); assert.equal(receipt.unresolvedCountryCount,1);
    assert.equal((await read('alislah','Italy')).approvedCount,0);
    assert.equal((await read('alislah','Malaysia')).unresolvedCountryCount,1);
    assert.deepEqual((await read('srp')).buckets,[{currency:'BDT',count:1,amount:'18.07'}]);
    await assert.rejects(read('unknown-agency'),e=>e.code==='22023');
    await assert.rejects(read('srp','All countries'),e=>e.code==='22023');
    await db.exec("SET test.denied_agency='srp'");
    await assert.rejects(read('srp'),e=>e.code==='42501');
    await db.exec("SET test.active='no'");
    await assert.rejects(read(),e=>e.code==='42501');
    await db.exec("SET test.active='yes';SET test.master='no'");
    await assert.rejects(read(),e=>e.code==='42501');
    await db.exec("SET test.master='yes'; SET test.subject=''");
    await assert.rejects(read(),e=>e.code==='42501');
    await db.exec("SET test.subject='00000000-0000-4000-8000-000000000001';RESET ROLE; SET ROLE anon");
    await assert.rejects(read(),e=>e.code==='42501');await db.exec('RESET ROLE;SET ROLE service_role');
    await assert.rejects(read(),e=>e.code==='42501');await db.exec('RESET ROLE');
    await db.exec("UPDATE public.app_record_ownership SET verified_at=NULL WHERE table_name='money_receipts' AND record_id='2'");
    await assert.rejects(read(),e=>e.code==='55000');
    await db.exec("UPDATE public.app_record_ownership SET verified_at=now() WHERE table_name='money_receipts' AND record_id='2'");
    await db.exec("ALTER TABLE thawabet.money_receipts ADD COLUMN currency_code text");
    await assert.rejects(read('thawabet'),e=>e.code==='55000');
    await db.exec("ALTER FUNCTION public.ayman_company_workspace_report(uuid) RENAME TO removed_authority");
    await assert.rejects(read('ayman'),e=>e.code==='55000');
    await db.exec('INSERT INTO mahmuda.money_receipts VALUES(1,NULL,\'Approved\',15)');
    const uncertain = await read('mahmuda','Italy');
    assert.equal(uncertain.unresolvedCountryCount,1);assert.deepEqual(uncertain.buckets,[]);
    assert.equal(await value("select count(*) from public.money_receipts"),11);
    if (process.env.FINANCE_CLOSING_ROLLBACK) {
      assert.ok(process.env.FINANCE_CLOSING_DEFINITIONS,'Run exact rollback against exact source pins');
      const reverse=await readFile(process.env.FINANCE_CLOSING_ROLLBACK,'utf8');
      await db.exec("grant execute on function public.master_company_finance_receipts(text,text) to anon");
      await assert.rejects(db.exec(reverse),/FINANCE_ROLLBACK_DRIFT/);
      await db.exec("ROLLBACK;revoke execute on function public.master_company_finance_receipts(text,text) from anon");
      await db.exec(reverse);
      assert.equal(await value("select to_regprocedure('public.master_company_finance_receipts(text,text)')"),null);
      assert.equal(await value("select count(*) from public.money_receipts"),11);
      assert.equal(await signature(sources[0][0]),sources[0][1]);
    }
  } finally { await db.close(); }
});
