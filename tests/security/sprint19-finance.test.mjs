import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const release=new URL('../../supabase/reviewed-auth/master-finance-sprint-02/',import.meta.url);
const reviewedFiles=[
  ['central-finance-read.sql','0745e066c422f1de41c4ef13531bfb05e35040e71e17bcaed7ada1f028da92a5'],
  ['central-finance-read.rollback.sql','0a880ab1e46aec05a7c169a470d314b2cda614eabb0c115a766e5103e0204a0a'],
];
const sha=value=>createHash('sha256').update(value).digest('hex');

test('independently approved Central finance package still has the reviewed forward and rollback bytes',async()=>{
  for(const [file,fingerprint] of reviewedFiles)assert.equal(sha(await readFile(new URL(file,release))),fingerprint);
});

test('exact Central finance forward and reverse preserve money, scope, role grants and recorded history', {
  skip:process.env.SPRINT19_FINANCE_BASELINE?false:'Provide the metadata-only finance baseline from the authorized catalog read',
},async()=>{
  const definitions=JSON.parse(await readFile(process.env.SPRINT19_FINANCE_BASELINE,'utf8'));
  const db=new PGlite();
  const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  const snapshot=()=>scalar("select jsonb_build_array((select jsonb_agg(to_jsonb(p) order by id) from public.passport_list p),(select jsonb_agg(to_jsonb(c) order by id) from public.staff_commissions c),(select jsonb_agg(to_jsonb(t) order by id) from public.staff_transactions t))");
  const contract=()=>db.query("select md5(pg_get_functiondef(oid)) as ddl,proacl::text as acl,proconfig as config from pg_proc where oid='public.master_company_finance_read(text,text,text)'::regprocedure").then(x=>x.rows[0]);
  try{
    // Pin metadata before compiling it in a disposable local engine. No hosted connection is used.
    assert.equal(definitions.length,2);
    const expected={company_master_workspace_caller:'3a2eab2a44ddb9b754353587dcefc6d58207992f6089a95de90d960fd3b198cc',master_company_finance_read:'fcdbd595aad7f4e4f38ce191ad08df5a87a043198907f8410c83794f8e4a8b45'};
    assert.deepEqual(definitions.map(x=>x.name).sort(),Object.keys(expected).sort());
    for(const item of definitions){assert.equal(sha(item.definition),expected[item.name]);await db.exec(item.definition);}
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      revoke all on function public.master_company_finance_read(text,text,text) from public;
      grant execute on function public.master_company_finance_read(text,text,text) to authenticated,service_role;
      create schema finance_workspace_private;
      create function finance_workspace_private.actor(company text) returns uuid language plpgsql as $$
      begin if company<>'alislah' or current_setting('test.verified',true) is distinct from 'yes' then raise insufficient_privilege;end if;
      return '00000000-0000-4000-8000-000000000019';end $$;
      create table public.passport_list(id bigint,name text,passport_no text,staff text,amount numeric,paid numeric,due numeric,status text,country text,target_country text);
      create table public.staff_commissions(id bigint,passport_id bigint,amount numeric);
      create table public.staff_transactions(id bigint,country text,amount numeric);
      insert into public.passport_list values(1,'Fixture A','SYN-A','Fixture',250.25,100.10,150.15,'open','','Saudi Arabia'),(2,'Fixture B','SYN-B','Fixture',9,0,9,'open','Other','Other');
      insert into public.staff_commissions values(1,1,4.55),(2,2,1);
      insert into public.staff_transactions values(1,'Saudi Arabia',5.55),(2,'Other',2);
    `);
    const initial=await contract(),before=await snapshot();assert.equal(initial.ddl,'b890a86aa5b379a295ddc81ddb6dd1fa');
    const finance=(company='alislah')=>scalar("select public.master_company_finance_read($1,'finance','Saudi Arabia')",[company]);
    await db.exec("set role authenticated;set test.verified='yes'");const sample=await finance();
    const patches=await Promise.all(reviewedFiles.map(([f])=>readFile(new URL(f,release),'utf8')));
    for(const [sql,hash] of [[patches[0],'bdeb1fade177939a372adaba9150173c'],[patches[1],initial.ddl],[patches[0],'bdeb1fade177939a372adaba9150173c']]){
      await db.exec('reset role');await db.exec(sql);await db.exec(sql);
      assert.deepEqual(await contract(),{...initial,ddl:hash});assert.deepEqual(await snapshot(),before);
      await db.exec("set role authenticated;set test.verified='yes'");const result=await finance();
      assert.deepEqual(result,sample);assert.deepEqual(result.passports.map(p=>p.id),[1]);assert.equal(result.passports[0].due,150.15);
      await assert.rejects(finance('other'),err=>err.code==='42501');
      await db.exec("set test.verified='no'");await assert.rejects(finance(),err=>err.code==='42501');
      await db.exec('set role anon');await assert.rejects(finance(),err=>err.code==='42501');
    }
  }finally{await db.close();}
});
