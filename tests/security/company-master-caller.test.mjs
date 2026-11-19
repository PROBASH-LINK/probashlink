import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('only the active original Master with current company ownership can obtain a scoped authority',async()=>{
 const db=new PGlite(),actor='aa000000-0000-4000-8000-000000000001',org='ee000000-0000-4000-8000-000000000001';
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema app_private;create schema finance_workspace_private;create schema thawabet_private;
   create function auth.uid() returns uuid language sql as $$ select '${actor}'::uuid $$;
   create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('iss','https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1') $$;
   create function public.app_employee_onboarding_status() returns text language sql as $$ select 'ready'::text $$;
   create function finance_workspace_private.actor(text) returns uuid language sql as $$ select auth.uid() $$;
   create function app_private.session_is_active() returns boolean language sql as $$ select true $$;
   create function app_private.master_identity(uuid,uuid) returns boolean language sql as $$ select $1='${actor}' and $2='${org}' $$;
   create function thawabet_private.staff_role(uuid) returns text language sql as $$ select current_setting('fixture.role') $$;
   create table auth.users(id uuid,deleted_at timestamptz,confirmed_at timestamptz,banned_until timestamptz);
   create table public.app_memberships(user_id uuid,organization_id uuid,active boolean,verified_at timestamptz,portal text,legacy_table text,legacy_id text);
   create table public.staff_list(id bigint,role text);
   insert into auth.users values('${actor}',null,now(),null);
   insert into public.app_memberships values('${actor}','${org}',true,now(),'management','staff_list','7');
   insert into public.staff_list values(7,'Admin'); set fixture.role='owner';`);
  const sql=await readFile('supabase/migrations/20261119052500_master_workspace_caller.sql','utf8');
  await db.exec(sql);await db.exec(sql);
  const current=()=>db.query("select public.company_master_workspace_caller('thawabet') as grant");
  await db.exec('set role anon');await assert.rejects(current(),e=>e.code==='42501');
  await db.exec('reset role;set role authenticated');const grant=(await current()).rows[0].grant;
  assert.deepEqual([grant.company,grant.subject,grant.organization,grant.staff],['thawabet',actor,org,7]);
  await db.exec("set fixture.role='staff'");await assert.rejects(current(),e=>e.code==='42501');
  await db.exec("reset role;set fixture.role='owner';update public.app_memberships set active=false;set role authenticated");
  await assert.rejects(current(),e=>e.code==='42501');
 }finally{await db.close();}
});
