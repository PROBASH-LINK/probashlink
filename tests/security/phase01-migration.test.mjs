import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {inventory,render} from '../../scripts/phase01-migration/operator.mjs';
import {nativeWorkFixture} from './sprint19-native-fixture.mjs';

const read=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const native=Boolean(process.env.PROBASH_TEST_PG_BIN&&process.env.PROBASH_TEST_PG_CLIENT);
test('Phase 01 pins every source, renders independent transactions and keeps legacy candidates held',async()=>{
  const plan=await inventory();
  assert.equal(plan.sequence.length,21);
  const catalog=JSON.parse(await read(plan.rpcInventory.path));
  assert.equal(catalog.perRpc.length,39);
  for(const entry of plan.sequence){
    if(entry.kind==='deferred'){
      await assert.rejects(render('forward',entry.id), /held/);
      continue;
    }
    const sql=await render('forward',entry.id);
    assert.match(sql,/pg_try_advisory_xact_lock/);
    assert.match(sql,/postcondition mismatch/);
    assert.equal(sql,await render('forward',entry.id));
    assert.match(await render('verify',entry.id),/^begin read only;/);
  }
});

test('Phase 01 executes the rendered order, 15 prefix rollbacks, 39 RPCs and three native adapters on disposable PostgreSQL', {
  skip:!native&&'Set local PostgreSQL 17 executable and driver paths',
}, async t=>{
  const {db,close,value,subjects}=await nativeWorkFixture();
  t.after(close);
  await db.exec(`alter table auth.users add column email text, add column phone text, add column phone_confirmed_at timestamptz;
    create function app_private.employee_account_ready(subject uuid) returns boolean language sql stable set search_path='' as $$
      select exists(select from auth.users u where u.id=subject and u.confirmed_at is not null and not u.is_anonymous
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=statement_timestamp())) $$;
    create function public.app_employee_onboarding_status() returns text language sql stable set search_path='' as $$
      select case when app_private.employee_account_ready(auth.uid()) then 'ready' else 'pending' end $$`);
  await db.exec((await read('supabase/reviewed-auth/official-meta-inbox/staging/session-fixture.sql')).replace('create function','create or replace function'));
  await db.exec('create schema supabase_migrations; create table supabase_migrations.schema_migrations(version text primary key,name text)');
  const original=await read('supabase/migrations/20261121006000_phase4_inquiry_facts.sql');
  const roster=original.match(/create view lead_routing\.phase4_staff_roster[\s\S]*?;/)[0];
  await db.exec(roster.replace('phase4_staff_roster','recorded_report_staff_roster'));
  await db.exec(`create table if not exists public.leads(id bigint primary key,status text,next_followup_date date,assigned_to text);
    alter table public.leads add column if not exists status text, add column if not exists next_followup_date date, add column if not exists assigned_to text;
    alter table public.leads enable row level security;
    create table if not exists app_private.operations_work_audit(id bigint primary key,company text,created_at timestamptz);
    alter table app_private.operations_work_audit enable row level security;
    create table lead_routing.official_meta_event(received_at timestamptz,account text,peer text,kind text);
    create table lead_routing.official_meta_reply(created_at timestamptz,accepted_at timestamptz,thread uuid,provider_id text);
    alter table lead_routing.official_meta_event enable row level security;
    alter table lead_routing.official_meta_reply enable row level security;`);
  await db.exec(await read('scripts/sprint19/provider-defaults.fixture.sql'));
  const run=async (op,id)=>{
    try{await db.exec(await render(op,id));}
    catch(e){throw new Error(op+' '+id+': '+e.message,{cause:e});}
  };
  const refused=async(op,id,code='55000')=>{
    await assert.rejects(db.exec(await render(op,id)),e=>e.code===code);
    await db.exec('rollback');
  };
  const protectedDigest=()=>value(`select md5((select jsonb_agg(to_jsonb(u) order by id)::text from auth.users u)
    ||(select jsonb_agg(to_jsonb(s) order by agency,id)::text from lead_routing.staff s))`);
  const before=await protectedDigest();
  const other=await db.connect();
  try {
    await other.query('begin; select pg_advisory_xact_lock(810201,1)');
    await refused('forward','stage-01');
  } finally {await other.query('rollback');await other.end();}
  await db.exec("insert into supabase_migrations.schema_migrations values('20261123190837','unrecognized_name')");
  await refused('forward','stage-01');
  await db.exec('delete from supabase_migrations.schema_migrations');
  await refused('forward','stage-02');
  const plan=await inventory();
  for(const entry of plan.sequence.filter(e=>['sprint','native'].includes(e.kind))){
    const check=async operation=>{
      const results=await db.exec(await render(operation,entry.id));
      assert.equal(results.find(r=>r.command==='SELECT').rows[0].matches_expected,true,operation+' '+entry.id);
    };
    await check('preflight');await run('forward',entry.id);await check('verify');
    if(entry.kind==='sprint'){
      await run('close',entry.id);
      const grant = () => value("select has_function_privilege('authenticated','s16_marketing_gateway.prepare(text,text,bigint,text,text,text,boolean)','execute')");
      if(entry.order>=7)assert.equal(await grant(),false);
      await run('reopen',entry.id);
      if(entry.order>=7)assert.equal(await grant(),true);
      if(entry.order===1){
        // Preserve a fictional Master row through every access withdrawal.
        await db.query("insert into app_private.s11_platform_masters(user_id,state) values($1,'active')",[subjects.alislah]);
      }
      if(entry.order===2) {
        await refused('forward','stage-03');
        await db.exec('create role unexpected_reader;grant select(user_id) on app_private.s11_platform_masters to unexpected_reader');
        await refused('close',entry.id);
        await db.exec('revoke select(user_id) on app_private.s11_platform_masters from unexpected_reader');
      }
    } else {
      await run('rollback',entry.id);
      await run('forward',entry.id);
    }
  }
  assert.equal(await value("select count(*)::int from pg_proc p where p.pronamespace='public'::regnamespace and p.proname~'^s1[1-8]_' and has_function_privilege('authenticated',p.oid,'execute')"),39);
  await refused('close','stage-15','P0001');
  await run('rollback','marketing-response');
  await run('close','stage-15');
  assert.equal(await value("select count(*)::int from pg_proc p where p.pronamespace='public'::regnamespace and p.proname~'^s1[1-8]_' and has_function_privilege('authenticated',p.oid,'execute')"),0);
  await run('reopen','stage-15');
  assert.equal(await protectedDigest(),before);
  assert.equal(await value('select count(*)::int from app_private.s11_platform_masters'),1);
  await refused('forward','stage-01');
  await refused('rollback','assigned-work');
});

