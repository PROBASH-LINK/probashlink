import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const companies=['thawabet','srp','mahmuda','ayman'];
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n');
const install=read('supabase/migrations/202611190001_company_account_write_fence.sql');
const archived=read('tests/fixtures/company-account-legacy.sql');
const signatures=['public.app_company_my_account(text,text,boolean)','app_private.company_my_account(text,text,boolean)'];
const md5s=['0805a14eda38ff9a885ca685d7ece976','e5012e41de53cdbd407b796932f86f3a'];
const makeFixture=async db=>{
 await db.exec(`create role anon;create role authenticated;create role service_role;
  create schema auth;create schema app_private;grant usage on schema app_private to authenticated;
  create table auth.users(id uuid,email text,email_confirmed_at timestamptz,phone_confirmed_at timestamptz,last_sign_in_at timestamptz);
  insert into auth.users values('00000000-0000-4000-8000-000000000001','fixture@example.invalid',now(),null,now());
  create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
  create function public.app_employee_onboarding_status() returns text language sql as $$select current_setting('fixture.onboarding')$$;
  set fixture.onboarding='ready'; set fixture.role='staff';`);
 for(const company of companies){
  await db.exec(`create schema ${company}; create table ${company}.staff_list(id integer primary key,phone text);
   insert into ${company}.staff_list values(13,'old'),(14,'unrelated');
   create function public.app_my_${company}_access() returns jsonb language sql as $$
     select jsonb_build_object('company','${company}','id','13','role',current_setting('fixture.role'))$$;`);
 }
 await db.exec(archived);
};
const fingerprints=async db=>Promise.all(signatures.map(async signature=>(await db.query(
 'select md5(pg_get_functiondef($1::regprocedure)) v',[signature])).rows[0].v));

test('both historical Central definitions match; installing the fence preserves all existing reads and writes',async()=>{
 const db=new PGlite();
 try{
  await makeFixture(db);
  assert.deepEqual(await fingerprints(db),md5s);
  const acl=()=>db.query('select oid::text,proacl::text from pg_proc where oid in ($1::regprocedure,$2::regprocedure) order by 1',signatures);
  const before=(await acl()).rows;
  await db.exec(install);
  assert.deepEqual((await acl()).rows,before);
  const patched=await fingerprints(db);assert.equal(patched[0],md5s[0]);assert.notEqual(patched[1],md5s[1]);
  const call=async(company,phone,update,entry='public.app_company_my_account')=>(await db.query(
   'select '+entry+'($1,$2,$3) v',[company,phone,update])).rows[0].v;
  const activate=company=>db.query('select app_private.fence_company_account_writes($1)',[company]);
  const fenced=db=>db.query('select company from app_private.company_account_write_fence where fenced_at is not null order by company');
  assert.deepEqual((await fenced(db)).rows,[]);
  await assert.rejects(activate('unconfigured'),e=>e.code==='22023');
  for(const role of ['anon','authenticated','service_role']){
   await db.exec('set role '+role);
   await assert.rejects(activate('srp'),e=>e.code==='42501');
   await assert.rejects(db.exec("update app_private.company_account_write_fence set fenced_at=now(),fenced_by=current_user"),e=>e.code==='42501');
   await db.exec('reset role');
  }
  await db.exec('set role authenticated');
  for(const company of companies){
   assert.equal((await call(company,null,false)).phone,'old');
   assert.equal((await call(company,'first',true)).phone,'first');
  }
  await db.exec('reset role');await activate('srp');
  const timestamp=()=>db.query("select fenced_at::text,fenced_by from app_private.company_account_write_fence where company='srp'");
  const first=(await timestamp()).rows;await activate('srp');assert.deepEqual((await timestamp()).rows,first);
  assert.deepEqual((await fenced(db)).rows,[{company:'srp'}]);
  await db.exec('set role authenticated');
  for(const entry of ['public.app_company_my_account','app_private.company_my_account']){
   assert.equal((await call('srp',null,false,entry)).phone,'first');
   await assert.rejects(call('srp','second',true,entry),e=>e.code==='PT409'&&e.message==='COMPANY_ACCOUNT_WRITES_MOVED');
  }
  for(const company of companies.filter(id=>id!=='srp'))assert.equal((await call(company,'second',true)).phone,'second');
  await db.exec("set fixture.role='owner'");
  await assert.rejects(call('srp','x',true),e=>e.code==='42501'&&e.message==='OWNER_PROTECTED');
  await db.exec("set fixture.role='staff';set fixture.onboarding='pending'");
  await assert.rejects(call('srp','x',true),e=>e.code==='42501'&&e.message==='ACCOUNT_SETUP_REQUIRED');
  await db.exec("set fixture.onboarding='ready';reset role");
  for(const company of companies){
   assert.deepEqual((await db.query(`select phone from ${company}.staff_list order by id`)).rows,
    [{phone:company==='srp'?'first':'second'},{phone:'unrelated'}]);
  }
 }finally{await db.close();}
});