test('Phase 01 finance renderer verifies guarded forward, inverse and reapply on the captured native definition', {
  skip:!(native&&process.env.SPRINT19_FINANCE_BASELINE)&&'Set native PostgreSQL and approved Finance definition-only fixture',
},async t=>{
  const {db,close,value}=await nativeWorkFixture();t.after(close);
  const definitions=JSON.parse(await readFile(process.env.SPRINT19_FINANCE_BASELINE,'utf8'));
  const finance=definitions.find(r=>r.name==='master_company_finance_read');
  assert.equal(createHash('sha256').update(finance.definition).digest('hex'),'fcdbd595aad7f4e4f38ce191ad08df5a87a043198907f8410c83794f8e4a8b45');
  for(const d of definitions)await db.exec(d.definition);
  await db.exec('create schema finance_workspace_private');
  await db.exec(await read('tests/security/phase01-migration-finance-authority.sql'));
  await db.exec(`revoke all on function finance_workspace_private.actor(text),public.company_master_workspace_caller(text),
    public.master_company_finance_read(text,text,text) from public,anon,authenticated,service_role;
    grant execute on function public.company_master_workspace_caller(text) to authenticated;
    grant execute on function public.master_company_finance_read(text,text,text) to service_role,authenticated;`);
  for(const [op,expected] of [['forward','bdeb1fade177939a372adaba9150173c'],['rollback','b890a86aa5b379a295ddc81ddb6dd1fa'],['forward','bdeb1fade177939a372adaba9150173c']]){
    await db.exec(await render(op,'finance-read'));
    assert.equal(await value("select md5(pg_get_functiondef('public.master_company_finance_read(text,text,text)'::regprocedure))"),expected);
  }
});