test('changed Central SQL blocks installation atomically',async()=>{
 const db=new PGlite();
 try{
  await makeFixture(db);
  await db.exec(`create or replace function public.app_company_my_account(p_company text,p_phone text default null,p_update boolean default false)
   returns jsonb language sql security invoker set search_path='' as $$select null::jsonb$$;`);
  await assert.rejects(db.exec(install),e=>e.message==='CENTRAL_ACCOUNT_DEFINITION_CHANGED');
  await db.exec('rollback');
  assert.equal((await db.query("select to_regclass('app_private.company_account_write_fence')::text target")).rows[0].target,null);
 }finally{await db.close();}
});

test('Central account adapter locks only the caller staff row, preserves exact retries, and respects the legacy write fence',async()=>{
 const db=new PGlite();
 try{
  await makeFixture(db);
  await db.exec(`create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('iss','https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1')$$;
    create function app_private.session_is_active() returns boolean language sql as $$select true$$;`);
  await db.exec(read('supabase/migrations/20261119222100_central_staff_account.sql'));
  const call=(company,update,phone,previous)=>db.query('select public.probashlink_staff_account($1,$2,$3,$4) as value',[company,update,phone,previous]);
  await db.exec('set role authenticated');
  assert.deepEqual((await call('thawabet',false,null,null)).rows[0].value,{company:'thawabet',phone:'old',can_edit_phone:false});
  await assert.rejects(call('thawabet',true,'new','old'),/ACCOUNT_WRITE_AUTHORITY_UNAVAILABLE/);
  await db.exec('reset role');
  await db.exec(install);
  await db.exec('set role authenticated');
  assert.equal((await call('thawabet',true,'new','old')).rows[0].value.phone,'new');
  assert.equal((await call('thawabet',true,'new','old')).rows[0].value.phone,'new');
  assert.deepEqual((await call('srp',false,null,null)).rows[0].value,{company:'srp',phone:'old',can_edit_phone:true});
  await assert.rejects(call('thawabet',true,'third','old'),/ACCOUNT_CHANGED/);
  await db.exec("set fixture.role='owner'");
  await assert.rejects(call('thawabet',true,'third','new'),/OWNER_PROTECTED/);
  await db.exec("reset role;set fixture.role='staff';select app_private.fence_company_account_writes('thawabet');set role authenticated");
  assert.equal((await call('thawabet',false,null,null)).rows[0].value.can_edit_phone,false);
  assert.equal((await call('srp',false,null,null)).rows[0].value.can_edit_phone,true);
  await assert.rejects(call('thawabet',true,'third','new'),/COMPANY_ACCOUNT_WRITES_MOVED/);
  await db.exec('reset role;set role anon');
  await assert.rejects(call('srp',false,null,null),/permission denied/);
 }finally{await db.close();}
});
